#!/bin/bash
set -euo pipefail

if [[ $(uname -s) != Darwin ]]; then
    echo "La compilazione richiede un Mac con macOS 13 o successivo." >&2
    exit 1
fi
if ! xcrun --find swiftc >/dev/null 2>&1; then
    echo "Installa gli strumenti di sviluppo con xcode-select --install e riprova." >&2
    exit 1
fi

cd "$(dirname "$0")"
swift=(xcrun --sdk macosx swiftc -target "$(uname -m)-apple-macosx13.0" -swift-version 5 -parse-as-library)
sources=(Session.swift LocalCertificate.swift Credentials.swift)
plutil -lint Info.plist
if [[ ${1:-} == --test ]]; then
    mkdir -p dist
    "${swift[@]}" -typecheck App.swift "${sources[@]}"
    "${swift[@]}" "${sources[@]}" SessionTests.swift -o dist/SessionTests
    # Disposable certificates only. No private key is saved and no listener is started.
    cat >dist/test.cnf <<'CONFIG'
[req]
distinguished_name = subject
prompt = no
[subject]
CN = MikroTik Control Center
O = Self-Signed
[server]
subjectAltName = DNS:localhost,IP:127.0.0.1
extendedKeyUsage = serverAuth
[client]
subjectAltName = DNS:localhost,IP:127.0.0.1
extendedKeyUsage = clientAuth
CONFIG
    for kind in server client; do
        openssl req -config dist/test.cnf -extensions "$kind" -nodes -newkey rsa:2048 \
            -x509 -sha256 -days 2 -keyout /dev/null -outform DER -out "dist/$kind.der"
    done
    ./dist/SessionTests
    exit 0
fi

app="$PWD/dist/MikroTik Control Center - Companion.app"
contents="$app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources/ui"
cp Info.plist "$contents/"
cp ControlCenter.icns "$contents/Resources/"
for lang in it en; do
    mkdir -p "$contents/Resources/$lang.lproj"
    cp "$lang.lproj/InfoPlist.strings" "$contents/Resources/$lang.lproj/"
done
cp ../ui/{index.html,style.css,login.css,motion.css,theme.js,i18n.js,demo.js,topology-graph.js,model.js,session.js,topology.js,app.js,control-center.svg,inter-latin.woff2,OFL.txt} "$contents/Resources/ui/"

"${swift[@]}" -O App.swift "${sources[@]}" -o "$contents/MacOS/ControlCenter"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "App pronta in $app"
open "$app"
