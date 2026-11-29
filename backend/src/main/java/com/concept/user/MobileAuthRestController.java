package com.concept.user;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/mobile/auth")
public class MobileAuthRestController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserDetailsService userDetailsService;
    private final SessionPayloads sessionPayloads;
    private final FamilySignInGuard signInGuard;

    public MobileAuthRestController(UserRepository userRepository,
                                    PasswordEncoder passwordEncoder,
                                    UserDetailsService userDetailsService,
                                    SessionPayloads sessionPayloads,
                                    FamilySignInGuard signInGuard) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.userDetailsService = userDetailsService;
        this.sessionPayloads = sessionPayloads;
        this.signInGuard = signInGuard;
    }

    public static class LoginRequest {
        /** An email address, or a child's username in a family account. */
        public String email;
        /** A password, or a child's PIN. */
        public String password;
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody LoginRequest loginRequest) {
        User user = loginRequest.email == null ? null
                : userRepository.findByEmail(User.normaliseEmail(loginRequest.email)).orElse(null);

        // Checked before the password, so a locked account answers the same
        // whether or not the guess would have been right -- otherwise the lock
        // would still tell an attacker when they had found the PIN.
        if (user != null) {
            long minutes = signInGuard.minutesLocked(user);
            if (minutes > 0) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error",
                        "Too many wrong attempts. Try again in " + minutes + (minutes == 1 ? " minute." : " minutes.")));
            }
        }

        try {
            UserDetails userDetails = userDetailsService.loadUserByUsername(loginRequest.email);
            if (user != null && passwordEncoder.matches(loginRequest.password, userDetails.getPassword())) {
                signInGuard.recordSuccess(user);
                return ResponseEntity.ok(sessionPayloads.forUser(user));
            }
        } catch (Exception e) {
            // User not found or other auth error
        }

        if (user != null) {
            signInGuard.recordFailure(user);
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid credentials"));
    }
}
