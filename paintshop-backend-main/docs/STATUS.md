# System Status

- **Production Host**: `HPZ2-G9` (`192.168.23.85`, Ubuntu)
- **Active Services**:
  - `paintshop_backend` (`Flume` FastAPI on `127.0.0.1:8000`, `STREAM_MODE=main` 1080p)
  - `paintshop_frontend` (`PaintShopMES` Next.js standalone on `127.0.0.1:3000`)
  - `postgresql` (`paintshop_mes`: `users`, `sap_map`, `detection_log`, `issue_flags`)
  - `caddy` (HTTPS on `:443` and Gatus proxy on `:8443`, HTTP `:80` -> HTTPS redirect)
  - `gatus` (Docker uptime monitor on `127.0.0.1:8080`)
- **Storage Split**:
  - **NVMe SSD**: OS, `systemd`, apps, `shared/models/best.pt`, live PostgreSQL
  - **1 TB HDD (`/mnt/hdd`)**: `paintshop_data` (`01_recording`, `02_ready`), `gatus/data.db`, nightly `pg_dump` backups (`/mnt/hdd/backups/`)
- **Next**: Collect new well-lit 1080p batches via `tools/record.py --stream main` until NVR arrives, retrain `yolo11s-obb` on WSL2, and wire `issue_flags` + OTP auth routes in `PaintShopMES`.
