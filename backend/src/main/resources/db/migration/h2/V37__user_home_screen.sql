-- The page each staff member chose to start on, from My preferences.
-- No row means "the page my role has always started on", so nobody's landing
-- page changes until they pick one.
CREATE TABLE user_home_screen (
    user_id     uuid        NOT NULL PRIMARY KEY,
    tenant_id   uuid        NOT NULL,
    feature_key varchar(64) NOT NULL,
    updated_at  timestamp   NOT NULL
);
CREATE INDEX idx_user_home_screen_tenant ON user_home_screen (tenant_id);
