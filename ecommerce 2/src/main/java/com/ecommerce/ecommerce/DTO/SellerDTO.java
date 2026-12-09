package com.ecommerce.ecommerce.DTO;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** A seller as the admin sees them in the approval list. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SellerDTO {

    private Long id;
    private String name;
    private String email;
    private String phone;
    private String storeName;
    private String city;
    // PENDING, APPROVED or REJECTED
    private String status;
}
