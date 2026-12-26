# Ubuntu Server Deployment Guide (HP Z2)

> **Quick Bootstrap (Fresh Machine):** Run `bash deploy/ubuntu/setup.sh` from the `Flume` repo root to interactively set up PostgreSQL + migrations, `uv` venv, Node.js, `.env` credentials, `/opt/paintshop/deploy.sh`, `~/.bashrc` (`pdeploy`), and systemd services, then run `pdeploy`.

Production deployment checklist for hosting **Flume** (FastAPI vision backend), **PaintShopMES** (Next.js frontend), and **Uptime Kuma** on an HP Z2 workstation running **Ubuntu 24.04 LTS**.

---

## 2. Base OS, Static IP, SSH, & Manual Updates

1. **Static LAN IP**: Configure a static IP via Netplan (`/etc/netplan/*.yaml`) or router DHCP reservation so operator PCs always reach the same address.
2. **Verify Camera Reachability**:
   ```bash
   ping <CAM1_IP>
   ping <CAM2_IP>
   ```
3. **Disable Automatic Background Updates (Manual Maintenance Only)**:
   Prevent unattended kernel or driver updates and unexpected reboots during shifts:
   ```bash
   sudo systemctl disable --now unattended-upgrades
   ```
   Update manually only during planned maintenance windows:
   ```bash
   sudo apt update
   sudo apt upgrade
   ```
4. **Install Core Packages**:
   ```bash
   sudo apt update
   sudo apt install -y openssh-server git ffmpeg python3-venv python3-pip docker.io caddy ufw
   ```
   Install Node.js LTS (for building and serving PaintShopMES).

---

## 3. NVIDIA Driver & CUDA

1. Install the recommended NVIDIA driver:
   ```bash
   sudo ubuntu-drivers install
   sudo reboot
   ```
2. Verify GPU visibility:
   ```bash
   nvidia-smi
   ```
3. Pin the working NVIDIA driver so future manual `apt upgrade` runs do not unexpectedly swap it:
   ```bash
   sudo apt-mark hold "nvidia-driver-*"
   ```

---

## 4. Storage (`data_dir`) & Repositories

Organize under `/opt/paintshop`:

```text
/opt/paintshop/
├── data/          # External data_dir (models/best.pt, mlflow.db, batches, recordings)
├── Flume/         # Vision backend repository
└── PaintShopMES/  # Next.js frontend repository
```

1. Copy or unzip `PaintShopData` into `/opt/paintshop/data`.
2. Clone `Flume` and `PaintShopMES` into `/opt/paintshop/`.

---

## 5. Backend (`Flume`) & Frontend (`PaintShopMES`) Setup

### Flume (FastAPI)
> Package installs on Ubuntu use `uv pip` inside the activated virtual environment (`/opt/paintshop/flume-backend/venv` in production).
```bash
cd /opt/paintshop/Flume
python3 -m venv venv
source venv/bin/activate
uv pip install -r requirements.txt
```
*(If `uv` is not installed yet: `curl -LsSf https://astral.sh/uv/install.sh | sh`.)*
Create `/opt/paintshop/Flume/.env`:
```env
DATA_DIR=/opt/paintshop/data
MLFLOW_TRACKING_URI=file:///opt/paintshop/data/mlruns
FLUME_ENV=production
STREAM_MODE=main
CAM1_IP=<CAM1_IP>
CAM1_MAIN_RTSP_URL=rtsp://<USER>:<PASSWORD>@<CAM1_IP>:554/unicast/c1/s0/live
CAM1_SUB_RTSP_URL=rtsp://<USER>:<PASSWORD>@<CAM1_IP>:554/media/video2
CAM2_IP=<CAM2_IP>
CAM2_MAIN_RTSP_URL=rtsp://<USER>:<PASSWORD>@<CAM2_IP>:554/unicast/c1/s0/live
CAM2_SUB_RTSP_URL=rtsp://<USER>:<PASSWORD>@<CAM2_IP>:554/media/video2
```

### PaintShopMES (Next.js)
```bash
cd /opt/paintshop/PaintShopMES
npm ci
npm run build
```
Configure `.env.local` with the internal backend URL (`http://127.0.0.1:8000`), SMTP credentials for OTP mail, and session secret.

---

## 6. Uptime Kuma (Docker)

Bind Uptime Kuma to localhost only (`127.0.0.1:3001`) behind the reverse proxy:
```bash
sudo docker run -d --restart=always -p 127.0.0.1:3001:3001 -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:1
```
Recommended monitors:
- `http://127.0.0.1:8000/api/v1/health` (Flume API + `model_loaded`)
- `http://127.0.0.1:3000` (PaintShopMES)
- TCP port `554` on `<CAM1_IP>` and `<CAM2_IP>` (Cameras)

---

## 7. Auto-Start Services (`systemd`)

Create `/etc/systemd/system/flume.service` and `/etc/systemd/system/paintshopmes.service` with `Restart=always`:
- `flume.service`: runs `/opt/paintshop/Flume/venv/bin/python app.py --host 127.0.0.1 --port 8000`
- `paintshopmes.service`: runs `npm run start -- --port 3000` inside `/opt/paintshop/PaintShopMES`

Enable and start both:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now flume paintshopmes
```

---

## 8. Reverse Proxy (LAN HTTPS) & Firewall

1. **Caddy (`/etc/caddy/Caddyfile`)**:
   Use `tls internal` so `HttpOnly; Secure` OTP session cookies work on the plant LAN:
   ```caddyfile
   https://<Z2_LAN_IP> {
       tls internal
       reverse_proxy 127.0.0.1:3000
   }
   ```
   *(Expose Uptime Kuma on a restricted admin route/port only.)*
2. **Firewall (`ufw`)**:
   Allow SSH and HTTPS only; keep `3000`, `3001`, and `8000` bound to `127.0.0.1`:
   ```bash
   sudo ufw allow 22/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   ```

---

## 9. Caddy HTTPS, Firewall (`ufw`), Gatus, & SSH Security (`192.168.23.85`)

### A. Port Exposure Summary
- **Open to LAN (`ufw`)**: `22/tcp` (SSH), `80/tcp` (HTTP -> HTTPS redirect), `443/tcp` (Caddy HTTPS -> `PaintShopMES`), `ICMP` (`ping`).
- **Blocked from LAN (`127.0.0.1` only)**: `3000` (`PaintShopMES`), `5432` (`PostgreSQL`), `8000` (`Flume`), `8080` (`Gatus`).
- **Camera RTSP (`554`)**: Outgoing from `Flume` to cameras (`192.168.1.13`, `192.168.1.14`) — allowed automatically by `ufw`.

### B. Caddy (HTTP -> HTTPS + Reverse Proxy)
```bash
sudo apt install -y caddy
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
http://192.168.23.85 {
    redir https://192.168.23.85{uri} permanent
}

https://192.168.23.85 {
    tls internal
    reverse_proxy 127.0.0.1:3000
}
EOF
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```
*(For a trusted green padlock across all plant PCs, either push Caddy's `root.crt` via IT GPO or assign an internal domain with a company/DNS-01 cert.)*

### C. Firewall (`ufw`)
```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### D. Gatus Uptime Monitor (Docker, `:8080` localhost)
Config at `/opt/paintshop/shared/gatus/config.yaml` monitoring `127.0.0.1:8000/api/v1/health`, `127.0.0.1:3000`, and camera TCP `554`:
```bash
sudo docker run -d --restart=always --network=host \
  -v /opt/paintshop/shared/gatus/config.yaml:/config/config.yaml:ro \
  --name gatus twinproduction/gatus:latest
```

### E. SSH Keys & Remote Debugging
- **SSH Keys**: Add authorized team `.pub` keys to `~/.ssh/authorized_keys` (keep `PasswordAuthentication yes` as IT fallback).
- **Remote DB / Gatus Debug (from laptop)**:
  ```bat
  ssh -L 5432:127.0.0.1:5432 -L 8080:127.0.0.1:8080 it@192.168.23.85
  ```
  Then open DBeaver/pgAdmin on `127.0.0.1:5432` and Gatus on `http://127.0.0.1:8080`.

---

## 10. Workstation Architecture & Storage Split (`HPZ2-G9`)

```text
  [Operator Browser]       [Team Health View]        [Admin Laptop (SSH/DB)]
          |                        |                           |
     HTTPS :443               HTTPS :8443                  SSH :22
  (HTTP :80 -> 443)                |                  (-L 5432 / 8080)
          |                        |                           |
  ========v========================v===========================v=========
  ufw Firewall: OPEN (22, 80, 443, 8443, ping) | CLOSED (3000, 5432, 8000, 8080)
  =======================================================================
          |                        |
          v                        v
  [Caddy Reverse Proxy (tls internal)]
     |                        |
     v                        v
  [paintshop_frontend :3000]  [Gatus :8080 (Docker)]
  (Next.js standalone)        (checks :8000, :3000, :554 every 30s)
     |          |
     |          +---> [PostgreSQL :5432 (127.0.0.1)]  <-- users, sap_map,
     |                     ^                              detection_log
     v                     |
  [paintshop_backend :8000 (Flume)]
     |          ^
     |          | (outgoing RTSP :554 — allowed by ufw)
     |          +--- [Front Cam 192.168.1.13] , [Back Cam 192.168.1.14]
     |
     +---> Disk Split:
           ├── NVMe SSD (476 GB): OS, systemd, Postgres, /opt/paintshop/{flume-backend, frontend, shared/models/best.pt}
           └── 1 TB HDD (/mnt/hdd): paintshop_data (01_recording, 02_ready), gatus/data.db, backups/
```

### Nightly PostgreSQL Backups (`2:00 AM` Rolling 30-Day Retention)
- **Schedule**: `0 2 * * *` via `crontab` on `HPZ2-G9`.
- **Format**: Compressed `pg_dump -Fc` (`~2–5 MB` per dump) saved to `/mnt/hdd/backups/mes_YYYY-MM-DD.dump` on the 1 TB HDD.
- **Retention**: Rolling 30-day window (`find /mnt/hdd/backups -name "*.dump" -mtime +30 -delete`).

---

## Camera Video Settings (Uniarch `CAM1` `192.168.1.13` / `CAM2` `192.168.1.14`)

- **Capture Mode**: `1080P@25`
- **Main Stream**:
  - **Video Compression**: `H.264`
  - **Resolution**: `1080P`
  - **Frame Rate (fps)**: `25`
  - **Bit Rate (Kbps)**: `4096` (`CBR`)
  - **I Frame Interval**: `25` (`GOP: IP`)
  - **Smoothing**: Midpoint (`Clear` ↔ `Smooth`)
  - **U-Code**: `Off`
- **Sub Stream**: Disabled (`Enable Sub Stream` unchecked — production uses `STREAM_MODE=main` only).
