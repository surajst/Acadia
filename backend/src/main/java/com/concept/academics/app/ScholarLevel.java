package com.concept.academics.app;

/**
 * A student's Scholar Level, worked out from XP <em>earned</em>.
 *
 * <p>Every 500 XP is a level. The input must be a total that only grows --
 * {@code StudentMetric.schoolXpEarned} for a school student, approved quest
 * bounties for a family child -- never a spendable balance, or buying
 * something in a store would take a level away.
 */
public record ScholarLevel(int level, int progressPercent, int xpToNext, int earnedXp) {

    public static final int XP_PER_LEVEL = 500;

    public static ScholarLevel of(int earnedXp) {
        int xp = Math.max(0, earnedXp);
        int into = xp % XP_PER_LEVEL;
        return new ScholarLevel(xp / XP_PER_LEVEL + 1, into * 100 / XP_PER_LEVEL, XP_PER_LEVEL - into, xp);
    }
}
