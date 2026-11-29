-- The family store, streaks, badges, avatars and goals.
--
-- Store items are parent_rewards rows, so the reward flow already written for
-- parents keeps working. A child's wish is a row in status WISH with no price;
-- the parent sets xp_cost and it becomes AVAILABLE. A repeatable item stays in
-- the store after it is bought, with each purchase recorded as its own row.
alter table parent_rewards add column if not exists emoji varchar(16);
alter table parent_rewards add column if not exists repeatable boolean not null default false;
alter table parent_rewards add column if not exists requested_by_child boolean not null default false;
alter table parent_rewards add column if not exists created_at timestamp(6);

-- When a quest was approved: what the XP-per-day chart and the calendar read.
alter table parent_quests add column if not exists created_at timestamp(6);
alter table parent_quests add column if not exists approved_at timestamp(6);

-- The child's chosen avatar and the store item they are saving for.
alter table students add column if not exists avatar_key varchar(40);
alter table students add column if not exists goal_reward_id uuid;

-- One row per day a child opened the app: the streak.
create table if not exists student_activity_days (
    id               uuid primary key,
    tenant_id        uuid    not null,
    academic_year_id uuid    not null,
    student_id       uuid    not null references students (id),
    activity_day     date    not null,
    constraint uq_student_activity_day unique (student_id, activity_day)
);

-- The colour theme a person picked, so it follows them to any phone (and a
-- shared phone shows each person their own colours). Null: the app default.
alter table users add column if not exists theme_id varchar(30);
