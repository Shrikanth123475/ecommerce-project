package com.ecommerce.ecommerce.Repository;

import com.ecommerce.ecommerce.Entity.Shipment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ShipmentRepository extends JpaRepository<Shipment, Long> {

    // A seller's shipments, newest order first.
    List<Shipment> findBySellerEmailOrderByOrderIdDesc(String email);

    // At most one shipment per seller per order.
    Optional<Shipment> findByOrderIdAndSellerEmail(Long orderId, String email);
}
