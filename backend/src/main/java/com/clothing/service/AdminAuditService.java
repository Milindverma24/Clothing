package com.clothing.service;

import com.clothing.entity.AdminAuditLog;
import com.clothing.repository.AdminAuditLogRepository;
import com.clothing.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Writes the admin audit trail. Every non-GET request under /api/admin/** is recorded by
 * {@link com.clothing.config.AdminAuditInterceptor}; controllers can add a readable sentence with
 * {@link #describe(String)} (for example "Order ORD-10293 moved to SHIPPED").
 */
@Service
public class AdminAuditService {

    private static final Logger log = LoggerFactory.getLogger(AdminAuditService.class);
    public static final String SUMMARY_ATTRIBUTE = "nova.audit.summary";

    /** Path after /api/admin/: resource segment, optional id, optional sub-action. */
    private static final Pattern ADMIN_PATH = Pattern.compile("^/api/admin/([a-z0-9-]+)(?:/([^/]+))?(?:/([^/]+))?(?:/([^/]+))?/?$");

    private final AdminAuditLogRepository repository;

    public AdminAuditService(AdminAuditLogRepository repository) {
        this.repository = repository;
    }

    /** Attaches a human-readable description to the current admin request's audit entry. */
    public static void describe(String summary) {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (attrs != null && summary != null) {
            attrs.setAttribute(SUMMARY_ATTRIBUTE, summary, RequestAttributes.SCOPE_REQUEST);
        }
    }

    /** Runs in its own transaction so a failed admin action is still recorded as FAILED. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(HttpServletRequest request, int status, UserPrincipal actor) {
        try {
            String path = request.getRequestURI();
            String method = request.getMethod();
            Classified c = classify(method, path);

            AdminAuditLog entry = new AdminAuditLog();
            if (actor != null) {
                entry.setActorId(actor.getId());
                entry.setActorEmail(actor.getEmail());
                entry.setActorName(actor.getFullName());
                entry.setActorRole(actor.getRole());
            }
            entry.setAction(c.action());
            entry.setResource(c.resource());
            entry.setResourceId(c.resourceId());
            Object summary = request.getAttribute(SUMMARY_ATTRIBUTE);
            entry.setSummary(summary != null ? truncate(summary.toString(), 1000) : null);
            entry.setHttpMethod(method);
            entry.setPath(truncate(path, 255));
            entry.setStatusCode(status);
            entry.setOutcome(status < 400 ? "SUCCESS" : "FAILED");
            entry.setIpAddress(request.getRemoteAddr());
            repository.save(entry);
        } catch (Exception e) {
            // The audit trail must never break the admin action itself.
            log.warn("Could not write admin audit entry: {}", e.getMessage());
        }
    }

    public List<String> resources() {
        return repository.findDistinctResources();
    }

    record Classified(String action, String resource, String resourceId) {}

    /**
     * Maps an admin request to a stable action name such as PRODUCT_UPDATED or ORDER_STATUS_CHANGED.
     */
    static Classified classify(String method, String path) {
        Matcher m = ADMIN_PATH.matcher(path == null ? "" : path);
        if (!m.matches()) {
            return new Classified(method + "_ADMIN_REQUEST", "SYSTEM", null);
        }
        String segment = m.group(1);
        String second = m.group(2);
        String third = m.group(3);
        String fourth = m.group(4);

        String resource = switch (segment) {
            case "products" -> "PRODUCT";
            case "orders" -> "ORDER";
            case "coupons" -> "COUPON";
            case "customers" -> "CUSTOMER";
            case "knowledge-base" -> "KNOWLEDGE_BASE";
            case "ai-conversations" -> "AI_CONVERSATION";
            default -> segment.toUpperCase().replace('-', '_');
        };

        // /knowledge-base/documents/{id}/reindex  and  /ai-conversations/unanswered/{id}
        String id = second;
        String sub = third;
        if ("documents".equals(second) || "unanswered".equals(second)) {
            if ("unanswered".equals(second)) resource = "UNANSWERED_QUESTION";
            id = third;
            sub = fourth;
        }

        String action;
        if (sub != null) {
            String verb = sub.toUpperCase().replace('-', '_');
            action = switch (verb) {
                case "STATUS" -> resource + "_STATUS_CHANGED";
                case "INVENTORY" -> "INVENTORY_UPDATED";
                case "REPLY" -> "AI_CONVERSATION_REPLIED";
                case "REINDEX" -> "KNOWLEDGE_DOCUMENT_REINDEXED";
                case "RETURN" -> "approve".equalsIgnoreCase(fourth) ? "RETURN_APPROVED"
                        : "reject".equalsIgnoreCase(fourth) ? "RETURN_REJECTED" : "RETURN_UPDATED";
                default -> resource + "_" + verb;
            };
        } else {
            String noun = "KNOWLEDGE_BASE".equals(resource) ? "KNOWLEDGE_DOCUMENT" : resource;
            action = switch (method) {
                case "POST" -> noun + ("UNANSWERED_QUESTION".equals(resource) ? "_REVIEWED" : (id == null ? "_CREATED" : "_UPDATED"));
                case "PUT", "PATCH" -> noun + ("UNANSWERED_QUESTION".equals(resource) ? "_REVIEWED" : "_UPDATED");
                case "DELETE" -> noun + "_DELETED";
                default -> noun + "_" + method;
            };
            if ("KNOWLEDGE_BASE".equals(resource) && "POST".equals(method)) {
                action = "KNOWLEDGE_DOCUMENT_UPLOADED";
            }
        }
        return new Classified(action, resource, id);
    }

    private static String truncate(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max - 3) + "...";
    }
}
