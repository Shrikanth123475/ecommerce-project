package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.SellerDTO;

import java.util.List;

public interface AdminService {

    /** Every seller account (any status), oldest first. */
    List<SellerDTO> getSellers();

    /** Approve or reject a seller. Rejecting an approved seller takes their access away. */
    SellerDTO setSellerStatus(Long sellerId, String status);
}
