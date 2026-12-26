# Flume & PaintShopMES Documentation Index

- [STATUS.md](STATUS.md) — Current production status and active system state
- [01_DOMAIN_PHYSICS.md](01_DOMAIN_PHYSICS.md) — Camera geometry, lighting, conveyor physics, and OBB/homography rationale
- [02_ARCHITECTURE.md](02_ARCHITECTURE.md) — End-to-end vision, MES, and PostgreSQL architecture
- [03_DECISIONS_ADR.md](03_DECISIONS_ADR.md) — Architecture Decision Records
- [04_DATA.md](04_DATA.md) — `data_dir` layout, batch naming, and dataset export pipeline
- [05_ANNOTATION.md](05_ANNOTATION.md) — Class definitions, OBB labeling rules, and `negative` tags
- [06_TRAINING.md](06_TRAINING.md) — WSL2 training workflow and MLflow tracking
- [07_EVAL.md](07_EVAL.md) — Evaluation metrics, visual inspection, and promotion gate
- [08_BENCHMARKS.md](08_BENCHMARKS.md) — Model version benchmarks
- [09_DEPLOYMENT_UBUNTU.md](09_DEPLOYMENT_UBUNTU.md) — `HPZ2-G9` Ubuntu setup, Caddy HTTPS, `ufw`, Gatus, storage split, and `pg_dump`
- [10_RUNBOOK_DEBUG.md](10_RUNBOOK_DEBUG.md) — Common failure modes and debugging commands
- [11_RELEASE_ENGINEERING.md](11_RELEASE_ENGINEERING.md) — Lean release builds, `deploy_to_workstation.bat`, `deploy.sh` (`pdeploy`), and DB migrations
- [12_algo_improvements.md](12_algo_improvements.md) — Algorithmic + model decision pipeline (tracking, revision, confirmation, DB batching)
- [api/openapi.json](api/openapi.json) — OpenAPI 3.1.0 spec + Bruno collection (`docs/api/collection/`)
