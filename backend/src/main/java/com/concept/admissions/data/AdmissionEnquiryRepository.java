package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AdmissionEnquiryRepository extends TenantScopedRepository<AdmissionEnquiry, UUID> {

    List<AdmissionEnquiry> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    Optional<AdmissionEnquiry> findByTenantIdAndExternalCallId(UUID tenantId, String externalCallId);
}
