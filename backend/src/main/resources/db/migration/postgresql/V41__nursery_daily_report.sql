-- A nursery child's day, written by their teacher and sent to their parents.
-- One row per child per day. Parents only ever see rows with sent_at set.
-- Deliberately no health fields (medicine, injuries): those need their own
-- consent and access rules before they are stored.
CREATE TABLE nursery_daily_report (
    id             uuid         NOT NULL PRIMARY KEY,
    tenant_id      uuid         NOT NULL,
    student_id     uuid         NOT NULL,
    report_date    date         NOT NULL,
    mood           varchar(16),
    morning_snack  varchar(16),
    lunch          varchar(16),
    afternoon_snack varchar(16),
    nap_from       time,
    nap_to         time,
    no_nap         boolean      NOT NULL DEFAULT FALSE,
    toilet_visits  integer,
    requests       varchar(200),
    note           varchar(500),
    sent_at        timestamp,
    updated_at     timestamp    NOT NULL,
    updated_by     uuid,
    CONSTRAINT uq_nursery_daily_report UNIQUE (student_id, report_date)
);

CREATE INDEX idx_nursery_daily_report_tenant_date ON nursery_daily_report (tenant_id, report_date);

-- What the whole class did that day: one line shared by every child's report.
CREATE TABLE nursery_class_day (
    id               uuid         NOT NULL PRIMARY KEY,
    tenant_id        uuid         NOT NULL,
    class_section_id uuid         NOT NULL,
    report_date      date         NOT NULL,
    activities       varchar(1000),
    updated_at       timestamp    NOT NULL,
    updated_by       uuid,
    CONSTRAINT uq_nursery_class_day UNIQUE (class_section_id, report_date)
);
