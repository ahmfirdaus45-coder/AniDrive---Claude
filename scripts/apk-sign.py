#!/usr/bin/env python3
# Tanda tangani APK AniDrive 2.x yang keluar dari CI (app-release-unsigned.apk) tanpa Android SDK:
#   1. v1 (JAR) dengan jarsigner dari JDK (perlu untuk Android 6),
#   2. susun ulang zip: entri STORED dirata 4 byte (.so 4096), resources.arsc tetap STORED,
#   3. v2 (APK Signature Scheme v2) dengan sign_v2 dari apk-patch.py.
# Pakai kunci yang sama dengan 1.3-1.5 supaya bisa dipasang menimpa versi lama. Kunci & sandi jangan masuk repo.
# Contoh: python3 scripts/apk-sign.py unsigned.apk rilis/AniDrive-2.0.apk /mnt/project-files/anidrive-kunci/anidrive.keystore /mnt/project-files/anidrive-kunci/sandi.txt
import io, os, subprocess, sys, tempfile, zipfile, hashlib, importlib.util
from cryptography.hazmat.primitives.serialization import pkcs12, Encoding

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('apkpatch', os.path.join(here, 'apk-patch.py'))
ap = importlib.util.module_from_spec(spec); spec.loader.exec_module(ap)

def realign(data):
    z = zipfile.ZipFile(io.BytesIO(data))
    buf = io.BytesIO(); zo = zipfile.ZipFile(buf, 'w')
    for info in z.infolist():
        ni = zipfile.ZipInfo(info.filename, date_time=info.date_time)
        ni.compress_type = zipfile.ZIP_STORED if info.filename == 'resources.arsc' else info.compress_type
        ni.external_attr = info.external_attr
        if ni.compress_type == zipfile.ZIP_STORED:
            hdr = 30 + len(info.filename.encode())
            align = 4096 if info.filename.endswith('.so') else 4
            ni.extra = b'\0' * ((-(buf.tell() + hdr)) % align)
        zo.writestr(ni, z.read(info.filename))
    zo.close()
    return buf.getvalue()

def main(inp, outp, ks, pwfile):
    pw = open(pwfile).read().strip()
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, 'in.apk')
        z = zipfile.ZipFile(inp); zo = zipfile.ZipFile(src, 'w')
        for info in z.infolist():
            if info.filename.startswith('META-INF/') and info.filename.split('/')[-1].upper().endswith(('.SF', '.RSA', '.DSA', '.EC', 'MANIFEST.MF')):
                continue
            zo.writestr(info, z.read(info.filename))
        zo.close()
        env = dict(os.environ, KSPW=pw)
        subprocess.run(['jarsigner', '-J-Duser.language=en', '-keystore', ks, '-storetype', 'PKCS12', '-storepass:env', 'KSPW', '-keypass:env', 'KSPW',
                        '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', '-sigfile', 'ANIDRIVE', src, 'anidrive'],
                       check=True, env=env, stdout=subprocess.DEVNULL)
        data = realign(open(src, 'rb').read())
    key, cert, _ = pkcs12.load_key_and_certificates(open(ks, 'rb').read(), pw.encode())
    out = ap.sign_v2(data, key, cert.public_bytes(Encoding.DER))
    open(outp, 'wb').write(out)
    print('ok', len(out), hashlib.sha256(out).hexdigest())

if __name__ == '__main__':
    main(*sys.argv[1:5])
