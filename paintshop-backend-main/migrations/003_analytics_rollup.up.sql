ALTER DATABASE paintshop_mes SET timezone TO 'Asia/Kolkata';

UPDATE detection_log SET color = 'PALE WHITE' WHERE color IS NULL OR TRIM(color) = '';
ALTER TABLE detection_log ALTER COLUMN color SET DEFAULT 'PALE WHITE';

CREATE TABLE IF NOT EXISTS analytics_hourly (
    bucket_hour   TIMESTAMPTZ NOT NULL,
    part_type     VARCHAR(16) NOT NULL,
    color         VARCHAR(12) NOT NULL DEFAULT 'PALE WHITE',
    sap_code      VARCHAR(10) NOT NULL DEFAULT 'UNMAPPED',
    total_count   INTEGER NOT NULL DEFAULT 0,
    revised_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket_hour, part_type, color, sap_code)
);

CREATE INDEX IF NOT EXISTS idx_analytics_hourly_bucket ON analytics_hourly (bucket_hour DESC);

CREATE TABLE IF NOT EXISTS analytics_watermark (
    id                 INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    last_detection_id  BIGINT NOT NULL DEFAULT 0,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO analytics_watermark (id, last_detection_id)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;
