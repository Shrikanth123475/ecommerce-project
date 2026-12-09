package com.ecommerce.ecommerce.config;

import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates (or promotes) the admin account named in application.properties:
 *   admin.email=...   admin.password=...
 * The admin approves seller applications. Like merchants, nobody can become an admin through the API:
 * the role can only be given here. If the properties are not set, nothing happens.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AdminSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${admin.email:}")
    private String email;

    @Value("${admin.password:}")
    private String password;

    @Override
    public void run(String... args) {
        if (email.isBlank()) {
            return;
        }
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            if (password.isBlank()) {
                log.warn("AdminSeeder: admin.email is set but admin.password is empty - skipped");
                return;
            }
            user = new User();
            user.setName("Admin");
            user.setEmail(email);
            user.setPassword(passwordEncoder.encode(password));
            user.setRole("ADMIN");
            userRepository.save(user);
            log.info("AdminSeeder: created admin account {}", email);
        } else if (!"ADMIN".equals(user.getRole())) {
            user.setRole("ADMIN");
            userRepository.save(user);
            log.info("AdminSeeder: {} is now an admin", email);
        }
    }
}
