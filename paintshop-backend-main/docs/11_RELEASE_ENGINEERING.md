# Release Engineering & Production Updates (`HPZ2-G9`)

Production updates on `HPZ2-G9` (`/opt/paintshop/`) separate **code** (Git), **environment config** (`.env` / `.env.local`), **database migrations** (`migrations/`), and **model weights** (`shared/models/best.pt`).

---

## 1. Directory Layout (`/opt/paintshop/`)

```text
/opt/paintshop/
├── flume-backend/              # Git clone of paintshop-backend-flume
│   ├── .env                    # Production env (FLUME_ENV=production, STREAM_MODE=main)
│   └── venv/
├── frontend/                   # Git clone of PaintShopMES
│   └── .env.local              # Production env (NODE_ENV=production, DATABASE_URL, SMTP)
├── shared/
│   ├── data/                   # DATA_DIR (batches, recordings, mlflow.db, logs)
│   ├── models/best.pt          # Active production weights (MODEL_PATH)
│   └── node/                   # Node.js runtime
└── deploy.sh                   # Pulls, builds, restarts, and health-checks
```

---

## 2. Code Releases (`flume-backend` and `frontend`)

1. Push tested changes from dev to `main` on GitHub.
2. Run `/opt/paintshop/deploy.sh` on `HPZ2-G9`:
   - Records `PREV_SHA=$(git rev-parse HEAD)` for instant rollback.
   - Pulls `main` (`git pull --ff-only origin main`) using the read-only GitHub deploy token.
   - `.env`, `.env.local`, and `/opt/paintshop/shared/` are untouched (`FLUME_ENV=production`, `STREAM_MODE=main`, `DATA_DIR`, and `MODEL_PATH` stay locked).
   - Updates `flume-backend/venv` dependencies and builds `frontend` (`npm ci` then `npm run build`).
   - Restarts `systemd` services (`paintshop_backend` and `paintshop_frontend`) and verifies `/api/v1/health` and `:3000` (auto-rolling back to `PREV_SHA` if health checks fail).

---

## 3. Database Schema Migrations (`flume-backend/migrations/`)

- Every schema change is tracked as a numbered pair: `NNN_<name>.up.sql` and `NNN_<name>.down.sql` (starting with `001_initial_schema.up.sql` / `001_initial_schema.down.sql`).
- Apply pending `.up.sql` migrations to PostgreSQL before restarting services.

---

## 4. Model Weight Updates (`/opt/paintshop/shared/models/best.pt`)

- Model training and promotion happen offline, independent of code releases.
- Copy the verified `best.pt` to `/opt/paintshop/shared/models/best.pt` between shifts and restart `paintshop_backend` (or call `/api/v1/model/reload`).

---

## 5. Systemd Service Definitions (`paintshop_backend` and `paintshop_frontend`)

```bash
sudo tee /etc/systemd/system/paintshop_backend.service > /dev/null <<'EOF'
[Unit]
Description=Flume Vision Backend
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=it
WorkingDirectory=/opt/paintshop/flume-backend
ExecStart=/opt/paintshop/flume-backend/venv/bin/python app.py --host 127.0.0.1 --port 8000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/systemd/system/paintshop_frontend.service > /dev/null <<'EOF'
[Unit]
Description=PaintShopMES Next.js Frontend
After=network-online.target paintshop_backend.service
Wants=network-online.target

[Service]
Type=simple
User=it
WorkingDirectory=/opt/paintshop/frontend
Environment=PATH=/opt/paintshop/shared/node/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/opt/paintshop/shared/node/bin/npm run start -- --port 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now paintshop_backend paintshop_frontend
```

---

## 6. Lean Build & Workstation Deploy Scripts (Current Workflow)

- **Windows Build & Upload (`D:\Projects\deploy_to_workstation.bat`)**:
  1. Calls `build_lean_backend.bat` -> packages inference-only runtime (`app.py`, `requirements.txt`, `config/`, `core/`, `mes/`, `vision/`, `web/`, `migrations/`, `tools/record.py`) into `flume_backend_release.tar.gz` (~34 KB).
  2. Calls `build_lean_frontend.bat` -> runs `npm run build` (`output: "standalone"`) and packages `.next/standalone`, `.next/static`, and `public/` into `paintshopmes-frontend.tar.gz`.
  3. `scp`s both `.tar.gz` bundles to `it@192.168.23.85:/tmp/`.
- **Ubuntu Deploy (`/opt/paintshop/local_deploy.sh`)**:
  - Stops `paintshop_backend` and `paintshop_frontend`.
  - Extracts `flume_backend_release.tar.gz` into `/opt/paintshop/flume-backend` (preserving `venv/` and `.env` symlink).
  - Replaces `/opt/paintshop/frontend` with `paintshopmes-frontend.tar.gz` and symlinks `shared/env/frontend.env.local` -> `.env.local`.
  - Starts both services and prints live `PID`, `MEMORY`, and `CPU`.

---

## 7. Workstation Shell Helpers (`~/.bashrc` on `HPZ2-G9`)

- `local_dep` (`/opt/paintshop/local_deploy.sh`): Offline/direct deploy fallback when GitHub is unavailable (deploys bundles uploaded by `deploy_to_workstation.bat`).
- `venv`: Activates `/opt/paintshop/flume-backend/venv`.
- `pshop {start|stop|restart|status|logs} [all|backend|frontend]`: Wraps `systemctl` and `journalctl` for `paintshop_backend` and `paintshop_frontend`.
- `cleanpyc [dir]`: Removes `__pycache__` and `.pyc` files.
