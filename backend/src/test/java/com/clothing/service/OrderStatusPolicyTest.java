package com.clothing.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

class OrderStatusPolicyTest {

    private final LocalDateTime now = LocalDateTime.now();

    @Test
    @DisplayName("Fulfillment moves one step at a time; terminal and pending-return states are locked")
    void transitions() {
        assertTrue(OrderStatusPolicy.canTransition("PROCESSING", "PACKED"));
        assertTrue(OrderStatusPolicy.canTransition("packed", "shipped"));
        assertTrue(OrderStatusPolicy.canTransition("RETURN_APPROVED", "RETURNED"));
        assertFalse(OrderStatusPolicy.canTransition("PROCESSING", "DELIVERED"));
        assertFalse(OrderStatusPolicy.canTransition("SHIPPED", "CANCELLED"));
        assertFalse(OrderStatusPolicy.canTransition("DELIVERED", "PROCESSING"));
        assertTrue(OrderStatusPolicy.allowedNextStatuses("CANCELLED").isEmpty());
        assertTrue(OrderStatusPolicy.allowedNextStatuses("RETURN_PENDING_APPROVAL").isEmpty());
    }

    @Test
    @DisplayName("Threshold: ≤ ₹5,000 auto, > ₹5,000 admin")
    void threshold() {
        assertFalse(OrderStatusPolicy.requiresAdminApproval(new BigDecimal("5000")));
        assertTrue(OrderStatusPolicy.requiresAdminApproval(new BigDecimal("5000.01")));
        assertFalse(OrderStatusPolicy.requiresAdminApproval(null));
    }

    @Test
    @DisplayName("Return eligibility by stage, window and existing request")
    void eligibility() {
        for (String stage : new String[] {"PROCESSING", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"}) {
            assertNull(OrderStatusPolicy.returnIneligibilityReason(stage, now.minusDays(2), false, now), stage);
        }
        assertNotNull(OrderStatusPolicy.returnIneligibilityReason("CONFIRMED", now, false, now));
        assertNotNull(OrderStatusPolicy.returnIneligibilityReason("CANCELLED", now, false, now));
        assertNotNull(OrderStatusPolicy.returnIneligibilityReason("DELIVERED", now.minusDays(15), false, now));
        assertNotNull(OrderStatusPolicy.returnIneligibilityReason("SHIPPED", now, true, now));
        // In-flight orders are not penalised for slow delivery
        assertNull(OrderStatusPolicy.returnIneligibilityReason("SHIPPED", now.minusDays(20), false, now));
    }

    @Test
    @DisplayName("Approved outcome: pre-shipment → CANCELLED, otherwise RETURN_APPROVED")
    void outcomes() {
        assertEquals("CANCELLED", OrderStatusPolicy.approvedOutcomeFor("PROCESSING"));
        assertEquals("CANCELLED", OrderStatusPolicy.approvedOutcomeFor("PACKED"));
        assertEquals("RETURN_APPROVED", OrderStatusPolicy.approvedOutcomeFor("SHIPPED"));
        assertEquals("RETURN_APPROVED", OrderStatusPolicy.approvedOutcomeFor("DELIVERED"));
    }
}
