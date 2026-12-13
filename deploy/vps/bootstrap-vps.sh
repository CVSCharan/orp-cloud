#!/usr/bin/env bash
# Idempotent Ubuntu 24.04 bootstrap for Hostinger KVM 2 (multi-project Docker + systemd + Caddy).
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo bash deploy/vps/bootstrap-vps.sh" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get install -y ca-certificates curl gnupg ufw fail2ban git unzip debian-keyring debian-archive-keyring apt-transport-https

# 1. 2 GB swap safety net on 8 GB KVM 2
if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2. Docker Engine + Compose v2
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# 3. Caddy (official apt repo) for automatic HTTPS reverse proxy
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.apt.list' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi
systemctl enable --now caddy

# 4. Firewall: SSH + HTTP/HTTPS only (all app ports stay on 127.0.0.1)
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

systemctl enable --now fail2ban

echo "Bootstrap complete. Next: copy .env, deploy compose.vps.yaml, and configure /etc/caddy/Caddyfile."
