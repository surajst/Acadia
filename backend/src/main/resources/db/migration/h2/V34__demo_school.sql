-- Marks the one tenant that is ACADIA's demo school: fictional data that the
-- team shows to prospective schools. A demo tenant may be wiped and rebuilt
-- from the app (DemoSchoolService); no other tenant ever can.
ALTER TABLE tenants ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
