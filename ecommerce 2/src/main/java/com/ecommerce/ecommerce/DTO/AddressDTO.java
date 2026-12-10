package com.ecommerce.ecommerce.DTO;

/** A saved address, as sent to and from the app. */
public record AddressDTO(
        Long id,
        String label,
        String fullName,
        String phone,
        String line,
        String city,
        String pincode,
        Boolean isDefault) {}
