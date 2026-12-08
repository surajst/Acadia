-- A teacher's comment on work they approve, shown to the student and their
-- parents on the subject page. Sending work back already has rejection_reason.
alter table academic_submissions add column if not exists teacher_feedback varchar(1000);
