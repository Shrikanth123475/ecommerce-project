package com.ecommerce.ecommerce.DTO;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** What a customer sees of one seller's part of their order. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ShipmentSummaryDTO {

    private String sellerName;
    private String status;
    private int itemCount;
}
