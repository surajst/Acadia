package com.concept.tenant;

/**
 * Whether a tenant is a school or a family.
 *
 * <p>A family signs up from the app, with no school involved: one or more
 * parents and their children, the parents setting quests and rewards. It is a
 * tenant so that everything already scoped by tenant -- quests, rewards, XP,
 * the ownership checks on each -- works for it unchanged. The two kinds run side
 * by side; a family account is never linked to a school in this version.
 */
public enum TenantKind {
    SCHOOL, FAMILY
}
