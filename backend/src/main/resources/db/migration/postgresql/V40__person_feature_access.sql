-- One staff member's exceptions to their role, per menu item: 'FULL', 'VIEW'
-- or 'NONE'. No row means they follow their role, so nothing changes for
-- anyone until an admin sets one.
CREATE TABLE user_feature_access (
    id           uuid        NOT NULL PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    user_id      uuid        NOT NULL,
    feature_key  varchar(64) NOT NULL,
    access_level varchar(16) NOT NULL,
    updated_at   timestamp   NOT NULL,
    updated_by   uuid,
    CONSTRAINT uq_user_feature_access UNIQUE (user_id, feature_key)
);

CREATE INDEX idx_user_feature_access_tenant ON user_feature_access (tenant_id);
