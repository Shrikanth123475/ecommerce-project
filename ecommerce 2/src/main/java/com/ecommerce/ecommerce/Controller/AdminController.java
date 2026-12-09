package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.AuditLogDTO;
import com.ecommerce.ecommerce.DTO.SellerDTO;
import com.ecommerce.ecommerce.DTO.SellerStatusDTO;
import com.ecommerce.ecommerce.Service.AdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

// Admin only (see SecurityConfig).
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/sellers")
    public List<SellerDTO> getSellers() {
        return adminService.getSellers();
    }

    @PutMapping("/sellers/{sellerId}/status")
    public SellerDTO setSellerStatus(
            @PathVariable Long sellerId,
            @RequestBody SellerStatusDTO body,
            Principal principal) {
        return adminService.setSellerStatus(sellerId, body.getStatus(), principal.getName());
    }

    // Recent activity across products, orders and sellers. Optional ?type=PRODUCT|ORDER|SELLER and ?limit=.
    @GetMapping("/audit")
    public List<AuditLogDTO> getAuditLog(
            @RequestParam(required = false) String type,
            @RequestParam(defaultValue = "100") int limit) {
        return adminService.getAuditLog(type, limit);
    }
}
