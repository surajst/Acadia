-- Admission enquiries: a parent asking about a place, from a phone call the
-- school's calling agent answered, a walk-in, or a call the office took.
--
-- external_call_id is the calling service's id for the call. It is unique per
-- school so a webhook delivered twice files one enquiry, not two.
CREATE TABLE IF NOT EXISTS admission_enquiries (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    academic_year_id uuid NOT NULL,
    source varchar(20) NOT NULL,
    status varchar(20) NOT NULL,
    parent_name varchar(200),
    phone varchar(40),
    child_name varchar(200),
    class_wanted varchar(100),
    current_school varchar(200),
    summary varchar(2000),
    recording_url varchar(1000),
    external_call_id varchar(100),
    verified boolean NOT NULL DEFAULT false,
    student_id uuid,
    next_follow_up date,
    created_at timestamp(6) NOT NULL,
    updated_at timestamp(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_admission_enquiries_call UNIQUE (tenant_id, external_call_id)
);

CREATE INDEX IF NOT EXISTS ix_admission_enquiries_tenant_status
    ON admission_enquiries (tenant_id, status, created_at);

-- What the admissions team did and said, oldest first. Kept as rows rather
-- than one text field so a note cannot be silently overwritten.
CREATE TABLE IF NOT EXISTS admission_enquiry_notes (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    academic_year_id uuid NOT NULL,
    enquiry_id uuid NOT NULL,
    body varchar(1000) NOT NULL,
    author varchar(255),
    created_at timestamp(6) NOT NULL,
    PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS ix_admission_enquiry_notes_enquiry
    ON admission_enquiry_notes (tenant_id, enquiry_id, created_at);

-- One row per school: what the calling agent may tell parents, and the two
-- keys that connect the school to it.
--   public_key    -- in the address the agent reads answers from; not secret.
--   webhook_token -- in the address calls are reported to; secret.
CREATE TABLE IF NOT EXISTS admission_settings (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    academic_year_id uuid NOT NULL,
    public_key varchar(64) NOT NULL,
    webhook_token varchar(64) NOT NULL,
    agent_id varchar(100),
    admissions_open boolean NOT NULL DEFAULT true,
    eligibility varchar(2000),
    important_dates varchar(2000),
    fee_notes varchar(2000),
    contact_details varchar(1000),
    extra_info varchar(4000),
    updated_at timestamp(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_admission_settings_tenant UNIQUE (tenant_id),
    CONSTRAINT uk_admission_settings_public_key UNIQUE (public_key),
    CONSTRAINT uk_admission_settings_webhook_token UNIQUE (webhook_token)
);
