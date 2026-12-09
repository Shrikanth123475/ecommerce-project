package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.AuditLogDTO;
import com.ecommerce.ecommerce.Entity.AuditLog;
import com.ecommerce.ecommerce.Repository.AuditLogRepository;
import com.ecommerce.ecommerce.Service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditServiceImpl implements AuditService {

    private final AuditLogRepository auditLogRepository;

    @Transactional
    @Override
    public void log(String actor, String action, String entityType, Long entityId, String details) {
        String text = details == null ? null : (details.length() > 500 ? details.substring(0, 497) + "..." : details);
        auditLogRepository.save(AuditLog.builder()
                .createdAt(LocalDateTime.now())
                .actor(actor)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(text)
                .build());
    }

    @Override
    public List<AuditLogDTO> latest(String entityType, int limit) {
        // Keep the page small: the admin screen only needs the recent activity.
        PageRequest page = PageRequest.of(0, Math.max(1, Math.min(limit, 500)));
        List<AuditLog> rows = entityType == null || entityType.isBlank()
                ? auditLogRepository.findAllByOrderByIdDesc(page)
                : auditLogRepository.findByEntityTypeOrderByIdDesc(entityType.trim().toUpperCase(), page);
        return rows.stream()
                .map(r -> new AuditLogDTO(r.getId(), r.getCreatedAt(), r.getActor(), r.getAction(),
                        r.getEntityType(), r.getEntityId(), r.getDetails()))
                .toList();
    }
}
