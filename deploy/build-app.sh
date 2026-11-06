#!/usr/bin/env bash
# Build image frontend dengan pengaman memori, untuk server kecil (RAM 1 GiB).
#
#   bash deploy/build-app.sh          # jalankan di latar belakang, log ke /tmp/melekinfo-build.log
#   tail -f /tmp/melekinfo-build.log  # pantau
#
# - Berjalan dengan nohup: tidak terputus walau SSH putus.
# - Penjaga memori: bila RAM tersedia + swap kosong < 400 MB, build dihentikan
#   sebelum server macet (lebih baik build gagal daripada server tidak bisa diakses).
# - Menolak jalan bila build lain masih berjalan.
set -euo pipefail
cd "$(dirname "$0")/.."

LOG=/tmp/melekinfo-build.log
PIDFILE=/tmp/melekinfo-build.pid
MIN_FREE_MB=${MIN_FREE_MB:-400}

if [[ -f $PIDFILE ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "Build lain masih berjalan (PID $(cat "$PIDFILE")). Pantau: tail -f $LOG" >&2
  exit 1
fi

free_mb() {
  awk '/MemAvailable/ {a=$2} /SwapFree/ {s=$2} END {print int((a+s)/1024)}' /proc/meminfo
}

echo "RAM+swap tersedia sebelum build: $(free_mb) MB"
if (( $(free_mb) < MIN_FREE_MB + 600 )); then
  echo "Memori terlalu sedikit untuk build. Hentikan proses lain dulu." >&2
  exit 1
fi

nohup bash -c '
  set -o pipefail
  start=$(date +%s)
  echo "[$(date +%T)] build dimulai"
  # Prioritas CPU/IO rendah agar SSH dan situs tetap responsif selama build.
  if nice -n 10 ionice -c3 docker compose build --progress=plain app; then
    echo "[$(date +%T)] BUILD SELESAI dalam $(( $(date +%s) - start )) detik"
  else
    echo "[$(date +%T)] BUILD GAGAL (exit $?)"
  fi
' > "$LOG" 2>&1 &
BUILD_PID=$!
echo $BUILD_PID > "$PIDFILE"

# Penjaga memori (ikut berjalan di latar belakang, berhenti saat build selesai).
nohup bash -c "
  while kill -0 $BUILD_PID 2>/dev/null; do
    avail=\$(awk '/MemAvailable/ {a=\$2} /SwapFree/ {s=\$2} END {print int((a+s)/1024)}' /proc/meminfo)
    if (( avail < $MIN_FREE_MB )); then
      echo \"[\$(date +%T)] PENJAGA: memori tinggal \${avail} MB, build dihentikan\" >> $LOG
      # Putuskan client build (BuildKit membatalkan build) dan hentikan npm/astro yang sedang jalan.
      pkill -TERM -f 'docker compose build' || true
      pkill -KILL -f 'npm ci|npm run build|astro build' || true
      break
    fi
    sleep 5
  done
" > /dev/null 2>&1 &

echo "Build berjalan di latar belakang (PID $BUILD_PID). Pantau: tail -f $LOG"
