package com.concept.nursery.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * The rules of handing a nursery child over.
 *
 * <p>A child goes home only with a parent or someone on their authorised
 * list. Anyone else needs the office: a teacher at the gate can't weigh up
 * "his uncle is collecting today, the mother phoned", and shouldn't have to.
 * The office records who it was, how they're related and why -- and the
 * parents are told at once, in words that make plain the person was not on
 * the list.
 *
 * <p>A wrong tap can be undone for a short while, so a teacher who marked the
 * wrong child can put it right before it matters; after that the record stands.
 */
public final class PickupRules {

    public static final Duration UNDO_WINDOW = Duration.ofMinutes(10);
    public static final int MAX_NAME = 120;
    public static final int MAX_RELATION = 60;
    public static final int MAX_REASON = 300;

    private PickupRules() {
    }

    /**
     * Checks a release to someone not on the list.
     *
     * @param office whether the person releasing the child is the school office
     */
    public static void checkOffList(boolean office, String name, String relation, String reason) {
        if (!office) {
            throw new IllegalArgumentException(
                    "Only the office can release a child to someone who isn't on their list.");
        }
        if (blank(name) || blank(relation) || blank(reason)) {
            throw new IllegalArgumentException(
                    "Give the person's name, how they're related, and why they're collecting today.");
        }
        if (name.trim().length() > MAX_NAME || relation.trim().length() > MAX_RELATION
                || reason.trim().length() > MAX_REASON) {
            throw new IllegalArgumentException("Keep the name, relation and reason short.");
        }
    }

    public static boolean canUndo(Instant doneAt, Instant now) {
        return doneAt != null && !now.isBefore(doneAt) && Duration.between(doneAt, now).compareTo(UNDO_WINDOW) <= 0;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
