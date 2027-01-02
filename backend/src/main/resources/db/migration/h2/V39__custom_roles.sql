-- Roles a school makes for itself ("Accountant", "Front office"). A role
-- starts with no pages; school_role_access holds the ones turned on.
CREATE TABLE school_role (
    id          uuid        NOT NULL PRIMARY KEY,
    tenant_id   uuid        NOT NULL,
    name        varchar(60) NOT NULL,
    reach       varchar(16) NOT NULL,
    created_at  timestamp   NOT NULL,
    created_by  uuid,
    updated_at  timestamp   NOT NULL,
    CONSTRAINT uq_school_role_name UNIQUE (tenant_id, name)
);

CREATE TABLE school_role_access (
    id           uuid        NOT NULL PRIMARY KEY,
    role_id      uuid        NOT NULL REFERENCES school_role (id) ON DELETE CASCADE,
    feature_key  varchar(64) NOT NULL,
    access_level varchar(16) NOT NULL,
    CONSTRAINT uq_school_role_access UNIQUE (role_id, feature_key)
);

-- Who is in a custom role. One role per person; no row means the person has
-- their account's own role (full admin, principal, teacher).
CREATE TABLE user_school_role (
    user_id     uuid      NOT NULL PRIMARY KEY,
    tenant_id   uuid      NOT NULL,
    role_id     uuid      NOT NULL REFERENCES school_role (id),
    assigned_at timestamp NOT NULL,
    assigned_by uuid
);

CREATE INDEX idx_user_school_role_role ON user_school_role (role_id);
