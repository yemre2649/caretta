#!/bin/sh
# Caretta Digital Twin — yerel sunucu ile başlat
cd "$(dirname "$0")"
URL="http://localhost:8000/index.html"
if command -v python3 >/dev/null 2>&1; then
  ( sleep 1; (open "$URL" 2>/dev/null || xdg-open "$URL" 2>/dev/null) ) &
  python3 -m http.server 8000
else
  echo "Python 3 bulunamadı; index.html doğrudan açılıyor."
  open index.html 2>/dev/null || xdg-open index.html
fi
