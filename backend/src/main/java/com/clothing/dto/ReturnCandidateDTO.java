package com.clothing.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * An order shown in the AI concierge "Return Order" flow, with server-computed eligibility.
 */
public record ReturnCandidateDTO(
    Long id,
    String orderNumber,
    String status,
    LocalDateTime orderDate,
    BigDecimal total,
    List<Item> items,
    boolean returnEligible,
    String ineligibleReason,
    boolean requiresAdminApproval,
    String returnStatus,
    String returnReference
) {
    public record Item(Long productId, String name, String imageUrl, Integer quantity, String size) {}
}
