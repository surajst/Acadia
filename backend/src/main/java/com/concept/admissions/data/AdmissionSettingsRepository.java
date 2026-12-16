package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * A school's admissions line. The two key lookups are how the public routes
 * find their school: the key itself is the tenant boundary there, since nobody
 * is signed in. They return at most one school by construction (unique keys).
 */
@Repository
public interface AdmissionSettingsRepository extends TenantScopedRepository<AdmissionSettings, UUID> {

    Optional<AdmissionSettings> findByTenantId(UUID tenantId);

    Optional<AdmissionSettings> findByPublicKey(String publicKey);

    Optional<AdmissionSettings> findByWebhookToken(String webhookToken);
}
