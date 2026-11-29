-- Family accounts: a parent signs up without a school, adds their children,
-- and the children use the app on the parent's phone or their own.
--
-- A family is a tenant like a school, so every existing table, query and
-- tenant check works unchanged; account_kind is what tells the two apart.
-- Every existing tenant is a school, hence the default.
alter table tenants add column if not exists account_kind varchar(20) not null default 'SCHOOL';

-- The parent's 4-digit PIN, asked for when a child hands the phone back.
-- Separate from the password: a child sees the PIN typed far more often than
-- the password, and it unlocks only the switch, never a sign-in.
alter table users add column if not exists profile_pin_hash varchar(100);
alter table users add column if not exists pin_failed_attempts integer not null default 0;
alter table users add column if not exists pin_locked_until timestamp(6);

-- Per-account sign-in lockout. A child signs in with a short PIN, and the
-- per-IP limit alone does not stop someone working through 10,000 codes from
-- many addresses. Applied to family accounts only (see FamilySignInGuard).
alter table users add column if not exists failed_sign_ins integer not null default 0;
alter table users add column if not exists locked_until timestamp(6);
