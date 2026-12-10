package com.ecommerce.ecommerce.DTO;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class OrderResponseDTO {

    private Long orderId;
    // 1, 2, 3... counted separately for each user (orderId is the global database id)
    private Long orderNumber;
    private String email;
    private BigDecimal totalAmount;
    private String status;
    private List<OrderItemResponseDTO> items;
    private LocalDateTime orderDate;
    // One entry per seller involved, so the customer can see who has shipped what.
    private List<ShipmentSummaryDTO> shipments;
    // Where it is delivered (the address chosen at checkout).
    private DeliveryAddressDTO deliveryAddress;
}
