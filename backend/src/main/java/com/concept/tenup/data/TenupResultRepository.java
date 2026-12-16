package com.concept.tenup.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TenupResultRepository extends JpaRepository<TenupResult, UUID> {
    boolean existsByEventId(String eventId);

    /** Newest first. */
    List<TenupResult> findByStudentIdOrderByCompletedAtDesc(UUID studentId);
}
