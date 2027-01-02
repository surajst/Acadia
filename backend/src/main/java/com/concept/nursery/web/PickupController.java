package com.concept.nursery.web;

import com.concept.nursery.app.PickupService;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.UUID;

/** The drop-off and home-time board for a nursery class: today only. */
@Controller
public class PickupController {

    private static final String PAGE = "/web/teacher/pickup";

    private final PickupService pickups;

    public PickupController(PickupService pickups) {
        this.pickups = pickups;
    }

    @GetMapping(PAGE)
    public String board(Authentication authentication,
                        @RequestParam(value = "classId", required = false) UUID classId, Model model) {
        model.addAttribute("board", pickups.board(authentication, classId));
        return "pickup";
    }

    @PostMapping(PAGE + "/arrive")
    public String arrive(Authentication authentication, @RequestParam("classId") UUID classId,
                         @RequestParam("studentId") UUID studentId, RedirectAttributes redirect) {
        return attempt(redirect, classId, () -> pickups.arrive(authentication, studentId));
    }

    @PostMapping(PAGE + "/collect")
    public String collect(Authentication authentication, @RequestParam("classId") UUID classId,
                          @RequestParam("studentId") UUID studentId,
                          @RequestParam(value = "collector", required = false) String collector,
                          @RequestParam(value = "otherName", required = false) String otherName,
                          @RequestParam(value = "otherRelation", required = false) String otherRelation,
                          @RequestParam(value = "reason", required = false) String reason,
                          RedirectAttributes redirect) {
        return attempt(redirect, classId,
                () -> pickups.collect(authentication, studentId, collector, otherName, otherRelation, reason));
    }

    @PostMapping(PAGE + "/undo")
    public String undo(Authentication authentication, @RequestParam("classId") UUID classId,
                       @RequestParam("studentId") UUID studentId, RedirectAttributes redirect) {
        return attempt(redirect, classId, () -> pickups.undo(authentication, studentId));
    }

    private interface Step {
        String run();
    }

    private static String attempt(RedirectAttributes redirect, UUID classId, Step step) {
        try {
            redirect.addFlashAttribute("saved", step.run());
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:" + PAGE + "?classId=" + classId;
    }
}
