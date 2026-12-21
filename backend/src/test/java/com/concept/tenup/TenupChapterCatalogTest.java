package com.concept.tenup;

import com.concept.tenup.app.TenupChapterCatalog;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Which ACADIA syllabus topic is which TenUp chapter (docs/integrations/acadia-tenup.md, section 3). */
class TenupChapterCatalogTest {

    private final TenupChapterCatalog catalog = new TenupChapterCatalog();

    @Test
    void loadsTenUpsMathsChaptersForClassesSixToTen() {
        assertEquals(67, catalog.chapters().size());
        assertTrue(catalog.byCode("MATHS_7-03").isPresent());
        assertTrue(catalog.byCode("MATHS_STD-01").isPresent());
    }

    @Test
    void matchesMathsTopicsByClassAndNameIgnoringCaseAndPunctuation() {
        String name = catalog.byCode("MATHS_7-03").orElseThrow().name(); // "A Peek Beyond the Point"
        assertEquals("MATHS_7-03", catalog.match("MATH", 7, name.toUpperCase(), null).orElseThrow().code());
        assertEquals("MATHS_7-03", catalog.match("Mathematics", 7, "Chapter 3: " + name + "!", null).orElseThrow().code());
        assertEquals("MATHS_7-03", catalog.match("MATHS", 7, "Ch 3 - " + name, null).orElseThrow().code());
    }

    @Test
    void doesNotMatchAnotherClassAnotherSubjectOrAnUnknownName() {
        String name = catalog.byCode("MATHS_7-03").orElseThrow().name();
        assertFalse(catalog.match("MATH", 8, name, null).isPresent());
        assertFalse(catalog.match("SCIENCE", 7, name, null).isPresent());
        assertFalse(catalog.match("MATH", 7, "Something else entirely", null).isPresent());
        assertFalse(catalog.match("MATH", null, name, null).isPresent());
    }

    @Test
    void theSchoolsOwnChoiceWinsWhenTenUpHasItForThatClass() {
        assertEquals("MATHS_7-05", catalog.match("MATH", 7, "Lines", "MATHS_7-05").orElseThrow().code());
        assertFalse(catalog.match("MATH", 8, "Lines", "MATHS_7-05").isPresent()); // wrong class
        assertFalse(catalog.match("MATH", 7, "Lines", "MATHS_7-99").isPresent()); // no such chapter
    }

    @Test
    void knowsTheChapterCodesTenUpAccepts() {
        assertTrue(TenupChapterCatalog.validCode("MATHS_6-01"));
        assertTrue(TenupChapterCatalog.validCode("MATHS_STD-14"));
        assertFalse(TenupChapterCatalog.validCode("SCIENCE-01"));
        assertFalse(TenupChapterCatalog.validCode("MATHS_7-3"));
    }
}
