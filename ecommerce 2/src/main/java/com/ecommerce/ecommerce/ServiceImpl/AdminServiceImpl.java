package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.AuditLogDTO;
import com.ecommerce.ecommerce.DTO.SellerDTO;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.UserRepository;
import com.ecommerce.ecommerce.Service.AdminService;
import com.ecommerce.ecommerce.Service.AuditService;
import com.ecommerce.ecommerce.util.SellerStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AdminServiceImpl implements AdminService {

    private final UserRepository userRepository;
    private final AuditService auditService;

    @Override
    public List<SellerDTO> getSellers() {
        return userRepository.findByRoleOrderByIdAsc("MERCHANT")
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    public SellerDTO setSellerStatus(Long sellerId, String status, String adminEmail) {
        // Only seller accounts can be changed here, so an admin can't touch customers or other admins.
        User seller = userRepository.findById(sellerId)
                .filter(u -> "MERCHANT".equals(u.getRole()))
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Seller not found"));

        String next = status == null ? "" : status.trim().toUpperCase();
        if (!SellerStatus.APPROVED.equals(next) && !SellerStatus.REJECTED.equals(next)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status must be APPROVED or REJECTED");
        }

        seller.setSellerStatus(next);
        SellerDTO result = toDto(userRepository.save(seller));

        auditService.log(adminEmail, "SELLER_" + next, "SELLER", seller.getId(),
                (seller.getStoreName() != null ? seller.getStoreName() : seller.getName()) + " (" + seller.getEmail() + ")");
        return result;
    }

    @Override
    public List<AuditLogDTO> getAuditLog(String type, int limit) {
        return auditService.latest(type, limit);
    }

    private SellerDTO toDto(User user) {
        return new SellerDTO(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getPhone(),
                user.getStoreName(),
                user.getCity(),
                SellerStatus.effective(user)
        );
    }
}
