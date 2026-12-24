#!/usr/bin/env python3
"""Uji pemutaran video sungguhan di pemutar aplikasi (HP Android virtual, build debug).
Videonya dibuat ffmpeg lalu dititipkan ke halaman lewat alat pengembang WebView, jadi jalurnya sama dengan nonton biasa:
halaman -> jembatan -> pemutar. Tidak memakai akun atau file siapa pun."""
import base64, io, json, os, re, subprocess, sys, time, urllib.request
import websocket
from PIL import Image

P, O = 'com.anidrive.app', 'hasil-uji'
# UJI_NV=1: hanya uji ExoPlayer utama (dijalankan terakhir: emulator tanpa GPU kadang mati saat menggambar TextureView)
NV = os.environ.get('UJI_NV') == '1'
os.makedirs(O, exist_ok=True)
gagal = []


def adb(*a, t=40, raw=False):
    try:
        r = subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired:
        return b'' if raw else ''
    return r if raw else r.decode(errors='replace')


sh = lambda c, t=40: adb('shell', c, t=t)


def cek(ok, nama, ket=''):
    print(('LOLOS ' if ok else 'GAGAL ') + 'putar: ' + nama, ket, flush=True)
    if not ok:
        gagal.append(nama)
    return ok


def foto(n):
    b = adb('exec-out', 'screencap', '-p', raw=True)
    open(f'{O}/p-{n}.png', 'wb').write(b)
    try:
        return Image.open(io.BytesIO(b)).convert('RGB')
    except Exception:
        return None


def status():
    """(state, posisi detik) dari sesi media: 3 = diputar, 2 = dijeda."""
    for _ in range(3):
        d = sh('dumpsys media_session')
        m = re.search(P + r'.*?state=PlaybackState \{state=(?:\w+\()?(\d+)\)?, position=(-?\d+).*?updated=(\d+)', d, re.S)
        if m:
            up = float(sh('cat /proc/uptime').split()[0]) * 1000
            st, pos = int(m[1]), int(m[2])
            return st, (pos + (up - int(m[3]) if st == 3 else 0)) / 1000
        time.sleep(1)
    return -1, -1.0


def tunggu(f, dtk=25):
    t0 = time.time()
    while time.time() - t0 < dtk:
        if f():
            return True
        time.sleep(1)
    return False


def pemutar():
    return len(re.findall(r'Hist +#\d+: ActivityRecord\{\S+ \S+ ' + re.escape(P) + r'/\.PlayerActivity', sh('dumpsys activity activities')))


# --- video uji: 60 detik, gambar bergerak + suara
subprocess.run('ffmpeg -v error -y -f lavfi -i testsrc2=s=640x360:r=24 -f lavfi -i sine=f=440 -t 60 -c:v libx264 -profile:v main '
               '-preset veryfast -pix_fmt yuv420p -b:v 500k -g 48 -c:a aac -b:a 64k -movflags +faststart /tmp/uji.mp4', shell=True, check=True)
srt = ''.join(f'{i + 1}\n00:00:{i * 2:02d},000 --> 00:00:{i * 2 + 2:02d},000\nSubtitel uji {i + 1}\n\n' for i in range(29))

sh('settings put secure immersive_mode_confirmations confirmed'); sh('settings put global hide_error_dialogs 1')
sh(f'pm grant {P} android.permission.POST_NOTIFICATIONS')
sh(f'am force-stop {P}'); sh(f'am start -n {P}/.MainActivity'); time.sleep(20)
pid = sh(f'pidof {P}').strip()
adb('forward', 'tcp:9333', f'localabstract:webview_devtools_remote_{pid}')
ws = None
for _ in range(20):
    try:
        L = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=5))
        ws = websocket.create_connection([x for x in L if x['type'] == 'page'][0]['webSocketDebuggerUrl'], timeout=40, suppress_origin=True)
        break
    except Exception as e:
        err = e; time.sleep(2)
if not cek(ws is not None, 'halaman terbuka', '' if ws else str(err)):
    sys.exit(1)
n = 0


def js(x):
    global n
    n += 1
    ws.send(json.dumps({'id': n, 'method': 'Runtime.evaluate', 'params': {'expression': x, 'returnByValue': True, 'awaitPromise': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == n:
            r = m.get('result', {})
            if 'exceptionDetails' in r:
                raise RuntimeError(json.dumps(r['exceptionDetails'])[:400])
            return r.get('result', {}).get('value')


ver = int(re.search(r'Chrome/(\d+)', js('navigator.userAgent') or 'Chrome/0')[1])
if ver < 80:
    print(f'DILEWATI putar: WebView {ver} di HP virtual ini terlalu lama untuk AniDrive (minimal 80)')
    sys.exit(0)


def muat():
    """Halaman dari repo ini dipasang di alamat yang sama (situs yang tayang bisa masih versi lama)."""
    global n
    # __ev: uji ExoPlayer utama membaca keadaan di dalam blok skrip utama
    h = open('index.html', encoding='utf-8').read().replace('<script>\n{\n', '<script>\n{\nwindow.__ev=s=>eval(s);\n', 1)
    isi = base64.b64encode(h.encode()).decode()

    def kirim(m, **p):
        global n
        n += 1
        ws.send(json.dumps({'id': n, 'method': m, 'params': p}))
    kirim('Network.enable'); kirim('Network.setBypassServiceWorker', bypass=True); kirim('Page.enable')
    kirim('Fetch.enable', patterns=[{'urlPattern': '*', 'resourceType': 'Document'}])
    kirim('Page.reload'); diganti = False; t0 = time.time()
    while time.time() - t0 < 60:
        m = json.loads(ws.recv())
        if m.get('method') == 'Fetch.requestPaused':
            r = m['params']
            if r['request']['url'].startswith('https://layarku-ani-drive.vercel.app/'):
                kirim('Fetch.fulfillRequest', requestId=r['requestId'], responseCode=200, body=isi,
                      responseHeaders=[{'name': 'content-type', 'value': 'text/html; charset=utf-8'}]); diganti = True
            else:
                kirim('Fetch.continueRequest', requestId=r['requestId'])
        elif m.get('method') == 'Page.loadEventFired' and diganti:
            break
    kirim('Fetch.disable'); time.sleep(4)
    return diganti and js("typeof natSend") == 'function'


cek(muat(), 'halaman dari repo terpasang')
js('window.__b=[];window.__putus=false;0')
b = base64.b64encode(open('/tmp/uji.mp4', 'rb').read()).decode()
for i in range(0, len(b), 400000):
    js(f'__b.push({json.dumps(b[i:i + 400000])});0')
js('''(()=>{const s=atob(__b.join('')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
const srt=new TextEncoder().encode(%s),F=window.fetch;window.fetch=function(a,o){const p=String(a?.url||a);const d=p.includes('/uji.mp4')?u:p.includes('/uji.srt')?srt:null;
if(!d)return F.apply(this,arguments);if(__putus)return Promise.reject(new TypeError('Failed to fetch'));
const h=new Headers(o?.headers||a?.headers||{}),m=/bytes=(\\d+)-(\\d*)/.exec(h.get('Range')||'bytes=0-'),x=+m[1],y=m[2]?Math.min(+m[2],d.length-1):d.length-1;
if(x>=d.length)return Promise.resolve(new Response(null,{status:416}));
return Promise.resolve(new Response(d.slice(x,y+1),{status:206,headers:{'Content-Range':`bytes ${x}-${y}/${d.length}`,'Content-Length':String(y-x+1),'Content-Type':d===u?'video/mp4':'text/plain'}}))};return u.length})()''' % json.dumps(srt))


def main_(**o):
    m = dict(t='play', src='https://layarku-ani-drive.vercel.app/uji.mp4', title='Uji putar', ep='uji', at=0, rate=1, subs=True, look=0, hdr=False,
             files=[dict(src='https://layarku-ani-drive.vercel.app/uji.srt', fmt='srt', label='Indonesia', lang='id', **{'def': True})],
             sst=dict(sz='l', bg='sh', pos='n', cl='y'), skip=dict(im=None, r=[], g=False, one=False))
    m.update(o)
    js(f'natPost({json.dumps(m)});0')


def ramai(im):
    """Ada gambar video (banyak warna), bukan layar hitam."""
    if im is None:
        return 0
    w, h = im.size
    c = im.crop((w // 4, h // 4, w * 3 // 4, h * 3 // 4)).resize((60, 34))
    return len({tuple(v // 32 for v in p) for p in c.getdata()})


if not NV:
    # 1. tiga cara menggambar: biasa, warna kuat, SDR ke HDR (di HP tanpa layar HDR kembali ke warna kuat)
    for nama, o in (('biasa', {}), ('warna-kuat', dict(look=2)), ('hdr', dict(look=1, hdr=True))):
        main_(**o)
        ok = tunggu(lambda: status()[0] == 3 and status()[1] > 1.5)
        a = status()[1]; time.sleep(4); st, z = status()
        im = foto(nama)
        cek(ok and st == 3 and 2 < z - a < 9, f'{nama} jalan', f'{a:.1f} -> {z:.1f} dtk, state {st}')
        cek(ramai(im) > 8, f'{nama} bergambar', f'{ramai(im)} warna')
    cek(pemutar() == 1, 'hanya satu pemutar terbuka', str(pemutar()))
    biner = 'jalur biner dipakai' in adb('logcat', '-d', '-s', 'AniDrive')
    print(f'   WebView {ver}: data video lewat {"byte langsung" if biner else "base64"}')
    if ver >= 120:
        cek(biner, 'data video dikirim sebagai byte langsung')
    # 2. tombol headset
    sh('input keyevent 127'); cek(tunggu(lambda: status()[0] == 2, 8), 'headset: jeda')
    sh('input keyevent 126'); cek(tunggu(lambda: status()[0] == 3, 8), 'headset: putar lagi')
    # 3. gestur ketuk dua kali di kanan = maju 10 detik
    W, H = foto('gestur').size
    a = status()[1]; sh(f'input tap {int(W * .85)} {H // 2}; input tap {int(W * .85)} {H // 2}'); time.sleep(2.5); z = status()[1]
    print(f'   ketuk dua kali: {a:.1f} -> {z:.1f}')
    # 4. Lewati Intro
    main_(skip=dict(im=dict(s=1, e=30), r=[], g=False, one=False)); tunggu(lambda: status()[0] == 3 and status()[1] > 1); time.sleep(1)
    foto('lewati'); d = ''
    for _ in range(3):
        sh('uiautomator dump /sdcard/u.xml'); d = sh('cat /sdcard/u.xml')
        if 'Lewati Intro' in d:
            break
    m = re.search(r'text="Lewati Intro"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', d)
    if not m:
        x, y = W - 200, H - 330  # uiautomator tidak selalu bisa membaca layar yang terus bergerak
    else:
        x, y = (int(m[1]) + int(m[3])) // 2, (int(m[2]) + int(m[4])) // 2
    sh(f'input tap {x} {y}'); time.sleep(2.5)
    cek(29 < status()[1] < 45, 'Lewati Intro', f'jadi {status()[1]:.1f} dtk (tombol {"terbaca" if m else "ditebak"})')
    # 5. jendela kecil, lalu judul lain diputar: tetap satu pemutar
    main_(); tunggu(lambda: status()[0] == 3 and status()[1] > 1); sh('input keyevent KEYCODE_HOME'); time.sleep(4)
    pip = 'pinned' in sh('dumpsys activity activities').lower(); a = status(); foto('jendela-kecil')
    cek(pip and a[0] == 3, 'jendela kecil tetap memutar', f'pip={pip} state={a[0]}')
    main_(at=20, title='Judul kedua'); time.sleep(6)
    cek(pemutar() == 1 and status()[1] > 19, 'judul lain memakai pemutar yang sama', f'{pemutar()} pemutar, {status()[1]:.1f} dtk')
    # 6. koneksi putus 5 detik saat mulai: menyambung sendiri
    js('window.__putus=true;0'); main_(at=0, title='Koneksi putus'); time.sleep(5); foto('putus'); js('window.__putus=false;0')
    cek(tunggu(lambda: status()[0] == 3 and status()[1] > 1.5, 25), 'menyambung lagi sesudah koneksi putus', f'state {status()}')
    # 7. sampai habis: tidak mati, tidak menggantung
    main_(at=55); time.sleep(14); foto('habis')
    cek(sh(f'pidof {P}').strip() == pid, 'video habis, aplikasi tetap hidup')
    sh('input keyevent KEYCODE_BACK'); time.sleep(2)
    cek(sh(f'pidof {P}').strip() == pid and pemutar() == 0, 'kembali menutup pemutar', f'{pemutar()} pemutar')

if not NV:
    print('galat putar:', gagal)
    sys.exit(1 if gagal else 0)
# 8. 3.0: ExoPlayer sebagai pemutar utama di bawah tampilan pemutar halaman (MP4, SRT, MKV + ASS libass, cadangan)
def ev(x):
    return js('__ev(%s)' % json.dumps(x))


subprocess.run('ffmpeg -v error -y -f lavfi -i color=c=0x203060:s=640x360:r=24 -f lavfi -i sine=f=330 -t 40 -c:v libx264 -preset veryfast '
               '-pix_fmt yuv420p -g 48 -c:a aac -b:a 64k /tmp/biru.mp4', shell=True, check=True)
open('/tmp/uji.ass', 'w').write(
    '[Script Info]\nScriptType: v4.00+\nPlayResX: 640\nPlayResY: 360\n\n[V4+ Styles]\n'
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, '
    'ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'
    'Style: Default,Arial,64,&H0000FF00,&H0000FF00,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,2,0,8,10,10,20,1\n\n[Events]\n'
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
    'Dialogue: 0,0:00:00.00,0:00:40.00,Default,,0,0,0,,HIJAU ATAS\n')
subprocess.run('ffmpeg -v error -y -i /tmp/biru.mp4 -i /tmp/uji.ass -map 0 -map 1 -c copy -c:s ass /tmp/uji.mkv', shell=True, check=True)
srt2 = ('1\r\n0:00:00,5 --> 0:00:39,2\r\n{\\an8}Atas SRT\r\n\r\n2\r\n00:00:00,500 --> 00:00:39,000\r\nBawah SRT\r\n\r\n').encode('utf-16')
js('window.__f={};0')
for k, f in (('awk_ujimp4', '/tmp/uji.mp4'), ('awk_ujimkv', '/tmp/uji.mkv')):
    b = base64.b64encode(open(f, 'rb').read()).decode()
    js(f'__f[{json.dumps(k)}]=[];0')
    for i in range(0, len(b), 400000):
        js(f'__f[{json.dumps(k)}].push({json.dumps(b[i:i + 400000])});0')
FAKE = r"""(()=>{const bin=s=>{s=atob(s);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
const D={};for(const k in __f)D[k]=bin(__f[k].join(''));D.awk_ujisrt=bin(SRT);D.awk_ujibad=new Uint8Array(300000).map((x,i)=>(i*7919)&255);
const F=window.fetch;window.fetch=function(a,o){const p=String(a?.url||a),m0=/\/drive\/(awk_uji\w+)/.exec(p),d=m0&&D[m0[1]];if(!d)return F.apply(this,arguments);
const h=new Headers(o?.headers||a?.headers||{}),m=/bytes=(\d+)-(\d*)/.exec(h.get('Range')||'bytes=0-'),x=+m[1],y=m[2]?Math.min(+m[2],d.length-1):d.length-1;
if(x>=d.length)return Promise.resolve(new Response(null,{status:416}));
return Promise.resolve(new Response(d.slice(x,y+1),{status:206,headers:{'Content-Range':`bytes ${x}-${y}/${d.length}`,'Content-Length':String(y-x+1)}}))};return 1})()"""
js(FAKE.replace('SRT', json.dumps(base64.b64encode(srt2).decode())))
ev("AWM.awk_ujimp4={m:'video/mp4'};AWM.awk_ujimkv={m:'video/x-matroska'};S.push({id:'ujinv',title:'Uji ExoPlayer',cat:'Anime',cats:['Anime'],eps:["
   "{id:'awk_ujimp4',name:'Episode 1',subs:[{id:'awk_ujisrt',fmt:'srt',label:'Indonesia'}]},{id:'awk_ujimkv',name:'Episode 2',fn:'Episode 2.mkv'},"
   "{id:'awk_ujibad',name:'Episode 3'}]});0")


def hijau(im):
    if im is None:
        return 0
    w, h = im.size
    return sum(1 for p in im.resize((w // 4, h // 4)).getdata() if p[1] > 170 and p[0] < 110 and p[2] < 110)


# pemutar aplikasi tadi sempat jadi jendela kecil (tugas sendiri): halaman AniDrive dibawa ke depan dulu
sh(f'am start -n {P}/.MainActivity'); tunggu(lambda: ev('document.visibilityState') == 'visible', 15)
cek(ev('document.visibilityState') == 'visible', 'ExoPlayer utama: halaman di depan', str(ev('document.visibilityState')))
ev('ambOn=false;0')  # cahaya ambient diuji terpisah di akhir
try:
    ev("play('awk_ujimp4',0);0")
    ok = tunggu(lambda: ev('nvA&&NVS.s===3&&V.currentTime>2'), 40)
    a = ev('V.currentTime'); time.sleep(4); z = ev('V.currentTime')
    cek(ok and z - a > 2.5, 'ExoPlayer utama: MP4 jalan', f'{a} -> {z} dtk, nvA={ev("nvA")}')
    print('   ambient langsung (awal):', ev("new Promise(r=>{const id=++ntrN;NTR.set(id,{t:0,res:x=>r('ok '+x.buf.byteLength),rej:e=>r('tolak '+e.message+' '+e.status)});natPost({t:'nv',k:'amb',id});setTimeout(()=>r('tidak dijawab, tgcan='+natTgCan()),3000)})"),
          adb('logcat', '-d', '-s', 'AniNv:W', 'AniDrive:W')[-600:], flush=True)
    im = foto('nv-mp4')
    cek(ramai(im) > 8, 'ExoPlayer utama: gambar tampil di bawah halaman', f'{ramai(im)} warna')
    q = ev("$('vcue').innerHTML") or ''
    cek('Atas SRT' in q and 'Bawah SRT' in q and q.index('class="tp"') < q.index('Atas SRT') < q.index('Bawah SRT'),
        'ExoPlayer utama: SRT UTF-16 (jam 1 digit, milidetik pendek, {\\an8} di atas)', q[:160])
    ev('V.pause();0'); time.sleep(2); a = ev('V.currentTime'); time.sleep(2)
    cek(ev('V.paused') and abs(ev('V.currentTime') - a) < .4, 'ExoPlayer utama: jeda dari tombol halaman')
    ev('V.currentTime=30;V.play();0')
    cek(tunggu(lambda: 30 < ev('V.currentTime') < 37 and not ev('V.seeking'), 15), 'ExoPlayer utama: geser waktu', str(ev('V.currentTime')))
    ev("play('awk_ujimkv',0);0")
    ok = tunggu(lambda: ev('nvA&&NVS.s===3&&V.currentTime>1.5'), 40)
    ev("MK.meta={tr:[{n:3,t:'ass',lang:'und'}]};MK.tr=3;MK.trOn=0;MK.key='';0"); time.sleep(5)
    so = ev('nvSubOk'); im = foto('nv-ass'); hj = hijau(im)
    print('   ASS: halaman', ev("JSON.stringify({last:String(nvSubLast),want:nvAssWant(),tr:MK&&MK.tr,ok:nvSubOk,vis:document.visibilityState})"),
          'rAF', js("new Promise(r=>{requestAnimationFrame(()=>r('jalan'));setTimeout(()=>r('macet'),1500)})"))
    print('   ASS: aplikasi', adb('logcat', '-d', '-s', 'AniNv')[-1500:])
    cek(ok and so is True and hj > 30, 'ExoPlayer utama: MKV + ASS digambar libass (warna & posisi asli)',
        f'subOk={so}, piksel hijau {hj}, asub={ev("$(String.fromCharCode(97,115,117,98)).childNodes.length")}')
    print('   langkah: cadangan pemutar web', flush=True)
    ev("play('awk_ujibad',0);0")
    cek(tunggu(lambda: ev("!nvA&&nvBad.has('awk_ujibad')"), 30), 'ExoPlayer gagal -> otomatis pemutar web', str(ev('[nvA,curE&&curE.id]')))
    ev('closeP();0'); time.sleep(2)
    cek(sh(f'pidof {P}').strip() == pid, 'ExoPlayer utama: aplikasi tetap hidup')
    print('   langkah: cahaya ambient', flush=True)
    # HP virtual mematikan animasi (prefers-reduced-motion), jadi ambient tidak menyala sendiri: diminta langsung
    ev("ambOn=true;play('awk_ujimp4',3);0"); tunggu(lambda: ev('nvA&&NVS.s===3&&V.currentTime>4'), 30)
    for _ in range(3):
        ev('nvAmbAsk();0'); time.sleep(1.2)
    print('   ambient langsung:', ev("new Promise(r=>{const id=++ntrN;NTR.set(id,{t:0,res:x=>r('ok '+x.buf.byteLength),rej:e=>r('tolak '+e.message+' '+e.status)});natPost({t:'nv',k:'amb',id});setTimeout(()=>r('tidak dijawab, biner='+!!window.AniNative.addEventListener+' tgcan='+natTgCan()),3000)})"),
          adb('logcat', '-d', '-s', 'AniNv:W', 'AniDrive:W')[-800:])
    cek(ev('!!nvAmbImg') and sh(f'pidof {P}').strip() == pid, 'ExoPlayer utama: cahaya ambient dari gambar video', str(ev('[!!nvAmbImg,V.currentTime]')))
    print('   langkah: jendela kecil', flush=True)
    # jendela kecil paling akhir: emulator tanpa GPU kadang ikut mati saat kembali dari jendela kecil (galat ColorBuffer emulator)
    ev("play('awk_ujimp4',5);0"); tunggu(lambda: ev('nvA&&NVS.s===3&&V.currentTime>6'), 30)
    print('   sebelum jendela kecil:', ev('JSON.stringify({nvA,s:NVS.s,p:NVS.p,t:V.currentTime})'))
    sh('input keyevent KEYCODE_HOME'); time.sleep(4)
    pip = 'pinned' in sh('dumpsys activity activities').lower(); a = ev('V.currentTime'); s1 = status(); time.sleep(3); foto('nv-pip')
    z = ev('V.currentTime'); s2 = status()
    cek(pip and (z > a or s2[0] == 3 and s2[1] > s1[1]), 'ExoPlayer utama: jendela kecil tetap memutar', f'pip={pip} halaman {a}->{z} sesi {s1}->{s2}')
    ev('closeP();0'); time.sleep(1)
except Exception as e:
    cek(False, 'ExoPlayer utama: langkah uji', str(e)[:300])
print('galat putar:', gagal)
sys.exit(1 if gagal else 0)
