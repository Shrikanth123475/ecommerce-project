package com.ecommerce.ecommerce.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** One saved delivery address in a customer's address book. */
@Entity
@Table(name = "addresses")
@Getter
@Setter
@NoArgsConstructor
public class Address {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    /** Home, Work or Other. */
    @Column(length = 20)
    private String label;

    /** Who receives the parcel (can differ from the account holder). */
    @Column(length = 100)
    private String fullName;

    @Column(length = 15)
    private String phone;

    /** House number, building, street and area. */
    @Column(length = 500)
    private String line;

    @Column(length = 100)
    private String city;

    @Column(length = 10)
    private String pincode;

    /** The address pre-selected at checkout. Each customer has at most one. */
    @Column(name = "is_default")
    private boolean defaultAddress;

    private LocalDateTime createdAt;
}
