package com.concept.academics.data;


/** One row of the school's marks: a grade, a term, the average percentage, and how many students it covers. */
public interface GradeTermAverage {
    String getGradeName();
    AssessmentTerm getTerm();
    Double getAverage();
    Long getStudents();
}
