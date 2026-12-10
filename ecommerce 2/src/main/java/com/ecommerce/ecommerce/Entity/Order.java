package com.ecommerce.ecommerce.Entity;


import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name="orders")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private BigDecimal totalAmount;
    private String status;

    @ManyToOne
    @JoinColumn(name="user_id")
    private User user;

    @OneToMany(mappedBy = "order",cascade = CascadeType.ALL)
    private List<OrderItem> orderItems;

    private LocalDateTime orderDate;

    // Where this order is delivered: a copy of the chosen address taken when the order was placed, so
    // editing or deleting a saved address later never changes an order that already exists.
    // Orders from before address books have none (they fall back to the customer's profile).
    @Column(length = 100)
    private String shipName;
    @Column(length = 15)
    private String shipPhone;
    @Column(length = 500)
    private String shipAddress;
    @Column(length = 100)
    private String shipCity;
    @Column(length = 10)
    private String shipPincode;

    // One per seller involved in this order (see Shipment). Order.status is derived from them.
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    private List<Shipment> shipments;



}
