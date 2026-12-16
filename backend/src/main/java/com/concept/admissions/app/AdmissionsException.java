package com.concept.admissions.app;

/** A request the admissions use cases refuse, with the reason worded for the person who made it. */
public class AdmissionsException extends RuntimeException {

    public enum Kind { NOT_FOUND, INVALID, REJECTED, UNAVAILABLE }

    private final Kind kind;

    public AdmissionsException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() { return kind; }

    static AdmissionsException notFound(String what) {
        return new AdmissionsException(Kind.NOT_FOUND, what + " not found");
    }

    static AdmissionsException invalid(String message) {
        return new AdmissionsException(Kind.INVALID, message);
    }
}
