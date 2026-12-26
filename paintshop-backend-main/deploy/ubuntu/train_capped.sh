#!/usr/bin/env bash
set -euo pipefail

systemd-run --scope \
  -p AllowedCPUs=8-19 \
  -p CPUWeight=20 \
  -p MemoryMax=7G \
  -p IOSchedulingClass=idle \
  env FLUME_ENV=production DATA_DIR=/mnt/data/PaintShopData \
  /opt/flume/venv/bin/python /opt/flume/tools/wsl2/train_linux.py "$@"
