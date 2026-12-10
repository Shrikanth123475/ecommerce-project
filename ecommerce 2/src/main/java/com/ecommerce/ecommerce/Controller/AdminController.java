package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.AnalyticsDTO;
import com.ecommerce.ecommerce.DTO.AuditLogDTO;
import com.ecommerce.ecommerce.DTO.SellerDTO;
import com.ecommerce.ecommerce.DTO.SellerStatusDTO;
import com.ecommerce.ecommerce.Service.AdminService;
import com.ecommerce.ecommerce.ServiceImpl.AnalyticsServiceImpl;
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
    private final AnalyticsServiceImpl analyticsService;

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

    // Dashboard numbers for the last ?days= days (7 to 365, default 30), plus monthly trends.
    @GetMapping("/analytics")
    public AnalyticsDTO getAnalytics(@RequestParam(defaultValue = "30") int days) {
        return analyticsService.build(days);
    }
}
