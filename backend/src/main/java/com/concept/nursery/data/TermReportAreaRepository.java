package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface TermReportAreaRepository extends JpaRepository<TermReportArea, UUID> {

    List<TermReportArea> findByReportId(UUID reportId);

    @Modifying
    @Query("delete from TermReportArea a where a.reportId = :reportId")
    void deleteByReportId(@Param("reportId") UUID reportId);
}
