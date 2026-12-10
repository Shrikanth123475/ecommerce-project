package com.ecommerce.ecommerce.DTO;

/** Optional body of POST /api/orders/place. No addressId means "use my default address". */
public record PlaceOrderDTO(Long addressId) {}
