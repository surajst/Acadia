-- School points did two jobs: the balance a student spends in the reward
-- store, and the total their Scholar Level is worked out from. Spending
-- therefore lowered the level. This column is the second job alone: points
-- ever earned from school, never reduced by spending.
--
-- What was spent before today isn't recorded per source, so the starting
-- value is today's balance: nobody's level changes now, and from now on
-- spending no longer lowers it.
ALTER TABLE student_metrics ADD COLUMN school_xp_earned integer NOT NULL DEFAULT 0;
UPDATE student_metrics SET school_xp_earned = COALESCE(school_xp, 0);
