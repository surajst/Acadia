package com.concept.nursery.web;

import com.concept.nursery.app.DailyReportService;
import com.concept.nursery.domain.DailyEntry;
import com.concept.nursery.domain.Eaten;
import com.concept.nursery.domain.Meal;
import com.concept.nursery.domain.Mood;
import com.concept.nursery.domain.SendRequest;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The teacher's daily report sheet: one card per child, quick taps, and a
 * "Send to parents" at the end of the day.
 *
 * <p>A mistake in one child's card -- a nap that ends before it starts -- does
 * not throw away the whole class: the other children are saved, the teacher is
 * told whose card to fix, and nothing is sent until it is.
 */
@Controller
public class DailyReportController {

    private static final String PAGE = "/web/teacher/daily-report";

    private final DailyReportService reports;

    public DailyReportController(DailyReportService reports) {
        this.reports = reports;
    }

    @GetMapping(PAGE)
    public String sheet(Authentication authentication,
                        @RequestParam(value = "classId", required = false) UUID classId,
                        @RequestParam(value = "date", required = false)
                        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                        Model model, RedirectAttributes redirect) {
        try {
            DailyReportService.Sheet sheet = reports.sheet(authentication, classId, date);
            model.addAttribute("sheet", sheet);
            model.addAttribute("moods", Mood.values());
            model.addAttribute("meals", Meal.values());
            model.addAttribute("eatenLevels", Eaten.values());
            model.addAttribute("sendRequests", SendRequest.values());
            model.addAttribute("today", reports.today());
            model.addAttribute("earliest", reports.today().minusDays(com.concept.nursery.domain.ReportDates.DAYS_BACK));
            return "daily_report";
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + PAGE;
        }
    }

    @PostMapping(PAGE + "/save")
    public String save(Authentication authentication, @RequestParam("classId") UUID classId,
                       @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                       @RequestParam(value = "activities", required = false) String activities,
                       @RequestParam(value = "send", required = false) String send,
                       HttpServletRequest request, RedirectAttributes redirect) {
        String back = "redirect:" + PAGE + "?classId=" + classId + "&date=" + date;
        Map<UUID, DailyEntry> entries = new LinkedHashMap<>();
        List<String> problems = new ArrayList<>();
        String[] children = request.getParameterValues("child");
        if (children != null) {
            for (String raw : children) {
                UUID id;
                try {
                    id = UUID.fromString(raw);
                } catch (IllegalArgumentException e) {
                    continue;
                }
                String name = request.getParameter("name." + id);
                try {
                    entries.put(id, entryFrom(request, id));
                } catch (IllegalArgumentException e) {
                    problems.add((name == null ? "One child" : name) + ": " + e.getMessage());
                }
            }
        }
        boolean wantsSend = send != null && problems.isEmpty();
        try {
            DailyReportService.SaveResult result = reports.save(authentication, classId, date, activities, entries,
                    wantsSend);
            if (!problems.isEmpty()) {
                redirect.addFlashAttribute("error", "Saved the rest, but fix these"
                        + (send != null ? " before sending" : "") + " — " + String.join(" · ", problems));
            } else if (wantsSend) {
                redirect.addFlashAttribute("saved", result.sentNow() == 0
                        ? "Saved. Every report had already been sent; parents see the changes."
                        : "Sent " + result.sentNow() + " report" + (result.sentNow() == 1 ? "" : "s")
                                + " to parents.");
            } else {
                redirect.addFlashAttribute("saved", "Saved. Nothing goes to parents until you send.");
            }
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return back;
    }

    static DailyEntry entryFrom(HttpServletRequest request, UUID id) {
        Mood mood = parse(Mood.class, request.getParameter("mood." + id));
        Map<Meal, Eaten> meals = new EnumMap<>(Meal.class);
        for (Meal meal : Meal.values()) {
            Eaten eaten = parse(Eaten.class, request.getParameter("meal." + meal.name() + "." + id));
            if (eaten != null) {
                meals.put(meal, eaten);
            }
        }
        boolean noNap = request.getParameter("noNap." + id) != null;
        LocalTime from = time(request.getParameter("napFrom." + id));
        LocalTime to = time(request.getParameter("napTo." + id));
        Integer toilet = number(request.getParameter("toilet." + id));
        Set<SendRequest> requests = EnumSet.noneOf(SendRequest.class);
        String[] ticked = request.getParameterValues("req." + id);
        if (ticked != null) {
            for (String t : ticked) {
                SendRequest r = parse(SendRequest.class, t);
                if (r != null) {
                    requests.add(r);
                }
            }
        }
        return new DailyEntry(mood, meals, noNap, from, to, toilet, requests, request.getParameter("note." + id));
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static LocalTime time(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalTime.parse(value);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("a nap time couldn't be read.");
        }
    }

    private static Integer number(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("toilet visits should be a number.");
        }
    }
}
