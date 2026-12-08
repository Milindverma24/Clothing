package com.clothing.config;

import com.clothing.security.UserPrincipal;
import com.clothing.service.AdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Records every admin change (any non-GET request under /api/admin/**) in the audit trail,
 * including the ones that fail, so nothing sensitive happens without a record.
 */
@Configuration
public class AdminAuditInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    private final AdminAuditService auditService;

    public AdminAuditInterceptor(AdminAuditService auditService) {
        this.auditService = auditService;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/admin/**");
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        String method = request.getMethod();
        if ("GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method)) {
            return;
        }
        UserPrincipal actor = null;
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserPrincipal principal) {
            actor = principal;
        }
        int status = ex != null && response.getStatus() < 400 ? 500 : response.getStatus();
        auditService.record(request, status, actor);
    }
}
