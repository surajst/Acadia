package com.concept.nursery.domain;

/** Who collected a child, as far as the authorised list is concerned. */
public enum CollectorKind {
    /** A parent or guardian linked to the child. */
    PARENT,
    /** Someone on the child's authorised pick-up list. */
    CONTACT,
    /** Someone on neither: only the office can release a child to them. */
    OTHER
}
