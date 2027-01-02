package com.concept.nursery.web;

import com.concept.nursery.app.ObservationService;
import com.concept.nursery.domain.DevelopmentArea;
import com.concept.nursery.domain.Progress;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.io.IOException;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Observations of nursery children, and the termly reports built from them. */
@Controller
public class ObservationController {

    private static final String PAGE = "/web/teacher/observations";

    private final ObservationService observations;

    public ObservationController(ObservationService observations) {
        this.observations = observations;
    }

    @GetMapping(PAGE)
    public String journal(Authentication authentication,
                          @RequestParam(value = "classId", required = false) UUID classId,
                          @RequestParam(value = "studentId", required = false) UUID studentId, Model model) {
        model.addAttribute("journal", observations.journal(authentication, classId, studentId));
        model.addAttribute("today", observations.today());
        return "observations";
    }

    @PostMapping(PAGE + "/add")
    public String add(Authentication authentication, @RequestParam("classId") UUID classId,
                      @RequestParam("studentId") UUID studentId,
                      @RequestParam(value = "area", required = false) String area,
                      @RequestParam("observedOn") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate observedOn,
                      @RequestParam(value = "note", required = false) String note,
                      @RequestParam(value = "photo", required = false) MultipartFile photo,
                      @RequestParam(value = "shared", required = false) String shared,
                      RedirectAttributes redirect) {
        try {
            byte[] bytes = photo == null || photo.isEmpty() ? null : photo.getBytes();
            observations.add(authentication, studentId, area, observedOn, note, bytes, shared != null);
            redirect.addFlashAttribute("saved", shared != null
                    ? "Saved, and shared with the parents." : "Saved for the term report. Parents don't see it.");
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        } catch (IOException e) {
            redirect.addFlashAttribute("error", "The photo couldn't be read. Try again.");
        }
        return "redirect:" + PAGE + "?classId=" + classId + "&studentId=" + studentId;
    }

    @PostMapping(PAGE + "/{id}/delete")
    public String delete(Authentication authentication, @PathVariable("id") UUID id,
                         @RequestParam("classId") UUID classId, @RequestParam("studentId") UUID studentId,
                         RedirectAttributes redirect) {
        try {
            observations.delete(authentication, id);
            redirect.addFlashAttribute("saved", "Deleted.");
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:" + PAGE + "?classId=" + classId + "&studentId=" + studentId;
    }

    @PostMapping(PAGE + "/report/create")
    public String createReport(Authentication authentication, @RequestParam("classId") UUID classId,
                               @RequestParam("studentId") UUID studentId, @RequestParam("title") String title,
                               @RequestParam("from") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                               @RequestParam("to") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                               RedirectAttributes redirect) {
        try {
            UUID id = observations.createReport(authentication, studentId, title, from, to);
            return "redirect:" + PAGE + "/report/" + id;
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + PAGE + "?classId=" + classId + "&studentId=" + studentId;
        }
    }

    @GetMapping(PAGE + "/report/{id}")
    public String report(Authentication authentication, @PathVariable("id") UUID id, Model model,
                         RedirectAttributes redirect) {
        try {
            model.addAttribute("report", observations.reportSheet(authentication, id));
            model.addAttribute("levels", Progress.values());
            return "term_report";
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + PAGE;
        }
    }

    @PostMapping(PAGE + "/report/{id}/save")
    public String saveReport(Authentication authentication, @PathVariable("id") UUID id,
                             @RequestParam(value = "overall", required = false) String overall,
                             @RequestParam(value = "publish", required = false) String publish,
                             HttpServletRequest request, RedirectAttributes redirect) {
        Map<String, String> levels = new HashMap<>();
        Map<String, String> comments = new HashMap<>();
        for (DevelopmentArea a : DevelopmentArea.values()) {
            levels.put(a.name(), request.getParameter("level." + a.name()));
            comments.put(a.name(), request.getParameter("comment." + a.name()));
        }
        try {
            ObservationService.SaveOutcome outcome = observations.saveReport(authentication, id, levels, comments,
                    overall, publish != null);
            if (outcome.stillMissing() != null) {
                redirect.addFlashAttribute("error", "Saved as a draft. " + outcome.stillMissing());
            } else {
                redirect.addFlashAttribute("saved", outcome.publishedNow() ? "Published. The parents have been told."
                        : publish != null ? "Saved. The parents see the corrected report."
                        : "Saved. Parents see nothing until you publish.");
            }
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:" + PAGE + "/report/" + id;
    }
}
