#!/usr/bin/env bash
# Hubungkan auto-posting artikel ke Facebook Page. Jalankan di server, dari folder proyek:
#
#   bash deploy/facebook-setup.sh           # simpan / ganti Page ID dan token
#   bash deploy/facebook-setup.sh --remove  # hentikan auto-posting
#
# Token diketik tersembunyi dan langsung disimpan di database WordPress (tidak tampil di wp-admin).
# Butuh Page Access Token yang tidak kedaluwarsa dengan izin pages_manage_posts.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ${1:-} == --remove ]]; then
  docker compose run --rm -T wpcli wp option delete melekinfo_fb_page_id melekinfo_fb_token </dev/null
  echo "Auto-posting Facebook dihentikan."
  exit 0
fi

read -rp "Page ID Facebook: " PAGE_ID
read -rsp "Page Access Token (tidak tampil saat diketik): " TOKEN
echo

# Pastikan token memang milik Page tersebut sebelum disimpan.
ME=$(curl -fsS "https://graph.facebook.com/v24.0/me?fields=id,name" -H "Authorization: Bearer $TOKEN" || true)
ME_ID=$(sed -n 's/.*"id":"\([0-9]*\)".*/\1/p' <<<"$ME")
ME_NAME=$(sed -n 's/.*"name":"\([^"]*\)".*/\1/p' <<<"$ME")
if [[ $ME_ID != "$PAGE_ID" ]]; then
  echo "Token tidak cocok dengan Page $PAGE_ID. Respons Facebook: ${ME:-(kosong)}" >&2
  echo "Pastikan yang dipakai Page Access Token (dari me/accounts), bukan User Token." >&2
  exit 1
fi

# Token diteruskan lewat variabel lingkungan, bukan argumen, agar tidak terlihat di daftar proses.
FB_PAGE_ID=$PAGE_ID FB_TOKEN=$TOKEN docker compose run --rm -T -e FB_PAGE_ID -e FB_TOKEN wpcli wp eval '
update_option("melekinfo_fb_page_id", getenv("FB_PAGE_ID"), false);
update_option("melekinfo_fb_token", getenv("FB_TOKEN"), false);
echo "Tersimpan.\n";
' </dev/null
echo "Auto-posting aktif untuk Page \"$ME_NAME\". Artikel baru dibagikan sekitar 2 menit setelah terbit."
