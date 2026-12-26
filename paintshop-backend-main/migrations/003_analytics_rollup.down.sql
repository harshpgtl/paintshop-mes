DROP TABLE IF EXISTS analytics_hourly;
DROP TABLE IF EXISTS analytics_watermark;
ALTER TABLE detection_log ALTER COLUMN color DROP DEFAULT;
