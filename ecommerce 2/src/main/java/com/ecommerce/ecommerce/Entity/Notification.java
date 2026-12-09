package com.ecommerce.ecommerce.Entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** An in-app message for one user (e.g. a seller's "new order", a customer's "order shipped"). */
@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "recipient_id")
    private User recipient;

    // NEW_ORDER, ORDER_UPDATE or ORDER_CANCELLED
    private String type;

    private String title;

    @Column(length = 500)
    private String message;

    // The order this is about, so the app can open it.
    private Long orderId;

    private Boolean seen;

    private LocalDateTime createdAt;
}
