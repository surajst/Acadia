package com.concept.family.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.family.data.VolunteerTask;
import com.concept.family.data.VolunteerTaskRepository;
import com.concept.media.ImagePipeline;
import com.concept.media.MediaKeys;
import com.concept.media.MediaStore;
import com.concept.parent.data.ParentQuest;
import com.concept.parent.data.ParentQuestRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.CurrentUserService;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Volunteer tasks: a family child does something helpful nobody asked for,
 * writes it up -- with a photo if they like -- and sends it to a parent, who
 * rewards it with however much XP they think it deserves, or not at all.
 *
 * <p>A rewarded task is also recorded as an APPROVED {@link ParentQuest}, so the
 * level, badges, streak calendar and XP chart all count it exactly as they
 * count a set quest, without a second path through any of them.
 *
 * <p>Photos are of a child or their home, so they go to private storage under
 * the family's tenant prefix and are only ever read through a short-lived link
 * issued to the child or one of their parents.
 */
@Service
public class FamilyVolunteerService {

    static final int MAX_WAITING = 10;
    static final int MAX_PER_DAY = 10;
    static final int MAX_XP = 500;
    static final Duration LINK_LIFETIME = Duration.ofMinutes(15);

    private final VolunteerTaskRepository tasks;
    private final StudentRepository studentRepository;
    private final StudentMetricRepository metricRepository;
    private final ParentQuestRepository questRepository;
    private final TenantRepository tenantRepository;
    private final CurrentUserService currentUserService;
    private final MediaStore mediaStore;

    public FamilyVolunteerService(VolunteerTaskRepository tasks, StudentRepository studentRepository,
                                  StudentMetricRepository metricRepository, ParentQuestRepository questRepository,
                                  TenantRepository tenantRepository, CurrentUserService currentUserService,
                                  MediaStore mediaStore) {
        this.tasks = tasks;
        this.studentRepository = studentRepository;
        this.metricRepository = metricRepository;
        this.questRepository = questRepository;
        this.tenantRepository = tenantRepository;
        this.currentUserService = currentUserService;
        this.mediaStore = mediaStore;
    }

    public record Review(Boolean rewarded, Integer xp, String comment) {}

    // ─── Child ──────────────────────────────────────────────────────────────

    /**
     * Sends a volunteer task for review. The photo, if any, is stored before the
     * row is written, so a row never points at a photo that failed to save.
     */
    public Map<String, Object> submit(String rawTitle, String rawNote, String rawEmoji, byte[] photo,
                                      Authentication auth) {
        Student kid = requireFamilyKid(auth);
        String title = clean(rawTitle, 80);
        if (title == null) {
            throw FamilyException.badRequest("Say what you did.");
        }
        String note = clean(rawNote, 500);
        if (tasks.countByStudentIdAndTenantIdAndStatus(kid.getId(), kid.getTenantId(), "SUBMITTED") >= MAX_WAITING) {
            throw FamilyException.badRequest("You have " + MAX_WAITING
                    + " waiting already. Wait for your parent to look at them first.");
        }
        Instant dayStart = LocalDate.now(FamilyEngagementService.ZONE).atStartOfDay(FamilyEngagementService.ZONE).toInstant();
        if (tasks.countByStudentIdAndTenantIdAndCreatedAtAfter(kid.getId(), kid.getTenantId(), dayStart) >= MAX_PER_DAY) {
            throw FamilyException.badRequest("That's " + MAX_PER_DAY + " today -- amazing! Send more tomorrow.");
        }

        UUID id = UUID.randomUUID();
        String displayKey = null;
        String thumbKey = null;
        if (photo != null && photo.length > 0) {
            if (!mediaStore.available()) {
                throw FamilyException.badRequest("Photos can't be saved right now. Send it without a photo.");
            }
            if (photo.length > ImagePipeline.MAX_UPLOAD_BYTES) {
                throw FamilyException.badRequest("That photo is too big. Try a smaller one.");
            }
            ImagePipeline.Gallery images;
            try {
                images = ImagePipeline.renderForGallery(photo);
            } catch (IOException e) {
                throw FamilyException.badRequest(ImagePipeline.BUSY.equals(e.getMessage())
                        ? e.getMessage() : "That doesn't look like a photo. Try a JPEG or PNG.");
            }
            displayKey = MediaKeys.volunteerDisplay(kid.getTenantId(), id);
            thumbKey = MediaKeys.volunteerThumb(kid.getTenantId(), id);
            mediaStore.put(displayKey, images.display().bytes(), "image/jpeg");
            mediaStore.put(thumbKey, images.thumb().bytes(), "image/jpeg");
        }

        VolunteerTask t = new VolunteerTask();
        t.setId(id);
        t.setTenantId(kid.getTenantId());
        t.setAcademicYearId(kid.getAcademicYearId());
        t.setStudentId(kid.getId());
        t.setTitle(title);
        t.setNote(note);
        t.setEmoji(cleanEmoji(rawEmoji));
        t.setPhotoDisplayKey(displayKey);
        t.setPhotoThumbKey(thumbKey);
        t.setStatus("SUBMITTED");
        t.setCreatedAt(Instant.now());
        tasks.save(t);
        return view(t);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> mine(Authentication auth) {
        Student kid = requireFamilyKid(auth);
        return tasks.findByStudentIdAndTenantIdOrderByCreatedAtDesc(kid.getId(), kid.getTenantId())
                .stream().limit(50).map(this::view).toList();
    }

    // ─── Parent ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> forChild(UUID studentId, Authentication auth) {
        Student kid = requireOwnChild(auth, studentId);
        return tasks.findByStudentIdAndTenantIdOrderByCreatedAtDesc(kid.getId(), kid.getTenantId())
                .stream().limit(50).map(this::view).toList();
    }

    /**
     * Rewards a volunteer task with the XP the parent chooses, or marks it as
     * not rewarded. Either way the parent can leave a word for the child.
     */
    @Transactional
    public Map<String, Object> review(UUID taskId, Review req, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        VolunteerTask t = tasks.findByIdAndTenantId(taskId, parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That task isn't on your family's account."));
        Student kid = requireOwnChild(auth, t.getStudentId());
        if (!"SUBMITTED".equals(t.getStatus())) {
            throw FamilyException.conflict("That one has already been reviewed.");
        }
        boolean rewarded = req != null && Boolean.TRUE.equals(req.rewarded());
        String comment = clean(req == null ? null : req.comment(), 200);

        if (rewarded) {
            Integer xp = req.xp();
            if (xp == null || xp < 1 || xp > MAX_XP) {
                throw FamilyException.badRequest("Choose between 1 and " + MAX_XP + " XP.");
            }
            Instant now = Instant.now();
            ParentQuest q = new ParentQuest();
            q.setId(UUID.randomUUID());
            q.setTenantId(kid.getTenantId());
            q.setAcademicYearId(kid.getAcademicYearId());
            q.setParent(parent);
            q.setStudent(kid);
            q.setTaskDescription("🙋 " + t.getTitle());
            q.setXpBounty(xp);
            q.setStatus("APPROVED");
            q.setCreatedAt(t.getCreatedAt());
            q.setApprovedAt(now);
            questRepository.save(q);

            StudentMetric metric = metricRepository.findByStudentId(kid.getId()).orElseGet(() -> {
                StudentMetric m = new StudentMetric();
                m.setId(UUID.randomUUID());
                m.setStudent(kid);
                m.setTenantId(kid.getTenantId());
                m.setAcademicYearId(kid.getAcademicYearId());
                m.setSchoolXp(0);
                m.setParentXp(0);
                m.setActiveStreak(0);
                return m;
            });
            metric.setParentXp((metric.getParentXp() == null ? 0 : metric.getParentXp()) + xp);
            metricRepository.save(metric);

            t.setStatus("REWARDED");
            t.setXpAwarded(xp);
            t.setQuestId(q.getId());
        } else {
            t.setStatus("NOT_REWARDED");
            t.setXpAwarded(0);
        }
        t.setParentComment(comment);
        t.setReviewedAt(Instant.now());
        t.setReviewedByUserId(parent.getUserId());
        tasks.save(t);
        return view(t);
    }

    // ─── Internals ──────────────────────────────────────────────────────────

    private Map<String, Object> view(VolunteerTask t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.getId());
        m.put("title", t.getTitle());
        m.put("note", t.getNote());
        m.put("emoji", t.getEmoji() == null ? "🙋" : t.getEmoji());
        m.put("status", t.getStatus());
        m.put("xp", t.getXpAwarded());
        m.put("comment", t.getParentComment());
        m.put("createdAt", t.getCreatedAt());
        m.put("reviewedAt", t.getReviewedAt());
        m.put("photoThumb", link(t.getPhotoThumbKey()));
        m.put("photo", link(t.getPhotoDisplayKey()));
        return m;
    }

    private String link(String key) {
        if (key == null || !mediaStore.available()) {
            return null;
        }
        return mediaStore.readUrl(key, LINK_LIFETIME).toString();
    }

    private void requireFamily(UUID tenantId) {
        boolean family = tenantId != null && tenantRepository.findById(tenantId).map(Tenant::isFamily).orElse(false);
        if (!family) {
            throw FamilyException.forbidden("This is only available on family accounts.");
        }
    }

    private Student requireFamilyKid(Authentication auth) {
        Student kid = currentUserService.getCurrentStudent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a child's profile can do this."));
        requireFamily(kid.getTenantId());
        return kid;
    }

    private Parent requireFamilyParent(Authentication auth) {
        Parent parent = currentUserService.getCurrentParent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a parent can do this."));
        requireFamily(parent.getTenantId());
        return parent;
    }

    private Student requireOwnChild(Authentication auth, UUID studentId) {
        Parent parent = requireFamilyParent(auth);
        return studentRepository.findByParentsContaining(parent).stream()
                .filter(s -> s.getTenantId().equals(parent.getTenantId()) && s.getId().equals(studentId))
                .findFirst()
                .orElseThrow(() -> FamilyException.forbidden("That child isn't on your account."));
    }

    private static String clean(String raw, int max) {
        if (raw == null) return null;
        String t = raw.trim();
        if (t.isEmpty()) return null;
        if (t.length() > max) {
            throw FamilyException.badRequest("Keep it to " + max + " characters.");
        }
        return t;
    }

    private static String cleanEmoji(String raw) {
        if (raw == null) return null;
        String e = raw.trim();
        if (e.isEmpty() || e.length() > 16 || e.codePoints().anyMatch(Character::isLetterOrDigit)) {
            return null;
        }
        return e;
    }
}
