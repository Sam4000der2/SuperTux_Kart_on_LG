"""Build and validate a self-contained, versioned webOS installer archive."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
info = json.loads((root / 'app/appinfo.json').read_text())
app_id, version = info['id'], info['version']
name = 'SuperTuxKart-Classic-TV-' + version
ipk = dist / f'{app_id}_{version}_all.ipk'


def sums(entries):
    return ''.join(f'{hashlib.sha256(data).hexdigest()}  {path}\n'
                   for path, data in entries.items()).encode()


def verify(package):
    with tempfile.TemporaryDirectory() as work:
        subprocess.run(['dpkg-deb', '--extract', package, work], check=True)
        palm = Path(work) / 'usr/palm'
        app = palm / 'applications' / app_id
        meta = json.loads((palm / 'packages' / app_id / 'packageinfo.json').read_text())
        if (meta['app'], meta['id'], meta['version']) != (app_id, app_id, version):
            raise ValueError('Falsche Paketmetadaten')
        for field, value in [('Package', app_id), ('Version', version), ('Architecture', 'all')]:
            if subprocess.check_output(['dpkg-deb', '-f', package, field], text=True).strip() != value:
                raise ValueError(field)
        subprocess.run(['diff', '-r', root / 'app', app], check=True)


def release():
    subprocess.run([root / 'tools/build.sh'], cwd=root, check=True)
    verify(ipk)
    doc = (root / 'README.md').read_text()
    if ipk.name not in doc or version not in (root / 'app/NOTICE.txt').read_text():
        raise ValueError('Versionsangabe in README oder NOTICE prüfen')
    guide = doc.split('## Lokaler Start und Neubau')[0] + '## Prüfstand' + doc.split('## Prüfstand')[1]
    guide = guide.replace('dist/' + ipk.name, ipk.name).replace('Im Verzeichnis `lg/`', 'Im entpackten Ordner')
    guide = guide.replace('app/NOTICE.txt', 'NOTICE.txt')
    guide = guide.replace('## Installation auf dem Fernseher', '''## Schnellinstallation unter Linux

Wenn der Fernseher bereits als `g4` in der webOS CLI eingerichtet ist, im entpackten Ordner
`bash install.sh g4` ausführen. Für einen anderen Gerätenamen `g4` ersetzen.
Das Skript prüft die Dateien, installiert das IPK und startet das Spiel.

## Installation auf dem Fernseher''')
    installer = (root / 'tools/install.sh.in').read_text().replace('@APPID@', app_id).replace('@IPK@', ipk.name)
    files = {ipk.name: ipk.read_bytes(), 'README.md': guide.encode(),
             'install.sh': installer.encode(), 'Vorschau.jpg': (root / 'Vorschau.jpg').read_bytes(),
             'NOTICE.txt': (root / 'app/NOTICE.txt').read_bytes()}
    for path in sorted((root / 'app/assets').glob('*.txt')):
        files['assets/' + path.name] = path.read_bytes()
    files['SHA256SUMS'] = sums(files)
    archive = dist / (name + '.zip')
    with tempfile.TemporaryDirectory(dir=dist) as work:
        tmp = Path(work) / archive.name
        with zipfile.ZipFile(tmp, 'w') as bundle:
            for path, data in files.items():
                entry = zipfile.ZipInfo(name + '/' + path)
                entry.external_attr = (0o100755 if path == 'install.sh' else 0o100644) << 16
                bundle.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(tmp) as bundle:
            bundle.extractall(work)
        folder = Path(work) / name
        subprocess.run(['sha256sum', '-c', 'SHA256SUMS'], cwd=folder, check=True)
        subprocess.run(['bash', '-n', 'install.sh'], cwd=folder, check=True)
        verify(folder / ipk.name)
        tmp.replace(archive)
    manifest = dist / (name + '.sha256')
    manifest.write_bytes(sums({ipk.name: files[ipk.name], archive.name: archive.read_bytes()}))
    subprocess.run(['sha256sum', '-c', manifest.name], cwd=dist, check=True)


if __name__ == '__main__':
    release()
