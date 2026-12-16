package com.concept.admissions.app;

import com.concept.admissions.app.AdmissionViews.ClassOption;
import com.concept.admissions.app.AdmissionViews.ConvertResult;
import com.concept.admissions.app.AdmissionViews.EnquiryDetailView;
import com.concept.admissions.app.AdmissionViews.EnquiryView;
import com.concept.admissions.app.AdmissionViews.NewEnquiry;
import com.concept.admissions.app.AdmissionViews.NoteView;
import com.concept.admissions.data.AdmissionClassSectionRepository;
import com.concept.admissions.data.AdmissionEnquiry;
import com.concept.admissions.data.AdmissionEnquiryNote;
import com.concept.admissions.data.AdmissionEnquiryNoteRepository;
import com.concept.admissions.data.AdmissionEnquiryRepository;
import com.concept.admissions.data.AdmissionStudentRepository;
import com.concept.common.AuditLogService;
import com.concept.roster.app.PhoneNumbers;
import com.concept.roster.app.StudentAdminService;
import com.concept.shared.data.Student;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The admissions team's work on enquiries: the list, adding one the office
 * took, moving it along, notes, a call-back date, and turning an admitted
 * child into a pupil. Every lookup is scoped to the caller's school.
 */
@Service
public class AdmissionsService {

    private final AdmissionEnquiryRepository enquiryRepository;
    private final AdmissionEnquiryNoteRepository noteRepository;
    private final AdmissionClassSectionRepository classSectionRepository;
    private final AdmissionStudentRepository studentRepository;
    private final StudentAdminService studentAdminService;
    private final AuditLogService auditLogService;
    private final Clock clock;

    public AdmissionsService(AdmissionEnquiryRepository enquiryRepository,
                             AdmissionEnquiryNoteRepository noteRepository,
                             AdmissionClassSectionRepository classSectionRepository,
                             AdmissionStudentRepository studentRepository,
                             StudentAdminService studentAdminService,
                             AuditLogService auditLogService,
                             Optional<Clock> clock) {
        this.enquiryRepository = enquiryRepository;
        this.noteRepository = noteRepository;
        this.classSectionRepository = classSectionRepository;
        this.studentRepository = studentRepository;
        this.studentAdminService = studentAdminService;
        this.auditLogService = auditLogService;
        this.clock = clock.orElse(Clock.systemUTC());
    }

    @Transactional(readOnly = true)
    public List<EnquiryView> list(UUID tenantId) {
        if (tenantId == null) return List.of();
        return enquiryRepository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream().map(AdmissionsService::view).toList();
    }

    @Transactional(readOnly = true)
    public EnquiryDetailView detail(UUID tenantId, UUID id) {
        AdmissionEnquiry e = find(tenantId, id);
        return new EnquiryDetailView(view(e), notes(tenantId, id));
    }

    @Transactional
    public EnquiryView create(UUID tenantId, UUID academicYearId, NewEnquiry cmd, Authentication auth) {
        if (tenantId == null || academicYearId == null) throw AdmissionsException.invalid("No school for this account");
        EnquirySource source = EnquirySource.parse(cmd.source());
        if (source == null || source == EnquirySource.PHONE_AGENT) source = EnquirySource.WALK_IN;
        String parent = EnquiryFields.clip(cmd.parentName(), 200);
        String phone = EnquiryFields.clip(cmd.phone(), 40);
        if (parent == null) throw AdmissionsException.invalid("Add the parent's name");
        if (phone == null) throw AdmissionsException.invalid("Add a phone number to call back");
        if (!PhoneNumbers.isValid(phone)) throw AdmissionsException.invalid("That phone number doesn't look right");

        Instant now = Instant.now(clock);
        AdmissionEnquiry e = new AdmissionEnquiry();
        e.setId(UUID.randomUUID());
        e.setTenantId(tenantId);
        e.setAcademicYearId(academicYearId);
        e.setSource(source.name());
        e.setStatus(EnquiryStatus.NEW.name());
        e.setParentName(parent);
        e.setPhone(phone);
        e.setChildName(EnquiryFields.clip(cmd.childName(), 200));
        e.setClassWanted(EnquiryFields.clip(cmd.classWanted(), 100));
        e.setCurrentSchool(EnquiryFields.clip(cmd.currentSchool(), 200));
        e.setVerified(true); // entered by the school's own staff
        e.setCreatedAt(now);
        e.setUpdatedAt(now);
        enquiryRepository.save(e);
        String note = EnquiryFields.clip(cmd.note(), 1000);
        if (note != null) addNoteRow(e, note, author(auth), now);
        auditLogService.log(auth, "ADMISSION_ENQUIRY_ADDED", "AdmissionEnquiry", e.getId(),
                "Added a " + source.label().toLowerCase() + " enquiry from " + parent);
        return view(e);
    }

    @Transactional
    public EnquiryDetailView changeStatus(UUID tenantId, UUID id, String statusName, Authentication auth) {
        AdmissionEnquiry e = find(tenantId, id);
        EnquiryStatus from = EnquiryStatus.parse(e.getStatus());
        EnquiryStatus to = EnquiryStatus.parse(statusName);
        if (to == null) throw AdmissionsException.invalid("Unknown status");
        if (from != null && !from.canMoveTo(to)) {
            throw AdmissionsException.invalid(from == EnquiryStatus.ADMITTED
                    ? "This child is already admitted" : "It is already " + to.label().toLowerCase());
        }
        Instant now = Instant.now(clock);
        e.setStatus(to.name());
        e.setUpdatedAt(now);
        if (!to.isOpen()) e.setNextFollowUp(null);
        enquiryRepository.save(e);
        addNoteRow(e, "Status: " + (from == null ? "?" : from.label()) + " → " + to.label(), author(auth), now);
        return detail(tenantId, id);
    }

    @Transactional
    public EnquiryDetailView addNote(UUID tenantId, UUID id, String body, Authentication auth) {
        AdmissionEnquiry e = find(tenantId, id);
        String text = EnquiryFields.clip(body, 1000);
        if (text == null) throw AdmissionsException.invalid("Write a note first");
        Instant now = Instant.now(clock);
        addNoteRow(e, text, author(auth), now);
        e.setUpdatedAt(now);
        enquiryRepository.save(e);
        return detail(tenantId, id);
    }

    /** When to ring back; null clears it. */
    @Transactional
    public EnquiryDetailView setFollowUp(UUID tenantId, UUID id, LocalDate date, Authentication auth) {
        AdmissionEnquiry e = find(tenantId, id);
        e.setNextFollowUp(date);
        e.setUpdatedAt(Instant.now(clock));
        enquiryRepository.save(e);
        return detail(tenantId, id);
    }

    @Transactional(readOnly = true)
    public List<ClassOption> classOptions(UUID tenantId) {
        if (tenantId == null) return List.of();
        return classSectionRepository.findByTenantId(tenantId).stream()
                .map(c -> new ClassOption(c.getId(), (c.getGradeName() + " - " + c.getSectionName()).trim()))
                .sorted(Comparator.comparing(ClassOption::label))
                .toList();
    }

    /**
     * Admits the child: registers them in the chosen class with the enquiring
     * parent as guardian (through the roster's own add-student, so logins and
     * checks are the same as the admin form), and closes the enquiry.
     *
     * @return the new pupil and any one-time logins to hand over
     */
    @Transactional
    public ConvertResult admit(UUID tenantId, UUID academicYearId, UUID id, UUID classSectionId,
                               String rollNumber, String childFirstName, String childLastName, Authentication auth) {
        AdmissionEnquiry e = find(tenantId, id);
        EnquiryStatus status = EnquiryStatus.parse(e.getStatus());
        if (e.getStudentId() != null || status == EnquiryStatus.ADMITTED) {
            throw AdmissionsException.invalid("This child is already admitted");
        }
        String first = EnquiryFields.clip(childFirstName, 100);
        String roll = EnquiryFields.clip(rollNumber, 50);
        if (first == null) throw AdmissionsException.invalid("Add the child's first name");
        if (roll == null) throw AdmissionsException.invalid("Add a roll number");
        if (classSectionId == null || classSectionRepository.findByIdAndTenantId(classSectionId, tenantId).isEmpty()) {
            throw AdmissionsException.invalid("Pick a class");
        }
        if (!studentRepository.findByTenantIdAndRollNumberAndClassSection_Id(tenantId, roll, classSectionId).isEmpty()) {
            throw AdmissionsException.invalid("Roll number " + roll + " is already used in that class");
        }
        String[] parent = splitName(e.getParentName());
        String phone = e.getPhone() != null && PhoneNumbers.isValid(e.getPhone()) ? e.getPhone() : null;

        String credentials;
        try {
            credentials = studentAdminService.addStudent(first, Optional.ofNullable(EnquiryFields.clip(childLastName, 100)).orElse(""),
                    roll, classSectionId, null, null,
                    parent[0], parent[1], phone, tenantId, academicYearId, auth);
        } catch (IllegalArgumentException ex) {
            throw AdmissionsException.invalid(ex.getMessage());
        }
        UUID studentId = studentRepository.findByTenantIdAndRollNumberAndClassSection_Id(tenantId, roll, classSectionId)
                .stream().map(Student::getId).findFirst().orElse(null);

        Instant now = Instant.now(clock);
        EnquiryStatus from = status;
        e.setStudentId(studentId);
        e.setStatus(EnquiryStatus.ADMITTED.name());
        e.setNextFollowUp(null);
        e.setUpdatedAt(now);
        enquiryRepository.save(e);
        addNoteRow(e, "Status: " + (from == null ? "?" : from.label()) + " → Admitted (roll " + roll + ")", author(auth), now);
        auditLogService.log(auth, "ADMISSION_ENQUIRY_ADMITTED", "AdmissionEnquiry", e.getId(),
                "Admitted " + first + " from an admissions enquiry");
        return new ConvertResult(studentId, credentials);
    }

    /** "Ramesh Kumar Sharma" → ["Ramesh", "Kumar Sharma"]; a single word has no last name. */
    static String[] splitName(String full) {
        if (full == null || full.isBlank()) return new String[] {null, null};
        String t = full.trim().replaceAll("\\s+", " ");
        int space = t.indexOf(' ');
        return space < 0 ? new String[] {t, ""} : new String[] {t.substring(0, space), t.substring(space + 1)};
    }

    private AdmissionEnquiry find(UUID tenantId, UUID id) {
        if (tenantId == null || id == null) throw AdmissionsException.notFound("Enquiry");
        return enquiryRepository.findByIdAndTenantId(id, tenantId).orElseThrow(() -> AdmissionsException.notFound("Enquiry"));
    }

    private List<NoteView> notes(UUID tenantId, UUID enquiryId) {
        return noteRepository.findByTenantIdAndEnquiryIdOrderByCreatedAtAsc(tenantId, enquiryId).stream()
                .map(n -> new NoteView(n.getId(), n.getBody(), n.getAuthor(), n.getCreatedAt()))
                .toList();
    }

    private void addNoteRow(AdmissionEnquiry e, String body, String author, Instant at) {
        AdmissionEnquiryNote n = new AdmissionEnquiryNote();
        n.setId(UUID.randomUUID());
        n.setTenantId(e.getTenantId());
        n.setAcademicYearId(e.getAcademicYearId());
        n.setEnquiryId(e.getId());
        n.setBody(body);
        n.setAuthor(author);
        n.setCreatedAt(at);
        noteRepository.save(n);
    }

    private static String author(Authentication auth) {
        return auth == null ? null : EnquiryFields.clip(auth.getName(), 255);
    }

    static EnquiryView view(AdmissionEnquiry e) {
        EnquiryStatus status = EnquiryStatus.parse(e.getStatus());
        EnquirySource source = EnquirySource.parse(e.getSource());
        return new EnquiryView(e.getId(), e.getSource(), source == null ? e.getSource() : source.label(),
                e.getStatus(), status == null ? e.getStatus() : status.label(), status == null || status.isOpen(),
                e.getParentName(), e.getPhone(), e.getChildName(), e.getClassWanted(), e.getCurrentSchool(),
                e.getSummary(), e.getRecordingUrl(), e.isVerified(), e.getStudentId(), e.getNextFollowUp(),
                e.getCreatedAt(), e.getUpdatedAt());
    }
}
