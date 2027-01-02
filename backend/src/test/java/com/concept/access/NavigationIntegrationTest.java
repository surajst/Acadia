package com.concept.access;

import com.concept.access.domain.Feature;
import com.concept.tenant.SchoolType;
import com.concept.tenant.TenantOnboardingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class NavigationIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboardingService;
    @Autowired @Qualifier("requestMappingHandlerMapping") private RequestMappingHandlerMapping mappings;

    private String adminEmail;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        adminEmail = "nav-admin-" + suffix + "@example.com";
        onboardingService.createSchool("Nav School " + suffix, "nav" + suffix, adminEmail,
                "AdminPass123!", "Nav Admin", SchoolType.SECONDARY);
    }

    @Test
    void theSidebarIsDrawnFromTheMenuWithFeesAsASubMenu() throws Exception {
        String html = mockMvc.perform(get("/web/admin/fees/collections").with(user(adminEmail).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(html).contains("data-nav=\"FEES\"", "data-nav=\"FEE_LEDGER\"", "data-nav=\"FEE_SETTINGS\"");
        assertThat(html).contains("aria-current=\"page\" data-nav=\"FEE_COLLECTIONS\"");
        assertThat(html).contains("href=\"/web/home\"");
    }

    @Test
    void homeIsTheRolesUsualPageUntilSomeoneChooses() throws Exception {
        mockMvc.perform(get("/web/home").with(user(adminEmail).roles("ADMIN")))
                .andExpect(redirectedUrl("/web/admin/dashboard"));
    }

    @Test
    void aChosenHomeScreenIsWhereHomeGoes() throws Exception {
        mockMvc.perform(get("/web/settings/preferences").with(user(adminEmail).roles("ADMIN")))
                .andExpect(status().isOk());

        mockMvc.perform(post("/web/settings/preferences/home").param("home", "FEE_COLLECTIONS")
                        .with(user(adminEmail).roles("ADMIN")).with(csrf()))
                .andExpect(redirectedUrl("/web/settings/preferences"));

        mockMvc.perform(get("/web/home").with(user(adminEmail).roles("ADMIN")))
                .andExpect(redirectedUrl("/web/admin/fees/collections"));
    }

    @Test
    void aPageThatCannotBeHomeIsRefusedAndNothingChanges() throws Exception {
        mockMvc.perform(post("/web/settings/preferences/home").param("home", "FEES")
                        .with(user(adminEmail).roles("ADMIN")).with(csrf()))
                .andExpect(redirectedUrl("/web/settings/preferences"));
        mockMvc.perform(get("/web/home").with(user(adminEmail).roles("ADMIN")))
                .andExpect(redirectedUrl("/web/admin/dashboard"));
    }

    @Test
    void preferencesAreForStaffOnly() throws Exception {
        mockMvc.perform(get("/web/settings/preferences").with(user("someone@example.com").roles("PARENT")))
                .andExpect(status().isForbidden());
    }

    @Test
    void everyMenuItemOpensARealPage() {
        // A typo in Feature's path would draw a link to a 404. Every path the menu
        // can show must be a GET handler somewhere.
        Set<String> getPaths = mappings.getHandlerMethods().keySet().stream()
                .filter(info -> info.getMethodsCondition().getMethods().isEmpty()
                        || info.getMethodsCondition().getMethods().contains(RequestMethod.GET))
                .flatMap(info -> info.getPatternValues().stream())
                .collect(Collectors.toSet());

        List<String> missing = new ArrayList<>();
        for (Feature feature : Feature.values()) {
            feature.path().filter(p -> !getPaths.contains(p)).ifPresent(p -> missing.add(feature + " " + p));
        }
        assertThat(missing).as("menu items with no page behind them").isEmpty();
    }
}
