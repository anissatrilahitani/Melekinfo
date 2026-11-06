#!/usr/bin/env bash
# Setup awal server Ubuntu 24.04 untuk MelekInfo. Jalankan sebagai root, sekali saja
# (aman diulang): sudo bash deploy/setup-server.sh
#
# Yang dilakukan:
#   1. Update sistem + pembaruan keamanan otomatis
#   2. Swap 2 GiB (wajib di server RAM 1 GiB)
#   3. Docker Engine + Compose plugin (dari repo resmi Docker), dengan rotasi log
#   4. Firewall UFW: hanya SSH, HTTP, HTTPS
#   5. Zona waktu Asia/Jakarta
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Jalankan sebagai root: sudo bash $0" >&2
  exit 1
fi

step() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

step "Update sistem"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl git ufw unattended-upgrades openssl
dpkg-reconfigure -f noninteractive unattended-upgrades

step "Zona waktu Asia/Jakarta"
timedatectl set-timezone Asia/Jakarta

step "Swap 2 GiB"
if [[ -n "$(swapon --show --noheadings)" ]]; then
  # Banyak penyedia VPS (mis. Tencent Lighthouse) sudah memasang swap sendiri.
  echo "Swap sudah ada, dilewati:"; swapon --show
else
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
# Pakai swap hanya bila benar-benar perlu, agar situs tetap cepat.
cat > /etc/sysctl.d/99-melekinfo.conf <<'EOF'
vm.swappiness=10
vm.vfs_cache_pressure=50
EOF
sysctl --system >/dev/null

step "Docker Engine + Compose"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  echo "Docker sudah terpasang, dilewati."
fi
# Batasi ukuran log container supaya disk 30 GB tidak penuh oleh log.
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
systemctl enable docker >/dev/null
systemctl restart docker

# Izinkan user non-root (yang menjalankan sudo) memakai docker tanpa sudo.
if [[ -n "${SUDO_USER:-}" && "${SUDO_USER}" != "root" ]]; then
  usermod -aG docker "$SUDO_USER"
fi

step "Firewall (UFW): SSH, HTTP, HTTPS"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
ufw status verbose | head -12

step "Selesai"
free -h
docker --version
docker compose version
cat <<'EOF'

Langkah berikutnya (lihat DEPLOY.md):
  1. cp .env.example .env && nano .env
  2. docker compose up -d --build
EOF
