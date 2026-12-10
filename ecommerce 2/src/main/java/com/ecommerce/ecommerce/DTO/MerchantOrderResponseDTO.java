package com.ecommerce.ecommerce.DTO;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** An order as the merchant sees it: who bought it, where to ship it, and what it contains. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MerchantOrderResponseDTO {

    private Long orderId;
    private String customerName;
    private String customerEmail;
    private String customerPhone;
    private String shippingAddress;
    private String shippingCity;
    private String shippingPincode;
    private BigDecimal totalAmount;
    // PLACED -> SHIPPED -> DELIVERED, or CANCELLED
    private String status;
    private List<OrderItemResponseDTO> items;
    private LocalDateTime orderDate;
    // Who receives the parcel (may differ from the customer who ordered).
    private String shippingName;
}
