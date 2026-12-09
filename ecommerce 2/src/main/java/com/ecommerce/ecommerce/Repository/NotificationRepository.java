package com.ecommerce.ecommerce.Repository;

import com.ecommerce.ecommerce.Entity.Notification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByRecipientEmailOrderByIdDesc(String email, Pageable pageable);

    long countByRecipientEmailAndSeenFalse(String email);

    List<Notification> findByRecipientEmailAndSeenFalse(String email);
}
