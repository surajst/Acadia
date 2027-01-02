package com.concept.access.web;

import com.concept.access.app.NavigationService;
import com.concept.user.CurrentUserService;
import com.concept.user.RoleHome;
import com.concept.user.User;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * Where "home" goes, and the page where staff choose it.
 *
 * <p>{@code /web/home} is the one address that means "my start page": sign-in,
 * the logo and the site root all send people here, and this decides. Before,
 * each of those worked out a role's page on its own.
 */
@Controller
public class HomeScreenController {

    private final NavigationService navigation;
    private final CurrentUserService currentUsers;

    public HomeScreenController(NavigationService navigation, CurrentUserService currentUsers) {
        this.navigation = navigation;
        this.currentUsers = currentUsers;
    }

    /**
     * Staff go to the page they chose (or their role's usual page); parents and
     * students keep their portal. Someone with no resolvable user goes to sign-in.
     */
    @GetMapping("/web/home")
    public String home(Authentication authentication) {
        String target = currentUsers.getCurrentUser(authentication)
                .flatMap(navigation::homePathFor)
                .orElseGet(() -> RoleHome.forAuthentication(authentication));
        return "redirect:" + (target == null ? "/login" : target);
    }

    @GetMapping("/web/settings/preferences")
    @PreAuthorize("hasAnyRole('ADMIN', 'PRINCIPAL', 'TEACHER')")
    public String preferences(Authentication authentication, Model model) {
        User user = currentUsers.getCurrentUser(authentication).orElseThrow();
        model.addAttribute("homeOptions", navigation.homeOptions(user));
        return "preferences";
    }

    @PostMapping("/web/settings/preferences/home")
    @PreAuthorize("hasAnyRole('ADMIN', 'PRINCIPAL', 'TEACHER')")
    public String chooseHome(Authentication authentication, @RequestParam("home") String home,
                             RedirectAttributes redirect) {
        User user = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            navigation.chooseHome(user, home);
            redirect.addFlashAttribute("saved", true);
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:/web/settings/preferences";
    }
}
