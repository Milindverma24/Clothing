package com.clothing.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Single source of truth for order status vocabulary, valid fulfillment transitions,
 * return eligibility and the return auto-approval threshold.
 *
 * Every return entry point (AI concierge, account portal, admin) evaluates the same rules here.
 */
public final class OrderStatusPolicy {

    private OrderStatusPolicy() {}

    /** Orders whose authoritative total is at or below this amount are auto-approved for return. */
    public static final BigDecimal AUTO_APPROVAL_LIMIT = new BigDecimal("5000.00");

    /** Delivered orders can be returned within this many days of the order date. */
    public static final int RETURN_WINDOW_DAYS = 14;

    // Fulfillment statuses
    public static final String PENDING = "PENDING";
    public static final String CONFIRMED = "CONFIRMED";
    public static final String PROCESSING = "PROCESSING";
    public static final String PACKED = "PACKED";
    public static final String SHIPPED = "SHIPPED";
    public static final String OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY";
    public static final String DELIVERED = "DELIVERED";
    public static final String CANCELLED = "CANCELLED";

    // Return statuses (order level)
    /** Legacy status written by the pre-threshold return flow. */
    public static final String RETURN_REQUESTED = "RETURN_REQUESTED";
    public static final String RETURN_PENDING_APPROVAL = "RETURN_PENDING_APPROVAL";
    public static final String RETURN_APPROVED = "RETURN_APPROVED";
    public static final String RETURNED = "RETURNED";
    public static final String REFUNDED = "REFUNDED";

    // Return request record statuses
    public static final String REQUEST_PENDING_APPROVAL = "PENDING_APPROVAL";
    public static final String REQUEST_APPROVED = "APPROVED";
    public static final String REQUEST_REJECTED = "REJECTED";
    /** Legacy return request status that still awaits a decision. */
    public static final String REQUEST_LEGACY_REQUESTED = "REQUESTED";

    /** Stages from which a customer may request a return. */
    public static final Set<String> RETURNABLE_STAGES = Set.of(PROCESSING, PACKED, SHIPPED, OUT_FOR_DELIVERY, DELIVERED);

    /** Stages where the goods are still in the warehouse, so an approved return is a cancellation. */
    public static final Set<String> PRE_SHIPMENT_STAGES = Set.of(PROCESSING, PACKED);

    /** Order statuses that mean a return is in flight. */
    public static final Set<String> RETURN_IN_PROGRESS = Set.of(RETURN_REQUESTED, RETURN_PENDING_APPROVAL, RETURN_APPROVED);

    /** Return request statuses that still need an admin decision. */
    public static final Set<String> AWAITING_DECISION = Set.of(REQUEST_PENDING_APPROVAL, REQUEST_LEGACY_REQUESTED);

    /**
     * Valid manual (admin) fulfillment transitions. Return decisions are not here:
     * RETURN_PENDING_APPROVAL only moves through approve/reject.
     */
    private static final Map<String, List<String>> TRANSITIONS = Map.ofEntries(
        Map.entry(PENDING, List.of(CONFIRMED, CANCELLED)),
        Map.entry(CONFIRMED, List.of(PROCESSING, CANCELLED)),
        Map.entry(PROCESSING, List.of(PACKED, CANCELLED)),
        Map.entry(PACKED, List.of(SHIPPED, CANCELLED)),
        Map.entry(SHIPPED, List.of(OUT_FOR_DELIVERY, DELIVERED)),
        Map.entry(OUT_FOR_DELIVERY, List.of(DELIVERED)),
        Map.entry(RETURN_APPROVED, List.of(RETURNED)),
        Map.entry(RETURNED, List.of(REFUNDED))
    );

    public static String normalize(String status) {
        return status == null ? "" : status.trim().toUpperCase();
    }

    public static List<String> allowedNextStatuses(String current) {
        return TRANSITIONS.getOrDefault(normalize(current), List.of());
    }

    public static boolean canTransition(String from, String to) {
        return allowedNextStatuses(from).contains(normalize(to));
    }

    public static boolean isWithinReturnWindow(LocalDateTime orderDate, LocalDateTime now) {
        if (orderDate == null) return true;
        return !now.isAfter(orderDate.plusDays(RETURN_WINDOW_DAYS));
    }

    public static boolean requiresAdminApproval(BigDecimal authoritativeTotal) {
        BigDecimal total = authoritativeTotal != null ? authoritativeTotal : BigDecimal.ZERO;
        return total.compareTo(AUTO_APPROVAL_LIMIT) > 0;
    }

    /** What an approved return does to the order, given the stage it was requested from. */
    public static String approvedOutcomeFor(String stageAtRequest) {
        return PRE_SHIPMENT_STAGES.contains(normalize(stageAtRequest)) ? CANCELLED : RETURN_APPROVED;
    }

    /**
     * Returns null when the order may be returned, otherwise a customer-facing explanation.
     */
    public static String returnIneligibilityReason(String status, LocalDateTime orderDate,
                                                   boolean hasExistingReturn, LocalDateTime now) {
        String st = normalize(status);
        if (hasExistingReturn || RETURN_IN_PROGRESS.contains(st) || RETURNED.equals(st) || REFUNDED.equals(st)) {
            return "A return has already been requested for this order.";
        }
        if (CANCELLED.equals(st)) {
            return "This order was cancelled, so there is nothing to return.";
        }
        if (PENDING.equals(st) || CONFIRMED.equals(st)) {
            return "This order hasn't started processing yet. You can cancel it instead.";
        }
        if (!RETURNABLE_STAGES.contains(st)) {
            return "This order isn't eligible for a return.";
        }
        if (DELIVERED.equals(st) && !isWithinReturnWindow(orderDate, now)) {
            return "Returns are accepted within " + RETURN_WINDOW_DAYS + " days of purchase, and this order is outside that window.";
        }
        return null;
    }
}
