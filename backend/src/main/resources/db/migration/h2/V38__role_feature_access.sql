-- What an admin has limited for each role, per menu item: 'VIEW' (read only)
-- or 'NONE' (off). No row means the role has what it always had, so schools
-- that never open Roles & permissions see no change at all.
CREATE TABLE role_feature_access (
    id           uuid        NOT NULL PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    role         varchar(32) NOT NULL,
    feature_key  varchar(64) NOT NULL,
    access_level varchar(16) NOT NULL,
    updated_at   timestamp   NOT NULL,
    updated_by   uuid,
    CONSTRAINT uq_role_feature_access UNIQUE (tenant_id, role, feature_key)
);
