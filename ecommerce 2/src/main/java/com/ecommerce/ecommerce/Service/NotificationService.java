package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.NotificationDTO;
import com.ecommerce.ecommerce.Entity.User;

import java.util.List;

public interface NotificationService {

    /** Adds a message for one user. Joins the caller's transaction when there is one. Ignores a null recipient. */
    void notify(User recipient, String type, String title, String message, Long orderId);

    /** The caller's newest messages (at most 50). */
    List<NotificationDTO> latest(String email);

    long unreadCount(String email);

    /** Marks one of the caller's own messages as read (404 if it isn't theirs). */
    void markRead(Long id, String email);

    void markAllRead(String email);
}
