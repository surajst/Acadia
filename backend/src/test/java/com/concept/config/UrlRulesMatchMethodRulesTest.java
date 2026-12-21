package com.concept.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * A URL rule in SecurityConfig is checked before any {@code @PreAuthorize}, so a
 * broad rule such as {@code /web/admin/** -> ADMIN} silently overrides a method
 * annotated for the principal. The annotation then documents a permission
 * nobody has, and the principal gets a 403 with no explanation. That mismatch
 * was the cause of four separate reported bugs before this test existed.
 *
 * <p>For every web handler whose {@code @PreAuthorize} names a role, this sends
 * a request as that role and asserts the URL layer let it through. The handler
 * may still answer 400, 404, a redirect or a 500 for the made-up ids -- only a
 * 403 means the two layers disagree, because the annotation itself allows the
 * role.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class UrlRulesMatchMethodRulesTest {

    private static final Pattern ROLE = Pattern.compile("'([A-Z_]+)'");
    private static final Pattern PATH_VAR = Pattern.compile("\\{[^}]+}");

    @Autowired private MockMvc mockMvc;
    @Autowired @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Test
    void everyRoleAMethodAllowsIsLetThroughByTheUrlRules() throws Exception {
        List<String> disagreements = new ArrayList<>();
        int checked = 0;

        for (Map.Entry<RequestMappingInfo, HandlerMethod> e : handlerMapping.getHandlerMethods().entrySet()) {
            PreAuthorize rule = e.getValue().getMethodAnnotation(PreAuthorize.class);
            if (rule == null || !rule.value().contains("Role")) {
                continue;
            }
            Set<String> roles = new LinkedHashSet<>();
            Matcher m = ROLE.matcher(rule.value());
            while (m.find()) {
                roles.add(m.group(1));
            }
            Set<RequestMethod> methods = e.getKey().getMethodsCondition().getMethods();
            for (String pattern : e.getKey().getPatternValues()) {
                if (!pattern.startsWith("/web/")) {
                    continue;
                }
                String path = PATH_VAR.matcher(pattern).replaceAll(UUID.randomUUID().toString());
                for (RequestMethod method : methods.isEmpty() ? Set.of(RequestMethod.GET) : methods) {
                    for (String role : roles) {
                        MockHttpServletRequestBuilder req = request(method.asHttpMethod(), path)
                                .with(user("probe-" + role.toLowerCase() + "@example.com").roles(role))
                                .with(csrf());
                        int status;
                        try {
                            status = mockMvc.perform(req).andReturn().getResponse().getStatus();
                        } catch (jakarta.servlet.ServletException handlerFailed) {
                            // The handler ran and choked on the made-up ids, so
                            // the URL layer let the request through.
                            status = 500;
                        }
                        checked++;
                        if (status == 403) {
                            disagreements.add(method + " " + pattern + " is annotated for " + role
                                    + " but the URL rules refuse " + role);
                        }
                    }
                }
            }
        }

        assertTrue(checked > 0, "found no annotated web handlers to check");
        assertTrue(disagreements.isEmpty(), String.join("\n", disagreements));
    }
}
