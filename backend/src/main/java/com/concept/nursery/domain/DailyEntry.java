package com.concept.nursery.domain;

import java.time.Duration;
import java.time.LocalTime;
import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * One child's day, as their teacher records it.
 *
 * <p>Every part is optional: a teacher fills in what happened as the day goes
 * on, and a part left blank is simply not shown to the parent. What is
 * checked is that what <em>is</em> filled in makes sense -- a nap that ends
 * before it starts, or forty toilet visits, is a slip of the finger, and a
 * parent reading it would worry.
 */
public final class DailyEntry {

    public static final int MAX_NOTE = 500;
    public static final int MAX_TOILET_VISITS = 15;

    private final Mood mood;
    private final Map<Meal, Eaten> meals;
    private final boolean noNap;
    private final LocalTime napFrom;
    private final LocalTime napTo;
    private final Integer toiletVisits;
    private final Set<SendRequest> requests;
    private final String note;

    public DailyEntry(Mood mood, Map<Meal, Eaten> meals, boolean noNap, LocalTime napFrom, LocalTime napTo,
                      Integer toiletVisits, Set<SendRequest> requests, String note) {
        this.mood = mood;
        Map<Meal, Eaten> m = new EnumMap<>(Meal.class);
        if (meals != null) {
            meals.forEach((meal, eaten) -> {
                if (meal != null && eaten != null) {
                    m.put(meal, eaten);
                }
            });
        }
        this.meals = Collections.unmodifiableMap(m);
        if (noNap && (napFrom != null || napTo != null)) {
            throw new IllegalArgumentException("A nap can't have times and also be marked as no nap.");
        }
        if ((napFrom == null) != (napTo == null)) {
            throw new IllegalArgumentException("Give the nap both a start and an end time.");
        }
        if (napFrom != null && !napTo.isAfter(napFrom)) {
            throw new IllegalArgumentException("The nap has to end after it starts.");
        }
        if (napFrom != null && Duration.between(napFrom, napTo).toHours() >= 5) {
            throw new IllegalArgumentException("A nap of five hours or more looks like a typing slip.");
        }
        this.noNap = noNap;
        this.napFrom = napFrom;
        this.napTo = napTo;
        if (toiletVisits != null && (toiletVisits < 0 || toiletVisits > MAX_TOILET_VISITS)) {
            throw new IllegalArgumentException("Toilet visits should be between 0 and " + MAX_TOILET_VISITS + ".");
        }
        this.toiletVisits = toiletVisits;
        this.requests = requests == null || requests.isEmpty()
                ? Collections.unmodifiableSet(EnumSet.noneOf(SendRequest.class))
                : Collections.unmodifiableSet(EnumSet.copyOf(requests));
        String cleaned = note == null ? null : note.trim();
        if (cleaned != null && cleaned.length() > MAX_NOTE) {
            throw new IllegalArgumentException("Keep the note under " + MAX_NOTE + " characters.");
        }
        this.note = cleaned == null || cleaned.isEmpty() ? null : cleaned;
    }

    public static DailyEntry empty() {
        return new DailyEntry(null, Map.of(), false, null, null, null, Set.of(), null);
    }

    /** Nothing recorded: a report like this is not sent to anyone. */
    public boolean isEmpty() {
        return mood == null && meals.isEmpty() && !noNap && napFrom == null && toiletVisits == null
                && requests.isEmpty() && note == null;
    }

    public Mood mood() { return mood; }
    public Map<Meal, Eaten> meals() { return meals; }
    public boolean noNap() { return noNap; }
    public LocalTime napFrom() { return napFrom; }
    public LocalTime napTo() { return napTo; }
    public Integer toiletVisits() { return toiletVisits; }
    public Set<SendRequest> requests() { return requests; }
    public String note() { return note; }

    /** "1 h 15 min", for the parent's view; null when no nap was recorded. */
    public String napLength() {
        if (napFrom == null) {
            return null;
        }
        long minutes = Duration.between(napFrom, napTo).toMinutes();
        long h = minutes / 60;
        long m = minutes % 60;
        if (h == 0) {
            return m + " min";
        }
        return m == 0 ? h + " h" : h + " h " + m + " min";
    }
}
