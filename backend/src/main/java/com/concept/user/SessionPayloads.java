package com.concept.user;

import com.concept.config.jwt.JwtUtils;
import com.concept.tenant.AcademicYearRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantKind;
import com.concept.tenant.TenantRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/**
 * The body the app receives when a session starts: the token and who it is for.
 *
 * <p>One builder for every way a session can start -- signing in, creating a
 * family account, and switching between a parent and a child on the same phone
 * -- so the app stores the same fields whichever way it got them. It was written
 * inline in the login endpoint until a second caller needed it.
 */
@Component
public class SessionPayloads {

    private final JwtUtils jwtUtils;
    private final UserDetailsService userDetailsService;
    private final TenantRepository tenantRepository;
    private final AcademicYearRepository academicYearRepository;

    public SessionPayloads(JwtUtils jwtUtils, UserDetailsService userDetailsService,
                           TenantRepository tenantRepository, AcademicYearRepository academicYearRepository) {
        this.jwtUtils = jwtUtils;
        this.userDetailsService = userDetailsService;
        this.tenantRepository = tenantRepository;
        this.academicYearRepository = academicYearRepository;
    }

    public Map<String, Object> forUser(User user) {
        // Through the same UserDetailsService the JWT filter uses, so a token is
        // only ever minted for an account that filter would also accept.
        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        String jwt = jwtUtils.generateToken(userDetails, user.getTenantId(), user.getAcademicYearId());

        Tenant tenant = user.getTenantId() == null ? null : tenantRepository.findById(user.getTenantId()).orElse(null);
        String academicYearName = user.getAcademicYearId() == null ? null
                : academicYearRepository.findById(user.getAcademicYearId()).map(y -> y.getName()).orElse(null);

        String fullName = user.getFullName() == null ? user.getEmail() : user.getFullName();
        String[] nameParts = fullName.split(" ", 2);

        Map<String, Object> response = new HashMap<>();
        response.put("token", jwt);
        response.put("userId", user.getId());
        response.put("role", user.getRole().name());
        response.put("firstName", nameParts[0]);
        response.put("lastName", nameParts.length > 1 ? nameParts[1] : "");
        response.put("email", user.getEmail());
        response.put("schoolName", tenant == null ? null : tenant.getName());
        response.put("academicYearName", academicYearName);
        // The person's colour theme, so a phone switches to their colours on sign-in.
        response.put("theme", user.getThemeId());
        // What decides which screens the app offers: a family has no
        // attendance, fees, timetable or teachers.
        response.put("accountType", (tenant == null ? TenantKind.SCHOOL : tenant.getKind()).name());
        return response;
    }
}
