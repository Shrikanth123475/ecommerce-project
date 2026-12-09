package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.MerchantOrderResponseDTO;
import com.ecommerce.ecommerce.DTO.OrderResponseDTO;

import java.util.List;

public interface OrderService {

    OrderResponseDTO placeOrder(String email);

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

    /** Merchant only: every customer's orders, newest first. */
    List<MerchantOrderResponseDTO> getAllOrders();

    /** Merchant only: PLACED -> SHIPPED -> DELIVERED, or cancel a PLACED order. */
    MerchantOrderResponseDTO updateStatus(
            Long orderId,
            String status
    );
}
