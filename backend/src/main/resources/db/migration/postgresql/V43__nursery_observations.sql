-- What a nursery teacher saw a child do, against one of the NCF Foundational
-- Stage development areas. shared_with_parents decides whether the child's
-- parents see it as it happens; every observation still feeds the termly report.
CREATE TABLE nursery_observation (
    id                  uuid          NOT NULL PRIMARY KEY,
    tenant_id           uuid          NOT NULL,
    student_id          uuid          NOT NULL,
    area                varchar(32)   NOT NULL,
    observed_on         date          NOT NULL,
    note                varchar(600)  NOT NULL,
    photo_display_key   varchar(300),
    photo_thumb_key     varchar(300),
    shared_with_parents boolean       NOT NULL DEFAULT TRUE,
    created_by          uuid,
    created_at          timestamp     NOT NULL
);

CREATE INDEX idx_nursery_observation_student ON nursery_observation (tenant_id, student_id, observed_on);

-- A termly progress report for one child, built from the term's observations.
-- Parents see it only once published_at is set.
CREATE TABLE nursery_term_report (
    id              uuid          NOT NULL PRIMARY KEY,
    tenant_id       uuid          NOT NULL,
    student_id      uuid          NOT NULL,
    title           varchar(60)   NOT NULL,
    period_from     date          NOT NULL,
    period_to       date          NOT NULL,
    overall_comment varchar(1500),
    published_at    timestamp,
    updated_at      timestamp     NOT NULL,
    updated_by      uuid,
    CONSTRAINT uq_nursery_term_report UNIQUE (student_id, title)
);

-- One line of a term report per development area.
CREATE TABLE nursery_term_report_area (
    id        uuid         NOT NULL PRIMARY KEY,
    report_id uuid         NOT NULL REFERENCES nursery_term_report (id) ON DELETE CASCADE,
    area      varchar(32)  NOT NULL,
    progress  varchar(16),
    comment   varchar(800),
    CONSTRAINT uq_nursery_term_report_area UNIQUE (report_id, area)
);
