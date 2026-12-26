import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any, Optional
from contextlib import contextmanager
from sqlalchemy import create_engine, Column, Integer, BigInteger, String, Float, Boolean, DateTime, func, desc, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from core.config import settings
from core.types import Detection

Base = declarative_base()

class PredictionRecord(Base):
    __tablename__ = "predictions"
    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    camera_id = Column(String(32), index=True)
    track_id = Column(Integer, nullable=True)
    part_type = Column(String(64))
    size_class = Column(String(32), nullable=True)
    color = Column(String(32), nullable=True)
    sap_code = Column(String(64), nullable=True)
    confidence = Column(Float)
    image_path = Column(String(256), nullable=True)

class DetectionLogRecord(Base):
    __tablename__ = "detection_log"
    id = Column(BigInteger, primary_key=True, autoincrement=True)
    part_type = Column(String(16), nullable=False)
    size_spec = Column(String(16), nullable=True)
    color = Column(String(12), nullable=True)
    sap_code = Column(String(10), nullable=True)
    confidence = Column(Float, nullable=False)
    fused_from = Column(String(16), nullable=False)
    revised = Column(Boolean, nullable=False, default=False)
    revised_from = Column(String(16), nullable=True)
    detected_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

class StorageRepository:
    def __init__(self, db_path: Optional[Path] = None):
        database_url = os.environ.get("DATABASE_URL", "").strip()
        self.use_postgres = bool(database_url and db_path is None)
        if self.use_postgres:
            self.engine = create_engine(database_url, pool_pre_ping=True)
        else:
            paths = settings.storage.resolve_paths()
            target = db_path or paths["db"]
            self.engine = create_engine(f"sqlite:///{target}", connect_args={"check_same_thread": False})
            Base.metadata.create_all(self.engine)
        self.session_factory = sessionmaker(bind=self.engine)
        self._sap_codes_cache: Optional[set] = None
        self._sap_codes_expires_at: float = 0.0

    def _get_valid_sap_codes(self, sess: Session) -> set:
        """Caches valid sap_map codes for 60s to avoid querying sap_map on every detection."""
        now = time.monotonic()
        if self._sap_codes_cache is not None and now < self._sap_codes_expires_at:
            return self._sap_codes_cache
        rows = sess.execute(text("SELECT sap_code FROM sap_map")).fetchall()
        self._sap_codes_cache = {r[0] for r in rows}
        self._sap_codes_expires_at = now + 60.0
        return self._sap_codes_cache

    @contextmanager
    def session(self):
        """Yields a managed database session with auto-commit and safe rollback."""
        sess: Session = self.session_factory()
        try:
            yield sess
            sess.commit()
        except Exception:
            sess.rollback()
            raise
        finally:
            sess.close()

    def record_detections(
        self,
        detections: List[Detection],
        camera_id: str,
        image_path: Optional[str] = None
    ) -> List[int]:
        """Saves batch of part detections into the production database."""
        if not detections:
            return []
        ids = []
        with self.session() as sess:
            valid_sap_codes = self._get_valid_sap_codes(sess) if self.use_postgres else None

            for det in detections:
                if self.use_postgres:
                    conf_pct = round(max(0.0, min(100.0, det.confidence * 100.0 if det.confidence <= 1.0 else det.confidence)), 2)
                    raw_sap = det.sap_code[:10] if det.sap_code else None
                    safe_sap = raw_sap if (raw_sap and valid_sap_codes and raw_sap in valid_sap_codes) else None
                    safe_color = (det.color.strip()[:12] if (det.color and det.color.strip()) else "PALE WHITE")
                    is_rev = bool(getattr(det, "revised", False))
                    rev_from = getattr(det, "revised_from", None)
                    safe_rev_from = (rev_from.strip()[:16] if (is_rev and rev_from and rev_from.strip()) else None)
                    if is_rev and not safe_rev_from:
                        is_rev = False
                    rec = DetectionLogRecord(
                        part_type=(det.class_name or "")[:16],
                        size_spec=(det.size_class[:16] if det.size_class else None),
                        color=safe_color,
                        sap_code=safe_sap,
                        confidence=conf_pct,
                        fused_from=(det.fused_from or camera_id or "CAM1")[:16],
                        revised=is_rev,
                        revised_from=safe_rev_from,
                    )
                else:
                    rec = PredictionRecord(
                        camera_id=camera_id,
                        track_id=det.track_id,
                        part_type=det.class_name,
                        size_class=det.size_class,
                        color=det.color,
                        sap_code=det.sap_code,
                        confidence=det.confidence,
                        image_path=image_path
                    )
                sess.add(rec)
                sess.flush()
                ids.append(rec.id)
        return ids

    def refresh_analytics_rollup(self) -> int:
        """Incrementally rolls up finalized detection_log rows into analytics_hourly."""
        if not self.use_postgres:
            return 0
        with self.session() as sess:
            wm_row = sess.execute(
                text("SELECT last_detection_id FROM analytics_watermark WHERE id = 1 FOR UPDATE")
            ).fetchone()
            last_id = int(wm_row[0]) if wm_row else 0

            max_row = sess.execute(
                text(
                    "SELECT COALESCE(MAX(id), :last_id) FROM detection_log "
                    "WHERE id > :last_id AND detected_at < NOW() - INTERVAL '2 seconds'"
                ),
                {"last_id": last_id},
            ).fetchone()
            new_max_id = int(max_row[0]) if max_row else last_id
            if new_max_id <= last_id:
                return 0

            sess.execute(
                text(
                    """
                    INSERT INTO analytics_hourly (bucket_hour, part_type, color, sap_code, total_count, revised_count)
                    SELECT
                        date_trunc('hour', detected_at AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS bucket_hour,
                        part_type,
                        COALESCE(NULLIF(TRIM(color), ''), 'PALE WHITE') AS color,
                        COALESCE(sap_code, 'UNMAPPED') AS sap_code,
                        COUNT(*)::int AS total_count,
                        SUM(CASE WHEN revised THEN 1 ELSE 0 END)::int AS revised_count
                    FROM detection_log
                    WHERE id > :last_id AND id <= :new_max_id
                    GROUP BY 1, 2, 3, 4
                    ON CONFLICT (bucket_hour, part_type, color, sap_code)
                    DO UPDATE SET
                        total_count = analytics_hourly.total_count + EXCLUDED.total_count,
                        revised_count = analytics_hourly.revised_count + EXCLUDED.revised_count
                    """
                ),
                {"last_id": last_id, "new_max_id": new_max_id},
            )
            sess.execute(
                text("UPDATE analytics_watermark SET last_detection_id = :new_max_id, updated_at = NOW() WHERE id = 1"),
                {"new_max_id": new_max_id},
            )
            return new_max_id - last_id

    def get_recent(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Retrieves most recent component detections ordered by timestamp."""
        with self.session() as sess:
            if self.use_postgres:
                records = (
                    sess.query(DetectionLogRecord)
                    .order_by(desc(DetectionLogRecord.detected_at))
                    .limit(limit)
                    .all()
                )
                return [
                    {
                        "id": r.id,
                        "timestamp": r.detected_at.isoformat() if r.detected_at else "",
                        "camera_id": r.fused_from,
                        "track_id": None,
                        "part_type": r.part_type,
                        "size_class": r.size_spec,
                        "color": r.color,
                        "sap_code": r.sap_code,
                        "confidence": r.confidence,
                        "image_path": None
                    }
                    for r in records
                ]
            records = (
                sess.query(PredictionRecord)
                .order_by(desc(PredictionRecord.timestamp))
                .limit(limit)
                .all()
            )
            return [
                {
                    "id": r.id,
                    "timestamp": r.timestamp.isoformat() if r.timestamp else "",
                    "camera_id": r.camera_id,
                    "track_id": r.track_id,
                    "part_type": r.part_type,
                    "size_class": r.size_class,
                    "color": r.color,
                    "sap_code": r.sap_code,
                    "confidence": r.confidence,
                    "image_path": r.image_path
                }
                for r in records
            ]

    def get_summary(self) -> Dict[str, Any]:
        """Calculates total parts and breakdown by part type, size class, and color."""
        with self.session() as sess:
            if self.use_postgres:
                total = sess.query(func.count(DetectionLogRecord.id)).scalar() or 0
                part_counts = (
                    sess.query(DetectionLogRecord.part_type, func.count(DetectionLogRecord.id))
                    .group_by(DetectionLogRecord.part_type)
                    .all()
                )
                color_counts = (
                    sess.query(DetectionLogRecord.color, func.count(DetectionLogRecord.id))
                    .group_by(DetectionLogRecord.color)
                    .all()
                )
                return {
                    "total_detections": total,
                    "unique_tracks": total,
                    "by_part_type": {p: c for p, c in part_counts if p},
                    "by_color": {col: c for col, c in color_counts if col}
                }
            total = sess.query(func.count(PredictionRecord.id)).scalar() or 0
            unique_tracks = sess.query(func.count(func.distinct(PredictionRecord.track_id))).scalar() or 0

            part_counts = (
                sess.query(PredictionRecord.part_type, func.count(PredictionRecord.id))
                .group_by(PredictionRecord.part_type)
                .all()
            )
            color_counts = (
                sess.query(PredictionRecord.color, func.count(PredictionRecord.id))
                .group_by(PredictionRecord.color)
                .all()
            )

            return {
                "total_inspections": total,
                "unique_parts_count": unique_tracks,
                "by_part_type": {k or "unknown": v for k, v in part_counts},
                "by_color": {k or "unknown": v for k, v in color_counts}
            }

_storage_instance: Optional[StorageRepository] = None

def get_storage() -> StorageRepository:
    """Returns singleton database repository instance."""
    global _storage_instance
    if _storage_instance is None:
        _storage_instance = StorageRepository()
    return _storage_instance
