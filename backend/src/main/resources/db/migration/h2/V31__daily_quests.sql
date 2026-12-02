-- Daily quests: something a family child does every day -- for a set number of
-- days ("Read 20 pages, 21 days") or with no end ("Practise piano"). The child
-- ticks each day; the parent approves or rejects each tick.
--
-- Missed days either just don't count (restart_on_miss = false), or restart
-- the count when a calendar week has more misses than allowed_misses_per_week.
--
-- Each approved day, and each bonus, is also written as an APPROVED
-- parent_quests row (quest_id), so levels, badges, streaks and XP charts count
-- it with no second path through any of them.
create table if not exists daily_quests (
    id                       uuid primary key,
    tenant_id                uuid         not null,
    academic_year_id         uuid         not null,
    student_id               uuid         not null references students (id),
    title                    varchar(80)  not null,
    emoji                    varchar(16),
    xp_per_day               integer      not null,
    target_days              integer,
    bonus_xp                 integer      not null,
    restart_on_miss          boolean      not null,
    allowed_misses_per_week  integer      not null,
    status                   varchar(20)  not null,
    started_on               date         not null,
    milestone_paid           integer      not null,
    created_by_user_id       uuid,
    created_at               timestamp(6)    not null,
    finished_at              timestamp(6)
);
create index if not exists ix_daily_quests_student on daily_quests (student_id);

create table if not exists daily_quest_days (
    id                  uuid primary key,
    tenant_id           uuid         not null,
    academic_year_id    uuid         not null,
    daily_quest_id      uuid         not null references daily_quests (id),
    student_id          uuid         not null references students (id),
    quest_day           date         not null,
    status              varchar(20)  not null,
    quest_id            uuid,
    submitted_at        timestamp(6)    not null,
    reviewed_at         timestamp(6),
    constraint uq_daily_quest_day unique (daily_quest_id, quest_day)
);
create index if not exists ix_daily_quest_days_quest on daily_quest_days (daily_quest_id);
