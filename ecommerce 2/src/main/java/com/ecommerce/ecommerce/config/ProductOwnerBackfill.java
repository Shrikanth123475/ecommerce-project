package com.ecommerce.ecommerce.config;

import com.ecommerce.ecommerce.Entity.Product;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.ProductRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Products created before ownership existed have no owner. Hand them to the configured merchant
 * (merchant.email) so somebody can still manage them. Runs once the app is fully started, i.e. after
 * MerchantSeeder has created that account and DataSeeder has finished.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ProductOwnerBackfill {

    private final ProductRepository productRepository;
    private final UserRepository userRepository;

    @Value("${merchant.email:}")
    private String merchantEmail;

    @Order(1) // before ShipmentBackfill, which groups old order items by product owner
    @EventListener(ApplicationReadyEvent.class)
    public void assignUnownedProducts() {
        if (merchantEmail.isBlank()) {
            return;
        }
        User merchant = userRepository.findByEmail(merchantEmail).orElse(null);
        if (merchant == null || !"MERCHANT".equals(merchant.getRole())) {
            return;
        }
        List<Product> unowned = productRepository.findByOwnerIsNull();
        if (unowned.isEmpty()) {
            return;
        }
        unowned.forEach(p -> p.setOwner(merchant));
        productRepository.saveAll(unowned);
        log.info("ProductOwnerBackfill: gave {} products to {}", unowned.size(), merchantEmail);
    }
}
