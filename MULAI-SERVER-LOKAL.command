#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "============================================================"
echo "  SIM-LPJ REVITALISASI SMK NEGERI KIARAPEDES"
echo "  Peluncur Otomatis Server Lokal (100% Gratis & Offline)"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[PERLU INSTAL NODE.JS SEKALI SAJA]"
  echo "Silakan pasang Node.js LTS gratis dari: https://nodejs.org"
  if command -v open >/dev/null 2>&1; then
    open "https://nodejs.org/en/download" || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "https://nodejs.org/en/download" || true
  fi
  read -r -p "Tekan Enter untuk menutup..."
  exit 1
fi

echo "[OK] Node.js terdeteksi: $(node -v)"

if [ ! -d "node_modules" ]; then
  echo "[1/3] Menyiapkan komponen aplikasi (hanya saat pertama kali)..."
  npm install
else
  echo "[1/3] Komponen aplikasi sudah siap."
fi

if [ ! -f ".env" ]; then
  echo "[2/3] Membuat kunci keamanan sesi lokal (.env)..."
  GEN_SECRET="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")"
  cat > .env <<EOF
NODE_ENV=production
PORT=3000
SESSION_SECRET=${GEN_SECRET}
EOF
else
  echo "[2/3] Konfigurasi lokal (.env) sudah siap."
fi

if [ ! -f "dist/index.html" ]; then
  echo "[3/3] Membangun tampilan aplikasi siap pakai..."
  npm run build
else
  echo "[3/3] Tampilan aplikasi sudah siap digunakan."
fi

export NODE_ENV=production

echo ""
echo "============================================================"
echo "  SERVER LOKAL AKTIF! JANGAN TUTUP JENDELA INI SAAT BEKERJA"
echo "============================================================"
echo "  Link di laptop ini      : http://localhost:3000"
node -e "const os=require('os');const ifs=os.networkInterfaces();for(const k of Object.keys(ifs)){for(const n of ifs[k]||[]){if(n.family==='IPv4'&&!n.internal&&!n.address.startsWith('169.254.')){console.log('  Link tim satu Wi-Fi/LAN : http://'+n.address+':3000');}}}"
echo ""
echo "  Membuka browser otomatis ke http://localhost:3000..."
echo "============================================================"
echo ""

(sleep 3 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null || true)) &

if ! node server.ts 2>/dev/null; then
  npx tsx server.ts
fi
