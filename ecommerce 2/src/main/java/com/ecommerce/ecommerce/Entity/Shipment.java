package com.ecommerce.ecommerce.Entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

/**
 * The part of one customer order that one seller has to fulfil. A cart with products from two
 * merchants becomes one Order with two Shipments, and each merchant ships (or cancels) only their own.
 */
@Entity
@Table(name = "shipments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Shipment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "order_id")
    private Order order;

    // Null only for products that nobody owns.
    @ManyToOne
    @JoinColumn(name = "seller_id")
    private User seller;

    // PLACED -> SHIPPED -> DELIVERED, or CANCELLED
    private String status;

    @OneToMany(mappedBy = "shipment")
    @Builder.Default
    private List<OrderItem> items = new ArrayList<>();
}
