package com.concept.access.web;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Puts {@link FeatureGuard} in front of every staff page and API. */
@Configuration
public class AccessWebConfig implements WebMvcConfigurer {

    private final FeatureGuard featureGuard;

    public AccessWebConfig(FeatureGuard featureGuard) {
        this.featureGuard = featureGuard;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(featureGuard).addPathPatterns("/web/**", "/api/**");
    }
}
