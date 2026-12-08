package com.clothing.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class AdminAuditServiceTest {

    private static void assertAction(String method, String path, String action, String resource, String id) {
        AdminAuditService.Classified c = AdminAuditService.classify(method, path);
        assertEquals(action, c.action(), path);
        assertEquals(resource, c.resource(), path);
        assertEquals(id, c.resourceId(), path);
    }

    @Test
    @DisplayName("admin requests map to stable audit actions")
    void classifiesAdminRequests() {
        assertAction("POST", "/api/admin/products", "PRODUCT_CREATED", "PRODUCT", null);
        assertAction("PUT", "/api/admin/products/12", "PRODUCT_UPDATED", "PRODUCT", "12");
        assertAction("DELETE", "/api/admin/products/12", "PRODUCT_DELETED", "PRODUCT", "12");
        assertAction("PATCH", "/api/admin/products/12/inventory", "INVENTORY_UPDATED", "PRODUCT", "12");
        assertAction("PATCH", "/api/admin/orders/ORD-1/status", "ORDER_STATUS_CHANGED", "ORDER", "ORD-1");
        assertAction("POST", "/api/admin/orders/5/return/approve", "RETURN_APPROVED", "ORDER", "5");
        assertAction("POST", "/api/admin/orders/5/return/reject", "RETURN_REJECTED", "ORDER", "5");
        assertAction("POST", "/api/admin/coupons", "COUPON_CREATED", "COUPON", null);
        assertAction("PATCH", "/api/admin/customers/3/status", "CUSTOMER_STATUS_CHANGED", "CUSTOMER", "3");
        assertAction("POST", "/api/admin/knowledge-base/documents", "KNOWLEDGE_DOCUMENT_UPLOADED", "KNOWLEDGE_BASE", null);
        assertAction("POST", "/api/admin/knowledge-base/documents/4/reindex", "KNOWLEDGE_DOCUMENT_REINDEXED", "KNOWLEDGE_BASE", "4");
        assertAction("DELETE", "/api/admin/knowledge-base/documents/4", "KNOWLEDGE_DOCUMENT_DELETED", "KNOWLEDGE_BASE", "4");
        assertAction("POST", "/api/admin/ai-conversations/9/reply", "AI_CONVERSATION_REPLIED", "AI_CONVERSATION", "9");
        assertAction("PATCH", "/api/admin/ai-conversations/9/status", "AI_CONVERSATION_STATUS_CHANGED", "AI_CONVERSATION", "9");
        assertAction("PATCH", "/api/admin/ai-conversations/unanswered/31", "UNANSWERED_QUESTION_REVIEWED", "UNANSWERED_QUESTION", "31");
    }

    @Test
    @DisplayName("unknown paths are still recorded")
    void unknownPath() {
        AdminAuditService.Classified c = AdminAuditService.classify("POST", "/somewhere/else");
        assertEquals("SYSTEM", c.resource());
        assertNull(c.resourceId());
    }
}
