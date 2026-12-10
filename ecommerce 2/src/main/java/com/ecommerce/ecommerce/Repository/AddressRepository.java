package com.ecommerce.ecommerce.Repository;

import com.ecommerce.ecommerce.Entity.Address;
import com.ecommerce.ecommerce.Entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AddressRepository extends JpaRepository<Address, Long> {

    // The default first, then newest first.
    List<Address> findByUserOrderByDefaultAddressDescIdDesc(User user);

    // Looking an address up together with its owner means nobody can use someone else's address id.
    Optional<Address> findByIdAndUser(Long id, User user);

    Optional<Address> findFirstByUserAndDefaultAddressTrue(User user);

    long countByUser(User user);
}
