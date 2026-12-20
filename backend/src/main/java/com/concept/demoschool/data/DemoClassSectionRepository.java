package com.concept.demoschool.data;

import com.concept.common.TenantScopedRepository;
import com.concept.shared.data.ClassSection;
import org.springframework.stereotype.Repository;

import java.util.UUID;

/** The demo school's classes, created directly: the setup wizard is a screen, not a use case. */
@Repository
public interface DemoClassSectionRepository extends TenantScopedRepository<ClassSection, UUID> {
}
