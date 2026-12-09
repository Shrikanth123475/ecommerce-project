package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.SellerDTO;
import com.ecommerce.ecommerce.DTO.SellerStatusDTO;
import com.ecommerce.ecommerce.Service.AdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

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
            @RequestBody SellerStatusDTO body) {
        return adminService.setSellerStatus(sellerId, body.getStatus());
    }
}
