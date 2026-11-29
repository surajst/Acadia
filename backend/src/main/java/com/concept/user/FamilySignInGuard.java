package com.concept.user;

import com.concept.tenant.TenantRepository;
import org.springframework.context.event.EventListener;
import org.springframework.security.authentication.event.AuthenticationFailureBadCredentialsEvent;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/**
 * Locks a family account for a while after repeated wrong passwords or PINs.
 *
 * <p>Children sign in with a username and a short PIN. RateLimitFilter limits
 * failed sign-ins per IP address, which stops one machine guessing but not
 * someone working through 10,000 PINs from many. Counting failures per account
 * closes that: five wrong in a row and the account waits fifteen minutes.
 *
 * <p>Family accounts only. A school's staff and parents are not changed by this:
 * a lockout there would let anyone who knows a teacher's email lock them out of
 * the register on a school morning, and their passwords are not 4-digit codes.
 *
 * <p>The lock is enforced in two places: the app's sign-in endpoint asks
 * {@link #minutesLocked}, and the web form's sign-in sees the account reported
 * as locked by CustomUserDetailsService.
 */
@Service
public class FamilySignInGuard {

    static final int MAX_FAILURES = 5;
    static final Duration LOCK = Duration.ofMinutes(15);

    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;

    public FamilySignInGuard(UserRepository userRepository, TenantRepository tenantRepository) {
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
    }

    /** Whole minutes left on the lock (at least 1), or 0 when not locked. */
    public static long minutesLocked(Instant lockedUntil) {
        Instant now = Instant.now();
        if (lockedUntil == null || !lockedUntil.isAfter(now)) {
            return 0;
        }
        return Math.max(1, (Duration.between(now, lockedUntil).getSeconds() + 59) / 60);
    }

    public long minutesLocked(User user) {
        return minutesLocked(user.getLockedUntil());
    }

    boolean appliesTo(User user) {
        return user.getTenantId() != null
                && tenantRepository.findById(user.getTenantId()).map(t -> t.isFamily()).orElse(false);
    }

    @Transactional
    public void recordFailure(User user) {
        if (!appliesTo(user)) {
            return;
        }
        int failures = user.getFailedSignIns() + 1;
        if (failures >= MAX_FAILURES) {
            user.setLockedUntil(Instant.now().plus(LOCK));
            failures = 0;
        }
        user.setFailedSignIns(failures);
        userRepository.save(user);
    }

    @Transactional
    public void recordSuccess(User user) {
        if (user.getFailedSignIns() == 0 && user.getLockedUntil() == null) {
            return;
        }
        user.setFailedSignIns(0);
        user.setLockedUntil(null);
        userRepository.save(user);
    }

    /** Wrong password on the web form's sign-in. */
    @EventListener
    @Transactional
    public void onBadCredentials(AuthenticationFailureBadCredentialsEvent event) {
        Object name = event.getAuthentication().getPrincipal();
        if (name == null) {
            return;
        }
        userRepository.findByEmail(User.normaliseEmail(name.toString())).ifPresent(this::recordFailure);
    }
}
