package com.concept.admissions.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** The admissions desk page. Its data comes from {@link AdmissionsApiController}. */
@Controller
@PreAuthorize("hasRole('ADMIN')")
public class AdmissionsPageController {

    @GetMapping("/web/admin/admissions")
    public String admissions() {
        return "admissions";
    }
}
