package com.concept.demoschool.data;

import com.concept.admissions.data.AdmissionEnquiry;
import com.concept.common.TenantScopedRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

/**
 * Saves the demo's calling-agent enquiries. Real ones arrive through the
 * checked webhook, which a made-up call could never pass; the demo writes
 * them as the webhook would have left them.
 */
@Repository
public interface DemoEnquiryRepository extends TenantScopedRepository<AdmissionEnquiry, UUID> {
}
