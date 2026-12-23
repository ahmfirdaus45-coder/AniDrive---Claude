#!/usr/bin/env python3
# Dipakai membuat AniDrive-1.5.apk dari 1.4 tanpa Android SDK (dl.google.com diblokir di sandbox).
# Ganti string di AndroidManifest.xml (AXML) & resources.arsc, naikkan versionCode, susun ulang zip (rata 4 byte), tanda tangan v2.
import struct, sys, zipfile, hashlib, io
from cryptography.hazmat.primitives.serialization import pkcs12, Encoding, PublicFormat
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding

def dec_len8(b, i):
    n = b[i]; i += 1
    if n & 0x80: n = ((n & 0x7F) << 8) | b[i]; i += 1
    return n, i
def dec_len16(b, i):
    n = struct.unpack_from('<H', b, i)[0]; i += 2
    if n & 0x8000: n = ((n & 0x7FFF) << 16) | struct.unpack_from('<H', b, i)[0]; i += 2
    return n, i
def enc_len8(n):
    assert n < 0x8000
    return bytes([n]) if n < 0x80 else bytes([(n >> 8) | 0x80, n & 0xFF])
def enc_len16(n):
    assert n < 0x8000
    return struct.pack('<H', n)

def read_pool(b, off):
    typ, hs, size, cnt, scnt, flags, sstart, ystart = struct.unpack_from('<HHIIIIII', b, off)
    assert typ == 1
    utf8 = bool(flags & 0x100)
    offs = struct.unpack_from('<%dI' % cnt, b, off + hs)
    soffs = struct.unpack_from('<%dI' % scnt, b, off + hs + 4 * cnt)
    strs = []
    for o in offs:
        i = off + sstart + o
        if utf8:
            _, i = dec_len8(b, i); bl, i = dec_len8(b, i)
            strs.append(b[i:i + bl].decode('utf-8'))
        else:
            cl, i = dec_len16(b, i)
            strs.append(b[i:i + 2 * cl].decode('utf-16-le'))
    styles = b[off + ystart: off + size] if scnt else b''
    return dict(hs=hs, size=size, flags=flags, strs=strs, soffs=soffs, styles=styles, utf8=utf8)

def build_pool(p):
    data = bytearray(); offs = []
    for s in p['strs']:
        offs.append(len(data))
        if p['utf8']:
            e = s.encode('utf-8')
            data += enc_len8(len(s.encode('utf-16-le')) // 2) + enc_len8(len(e)) + e + b'\0'
        else:
            e = s.encode('utf-16-le')
            data += enc_len16(len(e) // 2) + e + b'\0\0'
    while len(data) % 4: data += b'\0'
    cnt, scnt = len(p['strs']), len(p['soffs'])
    hs = 28
    sstart = hs + 4 * cnt + 4 * scnt
    ystart = sstart + len(data) if scnt else 0
    body = struct.pack('<%dI' % cnt, *offs) + struct.pack('<%dI' % scnt, *p['soffs']) + bytes(data) + p['styles']
    size = hs + len(body)
    return struct.pack('<HHIIIIII', 1, hs, size, cnt, scnt, p['flags'], sstart, ystart) + body

def replace_strings(chunk_file, pool_off, repl):
    b = bytes(chunk_file)
    p = read_pool(b, pool_off)
    n = 0
    for i, s in enumerate(p['strs']):
        t = s
        for a, c in repl: t = t.replace(a, c)
        if t != s: p['strs'][i] = t; n += 1
    newpool = build_pool(p)
    out = bytearray(b[:pool_off] + newpool + b[pool_off + p['size']:])
    struct.pack_into('<I', out, 4, len(out))  # ukuran file/tabel di header luar
    return out, p['strs'], n

def set_int_attr(axml, strs, name, value):
    b = axml; i = struct.unpack_from('<H', b, 2)[0]
    done = 0
    while i < len(b):
        typ, hs, size = struct.unpack_from('<HHI', b, i)
        if typ == 0x0102:
            ext = i + hs
            astart, asize, acount = struct.unpack_from('<HHH', b, ext + 8)
            for k in range(acount):
                a = ext + astart + k * asize
                ns, nm, raw, vsize, r0, dtype, data = struct.unpack_from('<IIIHBBI', b, a)
                if nm < len(strs) and strs[nm] == name:
                    assert dtype in (0x10, 0x11), dtype
                    struct.pack_into('<I', b, a + 16, value); done += 1
        i += size
    assert done == 1, (name, done)

# ---------- APK Signature Scheme v2 ----------
def lp(x): return struct.pack('<I', len(x)) + x

def find_eocd(d):
    i = d.rfind(b'PK\x05\x06')
    assert i >= 0
    return i

def chunk_digest(parts):
    ds = []
    for part in parts:
        for j in range(0, len(part), 1 << 20):
            c = part[j:j + (1 << 20)]
            ds.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(ds)) + b''.join(ds)).digest()

def sign_v2(zipbytes, key, cert_der):
    e = find_eocd(zipbytes)
    cd_off = struct.unpack_from('<I', zipbytes, e + 16)[0]
    entries, cd, eocd = zipbytes[:cd_off], zipbytes[cd_off:e], bytearray(zipbytes[e:])
    # digest: eocd dengan offset CD = awal blok tanda tangan (= cd_off sebelum blok disisipkan)
    dg = chunk_digest([entries, cd, bytes(eocd)])
    ALG = 0x0103  # RSASSA-PKCS1-v1_5 SHA-256
    digests = lp(lp(struct.pack('<I', ALG) + lp(dg)))
    certs = lp(lp(cert_der))
    signed_data = digests + certs + lp(b'')
    sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed_data) + lp(lp(struct.pack('<I', ALG) + lp(sig))) + lp(pub)
    v2 = lp(lp(signer))
    pair = struct.pack('<Q', len(v2) + 4) + struct.pack('<I', 0x7109871a) + v2
    blen = len(pair) + 8 + 16
    block = struct.pack('<Q', blen) + pair + struct.pack('<Q', blen) + b'APK Sig Block 42'
    struct.pack_into('<I', eocd, 16, cd_off + len(block))
    return entries + block + cd + bytes(eocd)

def main(inp, outp, ks, pw, repl, vcode, vname_old, vname_new):
    z = zipfile.ZipFile(inp)
    files = {}
    order = []
    for info in z.infolist():
        if info.filename.startswith('META-INF/'):  # tanda tangan v1 lama (kalau ada) dibuang
            continue
        order.append(info); files[info.filename] = z.read(info.filename)
    man = bytearray(files['AndroidManifest.xml'])
    man, strs, n1 = replace_strings(man, struct.unpack_from('<H', man, 2)[0], repl)
    # versionName: ganti string persis
    p = read_pool(bytes(man), 8)
    idx = [i for i, s in enumerate(p['strs']) if s == vname_old]
    assert len(idx) == 1, idx
    p['strs'][idx[0]] = vname_new
    newpool = build_pool(p)
    man = bytearray(bytes(man[:8]) + newpool + bytes(man[8 + p['size']:]))
    struct.pack_into('<I', man, 4, len(man))
    set_int_attr(man, p['strs'], 'versionCode', vcode)
    arsc = bytearray(files['resources.arsc'])
    arsc, _, n2 = replace_strings(arsc, 12, repl)
    print('ganti string: manifest', n1, 'arsc', n2)
    files['AndroidManifest.xml'] = bytes(man); files['resources.arsc'] = bytes(arsc)
    # susun zip: STORED dirata 4 byte (so 4096), lainnya DEFLATED
    buf = io.BytesIO()
    zo = zipfile.ZipFile(buf, 'w')
    for info in order:
        ni = zipfile.ZipInfo(info.filename, date_time=info.date_time)
        ni.compress_type = info.compress_type
        ni.external_attr = info.external_attr
        if info.compress_type == zipfile.ZIP_STORED:
            hdr_len = 30 + len(info.filename.encode())
            align = 4096 if info.filename.endswith('.so') else 4
            pad = (-(buf.tell() + hdr_len)) % align
            ni.extra = b'\0' * pad
        zo.writestr(ni, files[info.filename])
    zo.close()
    data = buf.getvalue()
    key, cert, _ = pkcs12.load_key_and_certificates(open(ks, 'rb').read(), pw.encode())
    out = sign_v2(data, key, cert.public_bytes(Encoding.DER))
    open(outp, 'wb').write(out)
    print('ok', len(out), hashlib.sha256(out).hexdigest())

if __name__ == '__main__':
    # contoh (1.4 -> 1.5, 23 Des 2026):
    # python3 scripts/apk-patch.py rilis/AniDrive-1.4.apk out.apk anidrive.keystore sandi.txt \
    #   layarku-mocha.vercel.app layarku-ani-drive.vercel.app 6 1.4 1.5
    # Butuh: pip install cryptography. Cek hasil: apksigtool verify / androguard. Kunci & sandi jangan masuk repo.
    inp, outp, ks, pwfile, old, new, vcode, vold, vnew = sys.argv[1:10]
    pw = open(pwfile).read().strip()
    main(inp, outp, ks, pw, [(old, new)], int(vcode), vold, vnew)
