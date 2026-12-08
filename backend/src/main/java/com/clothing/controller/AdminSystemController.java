package com.clothing.controller;

import com.clothing.dto.AdminAnalyticsDTO;
import com.clothing.dto.ApiResponse;
import com.clothing.entity.AdminAuditLog;
import com.clothing.entity.SecurityAuditLog;
import com.clothing.entity.User;
import com.clothing.repository.AdminAuditLogRepository;
import com.clothing.repository.SecurityAuditLogRepository;
import com.clothing.repository.UserRepository;
import com.clothing.service.AdminAnalyticsService;
import com.clothing.service.AdminAuditService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The admin "System" section: store analytics and the audit trail.
 * Protected by the /api/admin/** ADMIN rule in SecurityConfig.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminSystemController {

    private final AdminAnalyticsService analyticsService;
    private final AdminAuditLogRepository auditLogRepository;
    private final AdminAuditService auditService;
    private final SecurityAuditLogRepository securityAuditLogRepository;
    private final UserRepository userRepository;

    public AdminSystemController(
            AdminAnalyticsService analyticsService,
            AdminAuditLogRepository auditLogRepository,
            AdminAuditService auditService,
            SecurityAuditLogRepository securityAuditLogRepository,
            UserRepository userRepository) {
        this.analyticsService = analyticsService;
        this.auditLogRepository = auditLogRepository;
        this.auditService = auditService;
        this.securityAuditLogRepository = securityAuditLogRepository;
        this.userRepository = userRepository;
    }

    /** GET /api/admin/analytics?range=today|7d|30d|90d|year|all */
    @GetMapping("/analytics")
    public ResponseEntity<ApiResponse<AdminAnalyticsDTO>> analytics(@RequestParam(defaultValue = "30d") String range) {
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.analytics(range)));
    }

    /** GET /api/admin/audit-logs?search=&resource=&outcome=&days=&page=&size= */
    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<Map<String, Object>>> auditLogs(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String resource,
            @RequestParam(required = false) String outcome,
            @RequestParam(required = false) Integer days,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {

        LocalDateTime since = days != null && days > 0 ? LocalDate.now().minusDays(days - 1L).atStartOfDay() : null;
        Page<AdminAuditLog> result = auditLogRepository.search(
                blankToNull(resource),
                blankToNull(outcome),
                since,
                blankToNull(search),
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by("createdAt").descending()));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("content", result.getContent());
        body.put("page", result.getNumber());
        body.put("size", result.getSize());
        body.put("totalElements", result.getTotalElements());
        body.put("totalPages", result.getTotalPages());
        body.put("resources", auditService.resources());
        return ResponseEntity.ok(ApiResponse.ok(body));
    }

    /** Sign-ins, registrations and password changes. GET /api/admin/audit-logs/security */
    @GetMapping("/audit-logs/security")
    public ResponseEntity<ApiResponse<Map<String, Object>>> securityEvents(
            @RequestParam(required = false) String action,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {

        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));
        Page<SecurityAuditLog> result = (action == null || action.isBlank())
                ? securityAuditLogRepository.findAllByOrderByCreatedAtDesc(pageable)
                : securityAuditLogRepository.findAllByActionOrderByCreatedAtDesc(action.trim().toUpperCase(), pageable);

        Set<Long> userIds = result.getContent().stream().map(SecurityAuditLog::getUserId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, User> users = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<Map<String, Object>> rows = result.getContent().stream().map(e -> {
            Map<String, Object> row = new LinkedHashMap<>();
            User u = e.getUserId() != null ? users.get(e.getUserId()) : null;
            row.put("id", e.getId());
            row.put("userId", e.getUserId());
            row.put("userEmail", u != null ? u.getEmail() : null);
            row.put("userName", u != null ? u.getFullName() : null);
            row.put("userRole", u != null ? u.getRole() : null);
            row.put("action", e.getAction());
            row.put("details", e.getDetails());
            row.put("ipAddress", e.getIpAddress());
            row.put("createdAt", e.getCreatedAt());
            return row;
        }).toList();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("content", rows);
        body.put("page", result.getNumber());
        body.put("totalElements", result.getTotalElements());
        body.put("totalPages", result.getTotalPages());
        return ResponseEntity.ok(ApiResponse.ok(body));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() || "ALL".equalsIgnoreCase(s) ? null : s.trim();
    }
}
