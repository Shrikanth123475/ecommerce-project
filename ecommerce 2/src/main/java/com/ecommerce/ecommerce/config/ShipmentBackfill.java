package com.ecommerce.ecommerce.config;

import com.ecommerce.ecommerce.Entity.Order;
import com.ecommerce.ecommerce.Entity.OrderItem;
import com.ecommerce.ecommerce.Entity.Shipment;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.OrderRepository;
import com.ecommerce.ecommerce.Repository.ShipmentRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Orders placed before shipments existed have none. Give each one a shipment per seller (grouping its
 * items by product owner) with the order's own status, so merchants see them exactly as before.
 * Orders with no items at all go to the configured merchant (merchant.email) so they don't vanish.
 * Runs after ProductOwnerBackfill and does nothing once every order has shipments.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ShipmentBackfill {

    private final OrderRepository orderRepository;
    private final ShipmentRepository shipmentRepository;
    private final UserRepository userRepository;

    @Value("${merchant.email:}")
    private String merchantEmail;

    @org.springframework.core.annotation.Order(2) // after ProductOwnerBackfill (order 1)
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void createMissingShipments() {
        User fallbackSeller = merchantEmail.isBlank() ? null : userRepository.findByEmail(merchantEmail).orElse(null);
        int created = 0;

        for (Order order : orderRepository.findAll()) {
            if (order.getShipments() != null && !order.getShipments().isEmpty()) {
                continue;
            }

            Map<Long, Shipment> bySeller = new LinkedHashMap<>();
            List<OrderItem> items = order.getOrderItems() == null ? List.of() : order.getOrderItems();
            for (OrderItem item : items) {
                final User seller = item.getProduct() == null ? null : item.getProduct().getOwner();
                Shipment shipment = bySeller.computeIfAbsent(
                        seller == null ? 0L : seller.getId(),
                        key -> Shipment.builder().order(order).seller(seller).status(order.getStatus()).build());
                item.setShipment(shipment);
                shipment.getItems().add(item);
            }
            if (bySeller.isEmpty()) {
                bySeller.put(0L, Shipment.builder().order(order).seller(fallbackSeller).status(order.getStatus()).build());
            }

            // Save the shipments themselves first: the order is already stored, so saving it would only merge
            // copies and leave the items pointing at unsaved originals.
            order.setShipments(new ArrayList<>(shipmentRepository.saveAll(bySeller.values())));
            created++;
        }

        if (created > 0) {
            log.info("ShipmentBackfill: created shipments for {} existing orders", created);
        }
    }
}
