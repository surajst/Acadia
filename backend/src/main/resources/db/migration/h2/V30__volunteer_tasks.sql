-- Volunteer tasks: something helpful a family child did on their own, written
-- up (and optionally photographed) by the child and sent to a parent, who
-- rewards it with XP of their choosing or not.
--
-- A rewarded task is also written as an APPROVED parent_quests row (quest_id),
-- so levels, badges, streak calendar and XP charts count it with no second
-- path through any of them.
create table if not exists volunteer_tasks (
    id                  uuid primary key,
    tenant_id           uuid         not null,
    academic_year_id    uuid         not null,
    student_id          uuid         not null references students (id),
    title               varchar(80)  not null,
    note                varchar(500),
    emoji               varchar(16),
    photo_display_key   varchar(300),
    photo_thumb_key     varchar(300),
    status              varchar(20)  not null,
    xp_awarded          integer,
    parent_comment      varchar(200),
    reviewed_by_user_id uuid,
    quest_id            uuid,
    created_at          timestamp(6)    not null,
    reviewed_at         timestamp(6)
);
create index if not exists ix_volunteer_tasks_student on volunteer_tasks (student_id);
