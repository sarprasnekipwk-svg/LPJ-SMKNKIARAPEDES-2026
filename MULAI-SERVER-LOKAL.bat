@echo off
setlocal enabledelayedexpansion
title SIM-LPJ SMKN Kiarapedes - Server Lokal
color 0A

cd /d "%~dp0"

echo ============================================================
echo   SIM-LPJ REVITALISASI SMK NEGERI KIARAPEDES
echo   Peluncur Otomatis Server Lokal (100%% Gratis ^& Offline)
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [PERLU INSTAL NODE.JS SEKALI SAJA]
    echo Komputer ini belum memiliki Node.js.
    echo.
    echo Langkah mudah:
    echo 1. Browser akan membuka situs resmi https://nodejs.org
    echo 2. Unduh tombol hijau "LTS" lalu klik Next sampai selesai.
    echo 3. Setelah selesai, klik 2x lagi file MULAI-SERVER-LOKAL.bat ini.
    echo.
    start "" "https://nodejs.org/en/download"
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
echo [OK] Node.js terdeteksi: %NODE_VER%

if not exist "node_modules" (
    echo.
    echo [1/3] Menyiapkan komponen aplikasi ^(hanya saat pertama kali^)...
    call npm install
    if errorlevel 1 (
        color 0C
        echo.
        echo Gagal mengunduh komponen. Pastikan internet aktif saat pemasangan pertama kali.
        pause
        exit /b 1
    )
) else (
    echo [1/3] Komponen aplikasi sudah siap.
)

if not exist ".env" (
    echo [2/3] Membuat kunci keamanan sesi lokal ^(.env^)...
    for /f "tokens=*" %%s in ('node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"') do set GEN_SECRET=%%s
    (
        echo NODE_ENV=production
        echo PORT=3000
        echo SESSION_SECRET=!GEN_SECRET!
    ) > .env
) else (
    echo [2/3] Konfigurasi lokal ^(.env^) sudah siap.
)

if not exist "dist\index.html" (
    echo [3/3] Membangun tampilan aplikasi siap pakai...
    call npm run build
    if errorlevel 1 (
        color 0C
        echo Gagal membangun tampilan aplikasi.
        pause
        exit /b 1
    )
) else (
    echo [3/3] Tampilan aplikasi sudah siap digunakan.
)

set NODE_ENV=production
echo.
echo ============================================================
echo   SERVER LOKAL AKTIF! JANGAN TUTUP JENDELA INI SAAT BEKERJA
echo ============================================================
echo   Link di laptop ini      : http://localhost:3000
for /f "tokens=*" %%u in ('node -e "const os=require('os');const ifs=os.networkInterfaces();for(const k of Object.keys(ifs)){for(const n of ifs[k]||[]){if(n.family==='IPv4'&&!n.internal&&!n.address.startsWith('169.254.')){console.log('http://'+n.address+':3000');}}}"') do (
    echo   Link tim satu Wi-Fi/LAN : %%u
)
echo.
echo   Browser akan otomatis membuka http://localhost:3000 dalam 3 detik...
echo   ^(Untuk berhenti bekerja, cukup tutup jendela ini^)
echo ============================================================
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start "" "http://localhost:3000""

node server.ts 2>nul
if errorlevel 1 (
    echo Menjalankan dengan mode kompatibilitas tsx...
    call npx tsx server.ts
)

pause
