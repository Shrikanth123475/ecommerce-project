package com.ecommerce.ecommerce.Entity;


import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import lombok.*;
import java.util.List;

@Entity
@Table(name="users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false)
    private String name;

    @Column(nullable = false , unique = true)
    private String email;

    private String password;

    private String address;

    private String phone;
    private String gender;
    private String dateOfBirth;
    private String city;
    private String pincode;

    // "MERCHANT" can manage products, "ADMIN" approves sellers; anything else (including null) is a customer.
    private String role;

    // Sellers only: the shop name shown to the admin, and PENDING / APPROVED / REJECTED (see SellerStatus).
    private String storeName;
    private String sellerStatus;

    @OneToOne(mappedBy = "user",
            cascade = CascadeType.ALL,
            orphanRemoval = true)
    @JsonManagedReference
    private Cart cart;
    @OneToMany(
            mappedBy = "user",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    private List<Order> orders;


}
