#!/usr/bin/env bash
# Render satu grafis HTML jadi PNG 2x pakai Chromium milik Hermes.
# Pakai: render.sh <input.html> <output.png|output.jpg> <lebar> <tinggi>
# Contoh: render.sh posts/x/grafis.html posts/x/grafis.png 540 675  -> PNG 1080x1350
# Output .jpg (untuk featured image berfoto) dirender ke PNG dulu lalu dikompres.
set -euo pipefail

in=${1:?input.html}; final=${2:?output}; w=${3:?lebar}; h=${4:?tinggi}
chrome=/home/ubuntu/.hermes/tools/chromium-1254/chrome-linux64/chrome
ffmpeg=/home/ubuntu/.hermes/tools/ffmpeg-9.0.1-linux-x64/bin/ffmpeg
case "$final" in
  *.jpg|*.jpeg) out=$(mktemp /tmp/grafis-XXXXXX.png) ;;
  *) out=$final ;;
esac

# Server cuma 2 GB: jangan render kalau RAM tersedia di bawah 400 MB.
avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
if [ "$avail" -lt 400 ]; then
  echo "BATAL: RAM tersedia ${avail} MB (< 400 MB). Coba lagi nanti." >&2
  exit 2
fi

profile=$(mktemp -d /tmp/grafis-chrome-XXXXXX)
trap 'rm -rf "$profile"; [ "$out" != "$final" ] && rm -f "$out"' EXIT

# virtual-time-budget memberi waktu font Google dan ikon Iconify selesai dimuat.
timeout 90 "$chrome" --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --user-data-dir="$profile" --force-device-scale-factor=2 \
  --window-size="$w,$h" --virtual-time-budget=12000 \
  --screenshot="$(realpath -m "$out")" "file://$(realpath "$in")" >/dev/null 2>&1

python3 - "$out" "$w" "$h" <<'PY'
import struct, sys
path, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
with open(path, 'rb') as f:
    head = f.read(24)
pw, ph = struct.unpack('>II', head[16:24])
ok = (pw, ph) == (w * 2, h * 2)
print(f"{pw}x{ph}" + ("" if ok else f" (harusnya {w*2}x{h*2})"))
sys.exit(0 if ok else 1)
PY

if [ "$out" != "$final" ]; then
  "$ffmpeg" -loglevel error -y -i "$out" -q:v 3 "$final"
fi
echo "$final: $(( $(stat -c %s "$final") / 1024 )) KB"
