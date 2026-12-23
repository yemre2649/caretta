@echo off
chcp 65001 >nul
echo Caretta Digital Twin baslatiliyor...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000/index.html
  python -m http.server 8000
) else (
  echo Python bulunamadi. index.html dosyasi dogrudan tarayicida aciliyor.
  start "" index.html
)
