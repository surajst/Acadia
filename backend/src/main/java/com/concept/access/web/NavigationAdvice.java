package com.concept.access.web;

import com.concept.access.app.NavigationService;
import com.concept.access.domain.Menu;
import com.concept.user.CurrentUserService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ModelAttribute;

/**
 * Puts the left menu on every page as {@code ${menu}}.
 *
 * <p>A ControllerAdvice for the same reason as ShellAdvice: the sidebar renders
 * on every staff page, and a controller that forgot to add the menu would draw
 * a page with no way to go anywhere. Null for anyone who is not staff, and the
 * sidebar then draws no menu.
 */
@ControllerAdvice
public class NavigationAdvice {

    private final NavigationService navigation;
    private final CurrentUserService currentUsers;

    public NavigationAdvice(NavigationService navigation, CurrentUserService currentUsers) {
        this.navigation = navigation;
        this.currentUsers = currentUsers;
    }

    @ModelAttribute("menu")
    public Menu menu(Authentication authentication, HttpServletRequest request) {
        if (authentication == null) {
            return null;
        }
        String path = request == null ? "" : request.getRequestURI();
        return currentUsers.getCurrentUser(authentication)
                .flatMap(user -> navigation.menuFor(user, path))
                .orElse(null);
    }
}
