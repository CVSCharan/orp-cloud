# Hostinger KVM 2 Multi-Project VPS Guide (`Docker` + `systemd` + `Caddy`)

Run **`orp-cloud`** (Docker API + Worker) alongside any number of other **Docker** or **normal `systemd`** backends (Node, Bun, FastAPI) on one **Hostinger KVM 2** (`2 vCPU / 8 GB RAM`) with **Neon Postgres (`$0`)** and **Vercel (`$0`)**.

---

## 1. Security Rule (One Port Rule for Everything)
- **Never** publish app ports as `8080:8080` or `0.0.0.0:3001`—Docker bypasses `ufw` on `0.0.0.0`.
- **Always** bind every backend to `127.0.0.1:<unique-port>`:
  - `orp-cloud-api` -> `127.0.0.1:8080`
  - `project-2` (`systemd`) -> `127.0.0.1:3001`
  - `project-3` (Docker) -> `127.0.0.1:8081`
- Only **Caddy** listens publicly on ports `80` and `443` with automatic Let's Encrypt TLS.

---

## 2. First-Time VPS Setup (Ubuntu 24.04)

```bash
git clone https://github.com/CVSCharan/orp-cloud.git /srv/orp-cloud
cd /srv/orp-cloud
sudo bash deploy/vps/bootstrap-vps.sh
```

`bootstrap-vps.sh` installs Docker + Compose v2, Caddy, `ufw` (`22`, `80`, `443` only), `fail2ban`, and a 2 GB swapfile.

---

## 3. Configure `.env` & Start `orp-cloud`

1. Create `/srv/orp-cloud/.env` from `.env.example` with your **Neon Postgres** URLs (`DATABASE_URL`, `DIRECT_DATABASE_URL`), `JWT_SECRET`, `ORP_MASTER_KEY`, and `CORS_ORIGINS=https://your-web.vercel.app`.
2. Run database migrations once (with Bun installed locally or inside a one-off container):
   ```bash
   docker compose -f deploy/vps/compose.vps.yaml run --rm orp-cloud-api bun run db:migrate
   ```
3. Start API + Worker:
   ```bash
   docker compose -f deploy/vps/compose.vps.yaml up -d --build
   curl -s http://127.0.0.1:8080/health
   ```

---

## 4. Enable HTTPS with Caddy

1. Point your DNS `A` record (`api.orp.yourdomain.com`) to the VPS IP.
2. Copy `deploy/vps/Caddyfile` to `/etc/caddy/Caddyfile`, replace `api.orp.yourdomain.com`, and reload:
   ```bash
   sudo cp /srv/orp-cloud/deploy/vps/Caddyfile /etc/caddy/Caddyfile
   sudo caddy validate --config /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   ```

---

## 5. Adding Other Backends on the Same VPS
- **Normal (non-Docker) app:** Use `deploy/vps/systemd/other-app.service.example` bound to `127.0.0.1:3001` and add its domain block to `/etc/caddy/Caddyfile`.
- **Another Docker app:** Bind its port to `127.0.0.1:8081` in its own `compose.yaml` and add its domain block to `/etc/caddy/Caddyfile`.

---

## 6. Optional GitHub Actions Auto-Deploy
`.github/workflows/deploy-vps.yml` automatically rebuilds and restarts `compose.vps.yaml` on push to `main` once you configure:
- **Repository Variable:** `VPS_DEPLOY_ENABLED = true`
- **Repository Secrets:** `VPS_HOST` (VPS IP), `VPS_USER` (e.g. `root` or `deploy`), `VPS_SSH_KEY` (private SSH key)
