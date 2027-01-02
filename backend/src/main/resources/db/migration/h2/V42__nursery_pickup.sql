-- A nursery child's arrival and collection, one row per child per day.
-- collector_kind says who took the child: PARENT (a linked guardian),
-- CONTACT (someone on the authorised pick-up list) or OTHER (not on the list,
-- released by the office, with a reason in note).
CREATE TABLE nursery_pickup (
    id                 uuid         NOT NULL PRIMARY KEY,
    tenant_id          uuid         NOT NULL,
    student_id         uuid         NOT NULL,
    pickup_date        date         NOT NULL,
    arrived_at         timestamp,
    arrived_by         uuid,
    collected_at       timestamp,
    collector_kind     varchar(16),
    collector_ref      uuid,
    collector_name     varchar(120),
    collector_relation varchar(60),
    released_by        uuid,
    note               varchar(300),
    CONSTRAINT uq_nursery_pickup UNIQUE (student_id, pickup_date)
);

CREATE INDEX idx_nursery_pickup_tenant_day ON nursery_pickup (tenant_id, pickup_date);
