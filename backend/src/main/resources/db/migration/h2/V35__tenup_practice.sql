-- TenUp practice inside ACADIA (docs/integrations/acadia-tenup.md).
-- Which TenUp chapter a syllabus topic is, when the school sets it; empty means matched by name.
alter table curriculums add column if not exists tenup_chapter varchar(16);

-- Chapter-check results TenUp sends back. event_id makes a resent result harmless.
create table if not exists tenup_results (
    id uuid primary key,
    tenant_id uuid not null,
    academic_year_id uuid not null,
    student_id uuid not null,
    chapter_code varchar(16) not null,
    score integer not null,
    max_score integer not null,
    event_id varchar(64) not null unique,
    completed_at timestamp not null,
    received_at timestamp not null
);
create index if not exists idx_tenup_results_student on tenup_results (student_id, chapter_code);
