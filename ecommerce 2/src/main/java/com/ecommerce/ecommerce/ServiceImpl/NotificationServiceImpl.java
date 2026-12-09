package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.NotificationDTO;
import com.ecommerce.ecommerce.Entity.Notification;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.NotificationRepository;
import com.ecommerce.ecommerce.Service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class NotificationServiceImpl implements NotificationService {

    private final NotificationRepository notificationRepository;

    @Transactional
    @Override
    public void notify(User recipient, String type, String title, String message, Long orderId) {
        if (recipient == null) {
            return;
        }
        notificationRepository.save(Notification.builder()
                .recipient(recipient)
                .type(type)
                .title(title)
                .message(message)
                .orderId(orderId)
                .seen(false)
                .createdAt(LocalDateTime.now())
                .build());
    }

    @Override
    public List<NotificationDTO> latest(String email) {
        return notificationRepository.findByRecipientEmailOrderByIdDesc(email, PageRequest.of(0, 50))
                .stream()
                .map(n -> new NotificationDTO(n.getId(), n.getType(), n.getTitle(), n.getMessage(),
                        n.getOrderId(), Boolean.TRUE.equals(n.getSeen()), n.getCreatedAt()))
                .toList();
    }

    @Override
    public long unreadCount(String email) {
        return notificationRepository.countByRecipientEmailAndSeenFalse(email);
    }

    @Transactional
    @Override
    public void markRead(Long id, String email) {
        Notification n = notificationRepository.findById(id)
                .filter(x -> x.getRecipient() != null && email.equals(x.getRecipient().getEmail()))
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));
        n.setSeen(true);
        notificationRepository.save(n);
    }

    @Transactional
    @Override
    public void markAllRead(String email) {
        List<Notification> unread = notificationRepository.findByRecipientEmailAndSeenFalse(email);
        unread.forEach(n -> n.setSeen(true));
        notificationRepository.saveAll(unread);
    }
}
