package com.concept.access.web;

import com.concept.access.app.AccessPolicyService;
import com.concept.user.CurrentUserService;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Puts {@link FeatureGuard} in front of every request, straight after Spring
 * Security (whose filter chain runs at order -100), so the signed-in user is
 * known by the time it looks.
 */
@Configuration
public class AccessWebConfig {

    @Bean
    public FilterRegistrationBean<FeatureGuard> featureGuard(AccessPolicyService policies,
                                                             CurrentUserService currentUsers) {
        FilterRegistrationBean<FeatureGuard> registration =
                new FilterRegistrationBean<>(new FeatureGuard(policies, currentUsers));
        registration.addUrlPatterns("/*");
        registration.setOrder(0);
        registration.setName("featureGuard");
        return registration;
    }
}
