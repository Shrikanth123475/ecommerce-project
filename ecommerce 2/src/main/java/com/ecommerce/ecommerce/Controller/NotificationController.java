package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.NotificationDTO;
import com.ecommerce.ecommerce.Service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

// Any logged-in user: they only ever see and change their own messages (the user comes from the token).
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public List<NotificationDTO> getMine(Principal principal) {
        return notificationService.latest(principal.getName());
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount(Principal principal) {
        return Map.of("count", notificationService.unreadCount(principal.getName()));
    }

    @PutMapping("/{id}/read")
    public String markRead(@PathVariable Long id, Principal principal) {
        notificationService.markRead(id, principal.getName());
        return "ok";
    }

    @PutMapping("/read-all")
    public String markAllRead(Principal principal) {
        notificationService.markAllRead(principal.getName());
        return "ok";
    }
}
