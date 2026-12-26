CREATE TABLE IF NOT EXISTS users (
    id          SERIAL PRIMARY KEY,
    full_name   VARCHAR(64),
    email       VARCHAR(64) NOT NULL UNIQUE,
    role        VARCHAR(5) NOT NULL DEFAULT 'read' CHECK (role IN ('admin', 'read', 'write')),
    phone       VARCHAR(10) UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sap_map (
    id                    SERIAL PRIMARY KEY,
    part_type             VARCHAR(16) NOT NULL,
    size_spec             VARCHAR(16) NOT NULL,
    color                 VARCHAR(12) NOT NULL,
    stud_size             VARCHAR(12),
    material_description  TEXT NOT NULL,
    sap_code              VARCHAR(10) NOT NULL UNIQUE,
    is_active             BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    model                 VARCHAR(3),
    pcd                   VARCHAR(5),
    CONSTRAINT sap_map_unique_variant UNIQUE NULLS NOT DISTINCT (part_type, size_spec, color, stud_size)
);

CREATE TABLE IF NOT EXISTS detection_log (
    id            BIGSERIAL PRIMARY KEY,
    part_type     VARCHAR(16) NOT NULL,
    size_spec     VARCHAR(16),
    color         VARCHAR(12),
    sap_code      VARCHAR(10) REFERENCES sap_map(sap_code),
    confidence    REAL NOT NULL CHECK (confidence >= 0 AND confidence <= 100),
    fused_from    VARCHAR(16) NOT NULL,
    revised       BOOLEAN NOT NULL DEFAULT FALSE,
    revised_from  VARCHAR(16),
    detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((revised = FALSE AND revised_from IS NULL) OR (revised = TRUE AND revised_from IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_detection_log_detected_at ON detection_log (detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_detection_log_sap_code ON detection_log (sap_code);
