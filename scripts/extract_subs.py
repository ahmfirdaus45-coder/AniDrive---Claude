#!/usr/bin/env python3
"""Robot subtitle AniDrive.

Menelusuri folder Drive AniDrive, mencari video (MKV, MP4, ...) yang belum punya file subtitel
terpisah, mengeluarkan trek subtitel teks di dalamnya dengan ffmpeg, lalu mengunggahnya ke folder
yang sama (mis. "Episode 1.eng.ass") supaya bisa dipakai aplikasi AniDrive.

Kredensial (GitHub Secrets): GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN.
Video yang sudah diperiksa ditandai lewat appProperties (anidrive_subx = done/none), jadi tidak
diunduh ulang di putaran berikutnya.
"""
import json, os, re, subprocess, sys, tempfile, time
import requests

ROOT = os.environ.get('ROOT_ID') or '1TwT4FBKzta9gRwU5lK6_EKGwILZBhvDB'
MAX_FILES = int(os.environ.get('MAX_FILES') or 8)
API = 'https://www.googleapis.com/drive/v3'
UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
VID_EXT = re.compile(r'\.(mkv|mp4|m4v|webm|mov|avi|ts)\s*$', re.I)
SUB_EXT = re.compile(r'\.(srt|vtt|ass|ssa)\s*$', re.I)
TEXT_CODECS = {'ass': 'ass', 'ssa': 'ass', 'subrip': 'srt', 'srt': 'srt', 'webvtt': 'srt', 'mov_text': 'srt', 'text': 'srt'}
FOLDER = 'application/vnd.google-apps.folder'

_tok = {'v': None, 'exp': 0}


def token():
    if _tok['v'] and time.time() < _tok['exp'] - 60:
        return _tok['v']
    r = requests.post('https://oauth2.googleapis.com/token', data={
        'client_id': os.environ['GDRIVE_CLIENT_ID'],
        'client_secret': os.environ['GDRIVE_CLIENT_SECRET'],
        'refresh_token': os.environ['GDRIVE_REFRESH_TOKEN'],
        'grant_type': 'refresh_token'}, timeout=30)
    if r.status_code != 200:
        sys.exit(f'Gagal mendapatkan token Google ({r.status_code}): {r.text[:300]}')
    j = r.json()
    _tok.update(v=j['access_token'], exp=time.time() + j.get('expires_in', 3600))
    return _tok['v']


def H():
    return {'Authorization': 'Bearer ' + token()}


def children(fid):
    out, pt = [], None
    while True:
        p = {'q': f"'{fid}' in parents and trashed=false", 'pageSize': 1000,
             'fields': 'nextPageToken,files(id,name,mimeType,size,appProperties)'}
        if pt:
            p['pageToken'] = pt
        r = requests.get(API + '/files', headers=H(), params=p, timeout=60)
        r.raise_for_status()
        j = r.json()
        out += j.get('files', [])
        pt = j.get('nextPageToken')
        if not pt:
            return out


def base(n):
    return re.sub(r'\.\w{2,5}\s*$', '', n).strip()


def is_vid(f):
    return f['mimeType'].startswith('video/') or bool(VID_EXT.search(f['name']))


def mark(fid, val):
    requests.patch(f'{API}/files/{fid}', headers=H(), json={'appProperties': {'anidrive_subx': val}}, timeout=30)


def upload(path, name, parent):
    meta = {'name': name, 'parents': [parent], 'mimeType': 'application/octet-stream'}
    with open(path, 'rb') as fh:
        files = {'metadata': ('metadata', json.dumps(meta), 'application/json; charset=UTF-8'),
                 'file': (name, fh, 'application/octet-stream')}
        r = requests.post(UPLOAD + '?uploadType=multipart', headers=H(), files=files, timeout=120)
    r.raise_for_status()


def download(fid, dest):
    with requests.get(f'{API}/files/{fid}', headers=H(), params={'alt': 'media'}, stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(dest, 'wb') as fh:
            for chunk in r.iter_content(8 << 20):
                fh.write(chunk)


def process(v, parent):
    name, b = v['name'], base(v['name'])
    print(f'→ {name} ({int(v.get("size") or 0) / 1e9:.2f} GB)', flush=True)
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, 'video')
        download(v['id'], src)
        pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 's', '-show_entries',
                             'stream=index,codec_name:stream_tags=language,title', '-of', 'json', src],
                            capture_output=True, text=True)
        streams = json.loads(pr.stdout or '{}').get('streams', [])
        text = [s for s in streams if s.get('codec_name') in TEXT_CODECS]
        if not text:
            print('   tidak ada subtitel teks di dalam video' + (' (hanya subtitel gambar)' if streams else ''))
            mark(v['id'], 'none')
            return 0
        used, n = set(), 0
        for k, s in enumerate(text):
            ext = TEXT_CODECS[s['codec_name']]
            lang = (s.get('tags') or {}).get('language', '')
            lang = '' if lang in ('', 'und') else lang.lower()
            stem = f'{b}.{lang}' if lang else b
            if stem in used:
                stem = f'{stem}.{k + 1}'
            used.add(stem)
            out = os.path.join(td, f'sub{k}.{ext}')
            codec = 'copy' if s['codec_name'] in ('ass', 'ssa', 'subrip', 'srt') else 'srt'
            r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-map', f'0:{s["index"]}', '-c:s', codec, out],
                               capture_output=True, text=True)
            if r.returncode or not os.path.getsize(out):
                print(f'   gagal mengeluarkan trek {s["index"]}: {r.stderr[:200]}')
                continue
            upload(out, f'{stem}.{ext}', parent)
            print(f'   ✓ {stem}.{ext}')
            n += 1
        mark(v['id'], 'done' if n else 'none')
        return n


def main():
    todo = []

    def walk(fid, depth=0):
        items = children(fid)
        vids = [f for f in items if is_vid(f)]
        subs = [base(f['name']).lower() for f in items if SUB_EXT.search(f['name'])]
        for v in vids:
            if (v.get('appProperties') or {}).get('anidrive_subx') in ('done', 'none'):
                continue
            b = base(v['name']).lower()
            has = any(s.startswith(b) and not s[len(b):len(b) + 1].isdigit() for s in subs) or (len(vids) == 1 and subs)
            if has:
                mark(v['id'], 'done')
                continue
            todo.append((v, fid))
        if depth < 4:
            for f in items:
                if f['mimeType'] == FOLDER:
                    walk(f['id'], depth + 1)

    walk(ROOT)
    print(f'{len(todo)} video belum punya subtitel terpisah; memproses maks. {MAX_FILES}.')
    total = 0
    for v, parent in todo[:MAX_FILES]:
        try:
            total += process(v, parent)
        except Exception as e:  # lanjut ke video berikutnya
            print(f'   error: {e}')
    print(f'Selesai: {total} file subtitel diunggah.')


if __name__ == '__main__':
    if not all(os.environ.get(k) for k in ('GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET', 'GDRIVE_REFRESH_TOKEN')):
        print('Secrets GDRIVE_CLIENT_ID / GDRIVE_CLIENT_SECRET / GDRIVE_REFRESH_TOKEN belum diisi. '
              'Lihat panduan di scripts/README-subtitle.md.')
        sys.exit(0)
    main()
