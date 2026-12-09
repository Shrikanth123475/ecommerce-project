package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.AuditLogDTO;

import java.util.List;

public interface AuditService {

    /** Adds a line to the activity trail. Joins the caller's transaction when there is one. */
    void log(String actor, String action, String entityType, Long entityId, String details);

    /** Newest first. entityType may be null (everything), "PRODUCT", "ORDER" or "SELLER". */
    List<AuditLogDTO> latest(String entityType, int limit);
}
