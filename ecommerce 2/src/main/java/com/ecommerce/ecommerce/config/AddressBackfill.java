package com.ecommerce.ecommerce.config;

import com.ecommerce.ecommerce.Entity.Address;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.AddressRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Customers who saved an address on their profile before the address book existed get it as their
 * first (default) saved address, so checkout keeps working and they can see it in the list.
 * Does nothing for a customer who already has any saved address.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AddressBackfill {

    private final UserRepository userRepository;
    private final AddressRepository addressRepository;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void run() {
        int created = 0;
        for (User user : userRepository.findAll()) {
            if ("MERCHANT".equals(user.getRole()) || "ADMIN".equals(user.getRole())) continue;
            if (user.getAddress() == null || user.getAddress().isBlank()) continue;
            if (addressRepository.countByUser(user) > 0) continue;

            Address a = new Address();
            a.setUser(user);
            a.setLabel("Home");
            a.setFullName(user.getName());
            a.setPhone(user.getPhone());
            a.setLine(user.getAddress().trim());
            a.setCity(user.getCity());
            a.setPincode(user.getPincode());
            a.setDefaultAddress(true);
            a.setCreatedAt(LocalDateTime.now());
            addressRepository.save(a);
            created++;
        }
        if (created > 0) log.info("AddressBackfill: created {} saved address(es) from profiles", created);
    }
}
