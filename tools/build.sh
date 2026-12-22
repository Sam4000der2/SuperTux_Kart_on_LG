#!/usr/bin/env bash
set -euo pipefail
umask 022
cd "$(dirname "$0")/.."
mkdir -p .build dist
if [[ ${1:-} != --package-only ]]; then
  mkdir -p .build/classic
  git -C ../original/stk-code archive 5d9516b3cdf9294af42c6763e355e4759d46c9b8 | tar -xf - -C .build/classic
  python3 tools/convert.py
fi
node --test tests/*.test.cjs
id=$(node -p "require('./app/appinfo.json').id")
version=$(node -p "require('./app/appinfo.json').version")
target="$PWD/dist/${id}_${version}_all.ipk"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
base="usr/palm/applications/$id"
pkg="usr/palm/packages/$id"
mkdir -p "$work/control" "$work/data/$base" "$work/data/$pkg"
cp -R app/. "$work/data/$base/"
chmod -R u=rwX,go=rX "$work/data"
node -e '
  const {id,version,title,vendor}=require("./app/appinfo.json");
  console.log(JSON.stringify({id,app:id,version,vendor,loc_name:title,services:[],package_format_version:2}));
' > "$work/data/$pkg/packageinfo.json"
(
cd "$work"
printf '2.0\n' > debian-binary
cat > control/control <<EOF
Package: $id
Version: $version
Section: misc
Priority: optional
Architecture: all
Installed-Size: $(du -sk data | cut -f1)
Maintainer: STK Classic TV Community
Description: SuperTuxKart Classic TV
webOS-Package-Format-Version: 2
webOS-Packager-Version: 1.0.0
EOF
for part in control data; do
  tar --format=ustar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$part" -cf - . | gzip -n > "$part.tar.gz"
done
ar rcD game.ipk debian-binary control.tar.gz data.tar.gz
dpkg-deb --info game.ipk
dpkg-deb --extract game.ipk check
diff -r data check
cp game.ipk "$target"
)
printf 'IPK %s\n' "$target"
