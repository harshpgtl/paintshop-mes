CREATE TABLE IF NOT EXISTS issue_flags (
    id          BIGSERIAL PRIMARY KEY,
    event_id    BIGINT NOT NULL REFERENCES detection_log(id) ON DELETE CASCADE,
    issue_type  VARCHAR(32) NOT NULL,
    note        TEXT,
    flagged_by  INTEGER REFERENCES users(id),
    status      VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    CONSTRAINT issue_flags_unique_report UNIQUE (event_id, issue_type, flagged_by)
);

CREATE INDEX IF NOT EXISTS idx_issue_flags_event_id ON issue_flags (event_id);
CREATE INDEX IF NOT EXISTS idx_issue_flags_status ON issue_flags (status);
