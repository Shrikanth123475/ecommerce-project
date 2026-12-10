package com.ecommerce.ecommerce.Repository;

import com.ecommerce.ecommerce.Entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User,Long> {

    // Emails are matched ignoring case (and surrounding spaces), so Foo@Mail.com and foo@mail.com are one account.
    // Older data can hold two rows that differ only by case, so this returns all of them (oldest first).
    @Query("select u from User u where lower(u.email) = lower(trim(:email)) order by u.id")
    List<User> findAllByEmailIgnoreCase(@Param("email") String email);

    // One account for an email: the exact-case match if there is one, otherwise the oldest.
    default Optional<User> findByEmail(String email) {
        if (email == null) return Optional.empty();
        List<User> all = findAllByEmailIgnoreCase(email);
        return all.stream().filter(u -> email.equals(u.getEmail())).findFirst()
                .or(() -> all.stream().findFirst());
    }

    @Query("select count(u) > 0 from User u where lower(u.email) = lower(trim(:email))")
    boolean existsByEmail(@Param("email") String email);

    List<User> findByRoleOrderByIdAsc(String role);
}
