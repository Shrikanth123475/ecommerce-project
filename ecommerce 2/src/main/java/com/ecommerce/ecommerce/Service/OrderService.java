package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.MerchantOrderResponseDTO;
import com.ecommerce.ecommerce.DTO.OrderResponseDTO;

import java.util.List;

public interface OrderService {

    /** addressId = a saved address of this customer; null = use the default one. */
    OrderResponseDTO placeOrder(String email, Long addressId);

    OrderResponseDTO getOrderById(
            Long orderId,
            String email
    );

    List<OrderResponseDTO> getOrdersByUser(
            String email
    );

    OrderResponseDTO cancelOrder(
            Long orderId,
            String email
    );

    /** Merchant only: this merchant's part of every order (their items only), newest first. */
    List<MerchantOrderResponseDTO> getOrdersForMerchant(String merchantEmail);

    /** Merchant only: move this merchant's part of an order PLACED -> SHIPPED -> DELIVERED, or cancel it. */
    MerchantOrderResponseDTO updateStatus(
            Long orderId,
            String status,
            String merchantEmail
    );
}
