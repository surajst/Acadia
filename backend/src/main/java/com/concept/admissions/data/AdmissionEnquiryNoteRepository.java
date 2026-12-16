package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AdmissionEnquiryNoteRepository extends TenantScopedRepository<AdmissionEnquiryNote, UUID> {

    List<AdmissionEnquiryNote> findByTenantIdAndEnquiryIdOrderByCreatedAtAsc(UUID tenantId, UUID enquiryId);
}
