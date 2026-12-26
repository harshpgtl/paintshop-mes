#!/usr/bin/env bash
set -euo pipefail

# PaintShopMES / Flume - Fresh Ubuntu Workstation Bootstrap
# Run from the Flume repository root: bash deploy/ubuntu/setup.sh

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BASE_DIR="/opt/paintshop"
HDD_DATA="/mnt/hdd/paintshop_data"

G='\033[0;32m' Y='\033[1;33m' C='\033[0;36m' N='\033[0m'
node() { printf "  ${C}●${N} %-36s [%b]\n" "$1" "$2"; }
edge() { echo -e "  ${C}│${N}"; echo -e "  ${C}▼${N}"; }

echo "  PaintShop · Workstation Bootstrap"
echo "  ================================="

# 1. System packages
sudo apt-get update -qq
sudo apt-get install -y -qq postgresql postgresql-contrib ffmpeg curl git ca-certificates tar xz-utils btop
node "System Packages (incl. btop)" "${G}OK${N}"
edge

if ! command -v uv >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

# 2. Directory layout (production records only; no batches/archive on inference box)
echo "[2/7] Creating directory layout..."
sudo mkdir -p "$BASE_DIR"/{flume-backend,frontend,shared/env,shared/models,shared/node}
sudo chown -R "$USER:$USER" "$BASE_DIR"
sudo mkdir -p "$HDD_DATA"/{01_recording,02_ready}
sudo chown -R "$USER:$USER" "$HDD_DATA"

# 3. Interactive credential prompts
echo "[3/7] Configuring credentials..."
read -rp "PostgreSQL DB name [paintshop_mes]: " DB_NAME
DB_NAME="${DB_NAME:-paintshop_mes}"
read -rp "PostgreSQL DB user [paintshop]: " DB_USER
DB_USER="${DB_USER:-paintshop}"
read -rsp "PostgreSQL DB password: " DB_PASS; echo ""
read -rp "CAM1 (Front) Main RTSP URL: " CAM1_RTSP
read -rp "CAM2 (Back) Main RTSP URL: " CAM2_RTSP
read -rsp "GitHub Read-Only PAT (for pdeploy): " GH_TOKEN; echo ""

# 4. PostgreSQL setup + migrations
echo "[4/7] Setting up PostgreSQL & applying migrations..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"

for sql in "$REPO_ROOT"/migrations/*.up.sql; do
  echo "  Applying $(basename "$sql")..."
  PGPASSWORD="$DB_PASS" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f "$sql" || true
done

# 5. Python venv (uv) + Node.js 20 LTS
echo "[5/7] Setting up Python venv (uv) and Node.js..."
if [ ! -d "$BASE_DIR/flume-backend/venv" ]; then
  python3 -m venv "$BASE_DIR/flume-backend/venv"
fi
"$BASE_DIR/flume-backend/venv/bin/python" -m ensurepip --upgrade >/dev/null 2>&1 || true
uv pip install --python "$BASE_DIR/flume-backend/venv/bin/python" -r "$REPO_ROOT/requirements.txt"

if [ ! -x "$BASE_DIR/shared/node/bin/node" ]; then
  NODE_VER="v20.18.1"
  curl -fsSL "https://nodejs.org/dist/${NODE_VER}/node-${NODE_VER}-linux-x64.tar.xz" -o /tmp/node.tar.xz
  tar -xJf /tmp/node.tar.xz -C "$BASE_DIR/shared/node" --strip-components=1
  rm -f /tmp/node.tar.xz
fi

# 6. Env files, GitHub token, deploy.sh, and ~/.bashrc alias
echo "[6/7] Writing env files, deploy.sh, and bashrc alias..."
cat <<EOF > "$BASE_DIR/shared/env/backend.env.local"
FLUME_ENV=production
DATA_DIR=$HDD_DATA
DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}
MODEL_PATH=$BASE_DIR/shared/models/best.pt
CAM1_MAIN_RTSP_URL=$CAM1_RTSP
CAM2_MAIN_RTSP_URL=$CAM2_RTSP
EOF
chmod 600 "$BASE_DIR/shared/env/backend.env.local"

cat <<EOF > "$BASE_DIR/shared/env/frontend.env.local"
DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}
FLUME_API_URL=http://127.0.0.1:8000
EOF
chmod 600 "$BASE_DIR/shared/env/frontend.env.local"

printf "%s\n" "$GH_TOKEN" > "$BASE_DIR/.github_token"
chmod 600 "$BASE_DIR/.github_token"

cat <<'DEPLOY_EOF' > "$BASE_DIR/deploy.sh"
#!/usr/bin/env bash
set -euo pipefail

G='\033[0;32m' Y='\033[1;33m' R='\033[0;31m' C='\033[0;36m' N='\033[0m'
node() { printf "  ${C}●${N} %-36s [%b]\n" "$1" "$2"; }
edge() { echo -e "  ${C}│${N}"; echo -e "  ${C}▼${N}"; }

MODE="github"
if [ "${1:-}" = "--local" ]; then
  MODE="local"
fi

echo "  PaintShopMES · Deploy Pipeline ($MODE)"
echo "  ======================================"

if [ "$MODE" = "github" ]; then
  TOKEN_FILE="/opt/paintshop/.github_token"
  TOKEN="${GITHUB_TOKEN:-}"
  if [ -z "$TOKEN" ] && [ -f "$TOKEN_FILE" ]; then
    TOKEN=$(tr -d '[:space:]' < "$TOKEN_FILE")
  fi
  if [ -z "$TOKEN" ]; then
    node "GitHub Auth" "${R}MISSING TOKEN${N}"
    echo "  Save your read-only GitHub PAT to $TOKEN_FILE (chmod 600) or use: pdeploy --local"
    exit 1
  fi

  fetch_release_asset() {
    local repo="$1" asset_name="$2" dest="$3"
    local api_url="https://api.github.com/repos/${repo}/releases/latest"
    local asset_url
    asset_url=$(curl -sfL -H "Authorization: Bearer ${TOKEN}" -H "Accept: application/vnd.github+json" "$api_url" \
      | python3 -c "import sys,json; d=json.load(sys.stdin); print(next((a['url'] for a in d.get('assets',[]) if a['name']=='${asset_name}'), ''))")
    if [ -z "$asset_url" ]; then
      node "Fetch ${asset_name}" "${Y}NOT FOUND${N}"
      return 1
    fi
    curl -sfL -H "Authorization: Bearer ${TOKEN}" -H "Accept: application/octet-stream" "$asset_url" -o "$dest"
    node "Fetch ${asset_name}" "${G}OK${N}"
  }

  fetch_release_asset "innovationsoftware7-sudo/paintshop-backend-flume" "flume_backend_release.tar.gz" "/tmp/flume_backend_release.tar.gz" || true
  fetch_release_asset "innovationsoftware7-sudo/Autopaintshop-integrationtesting" "paintshopmes-frontend.tar.gz" "/tmp/paintshopmes-frontend.tar.gz" || true
  edge
fi

sudo systemctl stop paintshop_backend paintshop_frontend || true
node "Stop Services" "${G}OK${N}"
edge

if [ -f /tmp/flume_backend_release.tar.gz ]; then
  tar -xzf /tmp/flume_backend_release.tar.gz -C /opt/paintshop/flume-backend
  ln -sf /opt/paintshop/shared/env/backend.env.local /opt/paintshop/flume-backend/.env
  rm -f /tmp/flume_backend_release.tar.gz
  node "Deploy flume-backend" "${G}UPDATED${N}"
else
  node "Deploy flume-backend" "${Y}SKIPPED${N}"
fi
edge

if [ -f /tmp/paintshopmes-frontend.tar.gz ]; then
  rm -rf /opt/paintshop/frontend
  mkdir -p /opt/paintshop/frontend
  tar -xzf /tmp/paintshopmes-frontend.tar.gz -C /opt/paintshop/frontend --strip-components=1
  ln -sf /opt/paintshop/shared/env/frontend.env.local /opt/paintshop/frontend/.env.local
  rm -f /tmp/paintshopmes-frontend.tar.gz
  node "Deploy paintshopmes-frontend" "${G}UPDATED${N}"
else
  node "Deploy paintshopmes-frontend" "${Y}SKIPPED${N}"
fi
edge

sudo systemctl start paintshop_backend paintshop_frontend
sleep 2
node "Start Services" "${G}ACTIVE${N}"
DEPLOY_EOF
chmod +x "$BASE_DIR/deploy.sh"

if ! grep -q "# >>> paintshop-workstation >>>" "$HOME/.bashrc"; then
  cat <<'BASHRC_EOF' >> "$HOME/.bashrc"

# >>> paintshop-workstation >>>
alias cls=clear
export PATH=$HOME/.local/bin:$PATH
clear
# nvidia-smi # on-startup
btop

cleanpyc() {
  local target="${1:-.}"
  find "$target" -type d -name "__pycache__" -exec rm -rf {} +
  find "$target" -type f -name "*.pyc" -delete
}

alias venv="source /opt/paintshop/flume-backend/venv/bin/activate"

pshop() {
  local action="${1:-status}"
  local target="${2:-all}"
  local units=()
  [ "$target" = "all" ] || [ "$target" = "backend" ] && units+=(paintshop_backend)
  [ "$target" = "all" ] || [ "$target" = "frontend" ] && units+=(paintshop_frontend)

  case "$action" in
    start|stop|restart)
      sudo systemctl "$action" "${units[@]}"
      ;;
    status)
      systemctl status "${units[@]}" --no-pager
      ;;
    logs)
      local unit="paintshop_backend"
      [ "$target" = "frontend" ] && unit="paintshop_frontend"
      journalctl -u "$unit" -f -n 100
      ;;
    *)
      echo "Usage: pshop {start|stop|restart|status|logs} [all|backend|frontend]"
      ;;
  esac
}

alias pdeploy=/opt/paintshop/deploy.sh

precord() {
  if [ "$#" -ne 2 ]; then
    echo "Usage: precord DURATION_MINS SEGMENT_MINS"
    return 2
  fi

  venv
  python /opt/paintshop/flume-backend/tools/record.py \
    --duration-mins "$1" \
    --segment-mins "$2"
}
# <<< paintshop-workstation <<<
fi

# 7. Systemd services
echo "[7/7] Installing systemd services..."
cat <<EOF | sudo tee /etc/systemd/system/paintshop_backend.service >/dev/null
[Unit]
Description=PaintShop Flume Backend
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$BASE_DIR/flume-backend
ExecStart=$BASE_DIR/flume-backend/venv/bin/python app.py --port 8000
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat <<EOF | sudo tee /etc/systemd/system/paintshop_frontend.service >/dev/null
[Unit]
Description=PaintShopMES Frontend
After=network-online.target paintshop_backend.service

[Service]
Type=simple
User=$USER
WorkingDirectory=$BASE_DIR/frontend
Environment=PORT=3000
ExecStart=$BASE_DIR/shared/node/bin/node server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable paintshop_backend paintshop_frontend

echo "=========================================="
echo "  Bootstrap Complete!"
echo "  Run: source ~/.bashrc && pdeploy"
echo "=========================================="
