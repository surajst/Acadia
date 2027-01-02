package com.concept.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.concept.config.jwt.JwtAuthenticationFilter;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.Arrays;

@Configuration
@EnableWebSecurity
@org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity
public class SecurityConfig {

    // ─── Chain 1: Mobile auth only — fully stateless, no session ────────────
    @Bean
    @Order(1)
    public SecurityFilterChain mobileAuthFilterChain(HttpSecurity http) throws Exception {
        http
                .securityMatcher("/api/mobile/auth/**")
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }

    // ─── Chain 2: All other /api/** — supports BOTH JWT and session auth ────
    // JWT filter runs first; if Bearer token present it authenticates via JWT.
    // If no Bearer token, Spring falls back to session-based authentication.
    // This allows the mobile app (JWT) and browser UI (session) to share routes.
    @Bean
    @Order(2)
    public SecurityFilterChain apiFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtAuthenticationFilter,
                                              ApiAuthenticationEntryPoint apiAuthenticationEntryPoint,
                                              ApiAccessDeniedHandler apiAccessDeniedHandler) throws Exception {
        http
                .securityMatcher("/api/**")
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .securityContext(context -> context.securityContextRepository(
                        new org.springframework.security.web.context.DelegatingSecurityContextRepository(
                                new org.springframework.security.web.context.RequestAttributeSecurityContextRepository(),
                                new org.springframework.security.web.context.HttpSessionSecurityContextRepository()
                        )
                ))
                // NO .sessionManagement(STATELESS) — allows both JWT and session
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/onboard/**").permitAll() // public self-serve school signup
                        // TenUp's results: no sign-in, the HMAC signature header is checked in TenupPracticeService
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/integrations/tenup/results").permitAll()
                        .requestMatchers("/api/family/signup").permitAll() // public family sign-up (rate-limited)
                        // The admissions calling agent: the page it answers from, and where it reports
                        // finished calls. The key in the path names the school; calls are re-checked
                        // with the calling service before anything is filed (AdmissionCaptureService).
                        .requestMatchers("/api/public/admissions/**").permitAll()
                        .requestMatchers("/api/family/parent-session").hasRole("STUDENT") // a child hands the phone back, with the parent's PIN
                        .requestMatchers("/api/family/kid/**").hasRole("STUDENT") // a family child's home, store and profile
                        .requestMatchers("/api/family/**").hasRole("PARENT")
                        .requestMatchers("/api/principal/**").hasAnyRole("ADMIN", "PRINCIPAL") // read-only oversight
                        .requestMatchers("/api/teacher/timetable/seed").hasRole("ADMIN") // DEV ONLY seed - ADMIN only
                        // Three endpoints under /api/teacher that an admin is
                        // meant to reach, listed before the broad rule below
                        // because the chain decides first and the method
                        // annotation never gets a say.
                        //
                        // This is the real cause of the round-1 finding that an
                        // ADMIN opening /web/teacher/tasks got 403 on
                        // my-tasks: /web/teacher/** admits ADMIN, the method
                        // annotations here say ADMIN, and the URL rule refused
                        // them anyway. That round fixed how the failure was
                        // displayed and left the failure in place.
                        .requestMatchers("/api/teacher/tasks/my-tasks",
                                         "/api/teacher/tasks/create",
                                         // Managing a task after it is set. Listed
                                         // here for the same reason as the two
                                         // above: the broad rule below would
                                         // refuse an ADMIN whatever the
                                         // annotation says.
                                         "/api/teacher/tasks/*/update",
                                         "/api/teacher/tasks/*/close",
                                         "/api/teacher/tasks/*/reopen",
                                         "/api/teacher/tasks/*/delete",
                                         "/api/teacher/tasks/*/submissions")
                                .hasAnyRole("TEACHER", "ADMIN")
                        .requestMatchers("/api/teacher/grade-options", "/api/teacher/section-options")
                                .hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        // Learning videos, listed here for the same reason as the
                        // task endpoints above: the broad /api/teacher/** rule
                        // below is hasRole("TEACHER"), it is evaluated before any
                        // method annotation, and it would refuse an admin whatever
                        // @PreAuthorize on the controller says. An admin is meant
                        // to be able to remove any video in the school, and
                        // LearningVideoService already treats ADMIN and PRINCIPAL
                        // as unrestricted -- so without this the service's own rule
                        // could never be reached.
                        .requestMatchers("/api/teacher/videos", "/api/teacher/videos/*")
                                .hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        .requestMatchers("/api/teacher/**").hasRole("TEACHER")
                        .requestMatchers("/api/mobile/driver/**").hasRole("DRIVER")
                        // The mobile surface, guarded by URL rather than by
                        // remembering an annotation on each method. Only
                        // /api/mobile/driver had a rule here, so the student
                        // and parent trees relied on @PreAuthorize -- and it
                        // was applied unevenly: /api/mobile/student/dashboard,
                        // /attendance and /syllabus had none at all, so a
                        // parent's token fetched a student's dashboard and got
                        // data rather than a 403. A rule here cannot be
                        // forgotten by the next endpoint added to the tree.
                        .requestMatchers("/api/mobile/student/**").hasRole("STUDENT")
                        .requestMatchers("/api/mobile/parent/**").hasRole("PARENT")
                        .requestMatchers("/api/mobile/teacher/**").hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        // Own profile and photo: every signed-in role has one.
                        .requestMatchers("/api/mobile/user/**").authenticated()
                        .requestMatchers("/api/student/**").hasRole("STUDENT")
                        .requestMatchers("/api/parent/**").hasRole("PARENT")
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/curriculum/**").hasAnyRole("TEACHER", "ADMIN", "STUDENT")
                        .requestMatchers("/api/messages/**").hasAnyRole("TEACHER", "PARENT", "ADMIN")
                        .requestMatchers("/api/notifications/**").authenticated()
                        .anyRequest().authenticated()
                )
                // 401 for "nobody is signed in", 403 for "signed in but not
                // allowed". Without an entry point this chain fell back to
                // Http403ForbiddenEntryPoint, so an expired token and a parent
                // reaching a teacher's endpoint were the same status -- and the
                // app, unable to tell them apart, rendered "No fees raised yet"
                // over 450 rupees outstanding rather than asking anyone to sign
                // in again.
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(apiAuthenticationEntryPoint)
                        .accessDeniedHandler(apiAccessDeniedHandler))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    // ─── Chain 3: Web UI — session-based, form login, catch-all ─────────────
    @Bean
    @Order(3)
    public SecurityFilterChain webSecurityFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtAuthenticationFilter,
                                                        com.concept.user.UserRepository userRepository,
                                                        com.concept.tenant.TenantRepository tenantRepository) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                // Spring Security defaults X-Frame-Options to DENY, which silently
                // broke the setup wizard: step 2 embeds /web/admin/subjects in an
                // iframe, and the browser refused to render it for every school
                // that signed up. SAMEORIGIN still blocks framing by third-party
                // sites, so clickjacking protection is kept.
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/web/onboard/signup").permitAll() // public "create your school" form
                        .requestMatchers("/web/onboard/setup", "/web/onboard/complete").hasRole("ADMIN") // setup wizard is data-entry — ADMIN only, principals are read-only
                        // "My start page": it redirects to the page the person chose, or
                        // their role's usual page, so anyone signed in may ask.
                        .requestMatchers("/web/home").authenticated()
                        .requestMatchers("/web/settings/**").hasAnyRole("ADMIN", "PRINCIPAL", "TEACHER")
                        .requestMatchers("/web/admin/dashboard").hasAnyRole("ADMIN", "TEACHER", "PRINCIPAL")
                        .requestMatchers("/web/admin/audit-log", "/web/admin/audit-log/**").hasAnyRole("ADMIN", "PRINCIPAL")
                        // A URL rule is evaluated before any @PreAuthorize, so the
                        // broad ADMIN rule below silently overrides a more
                        // permissive annotation. These two actions are open to the
                        // principal by design -- withdrawing a bill raised in
                        // error, and correcting instalment dates -- and without a
                        // rule of their own the annotation says so while the
                        // principal gets a 403 nobody can explain. This is the
                        // third time that mismatch has been the real cause of a
                        // reported bug.
                        .requestMatchers("/web/admin/fees/invoice/*/cancel",
                                         "/web/admin/fees/due-dates/recalculate")
                                .hasAnyRole("ADMIN", "PRINCIPAL")
                        // The principal's dashboard offers "Fee ledger", and the
                        // principal oversees fees: they approve waivers and
                        // reversals. Reading the ledger and its two reports is
                        // theirs too -- GET only; recording money, raising bills
                        // and editing fee plans stay with the office (ADMIN).
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                         "/web/admin/fees",
                                         "/web/admin/fees/defaulters",
                                         "/web/admin/fees/collections")
                                .hasAnyRole("ADMIN", "PRINCIPAL")
                        // Same mismatch, three more places: each of these is
                        // annotated for the principal, and the broad rules below
                        // refused them first. Resetting a staff member's
                        // password and changing who may collect a child are
                        // principal decisions; so is recognising a child.
                        // UrlRulesMatchMethodRulesTest now fails the build when a
                        // method open to the principal sits behind a URL rule
                        // that is not.
                        .requestMatchers("/web/admin/staff/*/reset-password",
                                         "/web/admin/student/*/pickup/add",
                                         "/web/admin/student/*/pickup/*/remove")
                                .hasAnyRole("ADMIN", "PRINCIPAL")
                        .requestMatchers("/web/admin/**").hasRole("ADMIN")
                        .requestMatchers("/web/management/upload/**").hasRole("ADMIN")
                        .requestMatchers("/web/teacher/dashboard").hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        // The roster on the principal's dashboard links every
                        // child to this profile; the page already draws the
                        // principal's view (pickup list, no edit form).
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/web/teacher/student/*")
                                .hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        .requestMatchers("/web/teacher/student/*/award").hasAnyRole("TEACHER", "ADMIN", "PRINCIPAL")
                        .requestMatchers("/web/teacher/**").hasAnyRole("TEACHER", "ADMIN")
                        .requestMatchers("/web/student/**").hasAnyRole("STUDENT", "PARENT", "ADMIN")
                        .requestMatchers("/web/parent/**").hasAnyRole("PARENT", "ADMIN")
                        .requestMatchers("/feed").authenticated() // announcement feed leaked cross-tenant data while public
                        // Photos: every signed-in role has a view of it; what each
                        // may see and do is decided by GalleryService behind the API.
                        .requestMatchers("/web/gallery").authenticated()
                        .requestMatchers("/login", "/logout").permitAll()
                        // Liveness/readiness probe: Render calls this unauthenticated, so it
                        // must be public. It returns only {"status":"UP"|"DOWN"} to anonymous
                        // callers — component detail is gated by
                        // management.endpoint.health.show-details=when-authorized.
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        // Which commit is deployed, readable without logging in.
                        //
                        // Deliberately public, and narrow: info.app.* is a name, a
                        // description, a version and the Render git commit/branch —
                        // nothing about the database, the environment or a secret.
                        // management.info.env.enabled exposes only properties under
                        // the info. prefix, not the environment at large, so this does
                        // not turn into an env dump.
                        //
                        // The reason it is public at all: after a merge there was no
                        // way to tell whether production was serving the new build
                        // without logging in and hunting for a changed string, and
                        // twice that meant probing for something that had already
                        // shipped and drawing the wrong conclusion. A deploy check
                        // that needs credentials does not get run.
                        .requestMatchers("/actuator/info").permitAll()
                        // Everything else under /actuator (metrics, prometheus, env)
                        // describes internals and must never be public — this chain
                        // ends in permitAll(), so without this line the scrape
                        // endpoint would be world-readable.
                        .requestMatchers("/actuator/**").hasRole("ADMIN")
                        .anyRequest().permitAll()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .formLogin(form -> form
                        .loginPage("/login")
                        .successHandler((request, response, authentication) -> {
                            var authorities = authentication.getAuthorities();
                            String redirectUrl = com.concept.user.RoleHome.forAuthorities(authorities);
                            if (redirectUrl == null) {
                                redirectUrl = "/";
                            }
                            // Staff start on the page they chose in My preferences;
                            // /web/home works that out (and falls back to the role's
                            // usual page), so sign-in and the logo agree.
                            boolean isStaff = authorities.stream().map(a -> a.getAuthority())
                                    .anyMatch(a -> a.equals("ROLE_ADMIN") || a.equals("ROLE_PRINCIPAL") || a.equals("ROLE_TEACHER"));
                            if (isStaff) {
                                redirectUrl = "/web/home";
                            }
                            // Only ADMINs can run the onboarding wizard; principals are read-only
                            // and would hit a 403 if redirected there.
                            boolean isAdmin = authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
                            if (isAdmin) {
                                boolean onboarded = userRepository.findByEmail(authentication.getName())
                                        .map(u -> tenantRepository.findById(u.getTenantId())
                                                .map(com.concept.tenant.Tenant::getEffectiveOnboardingCompleted)
                                                .orElse(true))
                                        .orElse(true);
                                if (!onboarded) {
                                    redirectUrl = "/web/onboard/setup";
                                }
                            }
                            response.sendRedirect(redirectUrl);
                        })
                        .permitAll()
                )
                .logout(logout -> logout
                        .logoutRequestMatcher(new org.springframework.security.web.util.matcher.AntPathRequestMatcher("/logout"))
                        .permitAll()
                )
                .csrf(csrf -> csrf
                        .ignoringRequestMatchers(
                                "/login", "/logout", "/test/**",
                                "/web/admin/student/add", "/web/admin/rewards/create", "/web/admin/post",
                                "/web/admin/class-sections/add", "/web/admin/class-sections/*/remove", "/web/admin/class-sections/*/update", "/web/admin/school-classes/add", "/web/admin/staff/add", "/web/admin/parent/add",
                                "/web/admin/fees/invoice/create", "/web/admin/fees/collect",
                                "/web/admin/bus-routes/add", "/web/admin/bus-routes/*/assign-driver", "/web/admin/class-sections/*/assign-bus-route",
                                "/web/student/**", "/web/parent/**", "/web/teacher/**",
                                "/web/management/upload/process", "/web/management/upload/confirm", "/web/management/upload/cancel", "/web/management/upload/staff/process",
                                "/api/parent/**"
                        )
                );
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.asList(
                "http://localhost:8081",
                "http://127.0.0.1:8081",
                "http://10.0.2.2:8081",
                "http://10.0.2.2:8080"
        ));
        // Wildcard pattern for the mobile-app web export deployed as a
        // separate Render static site — a distinct origin from the backend,
        // so it needs its own CORS allowance rather than the dev-only list
        // above. Origin patterns (not exact origins) are required for
        // wildcards when allowCredentials is true.
        configuration.setAllowedOriginPatterns(Arrays.asList(
                "https://*.onrender.com",
                "https://*.concept-edu.com"));
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Cache-Control", "Content-Type"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}