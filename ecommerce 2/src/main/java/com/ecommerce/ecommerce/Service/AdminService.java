package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.AuditLogDTO;
import com.ecommerce.ecommerce.DTO.SellerDTO;

import java.util.List;

public interface AdminService {

    /** Every seller account (any status), oldest first. */
    List<SellerDTO> getSellers();

    /** Approve or reject a seller. Rejecting an approved seller takes their access away. */
    SellerDTO setSellerStatus(Long sellerId, String status, String adminEmail);

    /** Recent activity, newest first. type may be null, "PRODUCT", "ORDER" or "SELLER". */
    List<AuditLogDTO> getAuditLog(String type, int limit);
}
