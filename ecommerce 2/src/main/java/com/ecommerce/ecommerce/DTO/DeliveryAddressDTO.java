package com.ecommerce.ecommerce.DTO;

/** Where one order is delivered: a copy taken when the order was placed. */
public record DeliveryAddressDTO(
        String name,
        String phone,
        String address,
        String city,
        String pincode) {}
