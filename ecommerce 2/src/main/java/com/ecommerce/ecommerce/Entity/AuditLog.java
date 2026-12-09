package com.ecommerce.ecommerce.Entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One line in the activity trail: who did what, to which record, and when. */
@Entity
@Table(name = "audit_log")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDateTime createdAt;

    // Email of the person who did it.
    private String actor;

    // e.g. PRODUCT_CREATED, ORDER_STATUS_CHANGED, SELLER_APPROVED
    private String action;

    // PRODUCT, ORDER or SELLER, with the record's id.
    private String entityType;
    private Long entityId;

    @Column(length = 500)
    private String details;
}
