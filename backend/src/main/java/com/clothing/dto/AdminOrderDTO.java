package com.clothing.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Admin view of an order: fulfillment data, line items, valid next statuses and return history.
 */
public record AdminOrderDTO(
    Long id,
    String orderNumber,
    LocalDateTime createdAt,
    String status,
    List<String> allowedNextStatuses,
    boolean returnAwaitingApproval,
    String customerName,
    String customerEmail,
    String customerPhone,
    String shippingAddress,
    String city,
    String state,
    String postalCode,
    String country,
    String paymentMethod,
    String couponCode,
    BigDecimal subtotal,
    BigDecimal discount,
    BigDecimal shipping,
    BigDecimal total,
    String trackingNumber,
    String carrier,
    LocalDateTime estimatedDelivery,
    String orderSource,
    String returnSource,
    String returnStatus,
    BigDecimal refundAmount,
    String refundReference,
    String returnTrackingNumber,
    List<Item> items,
    List<ReturnRecord> returnRequests
) {
    public record Item(
        Long id,
        Long productId,
        String productName,
        String sku,
        String size,
        String color,
        Integer quantity,
        BigDecimal unitPrice,
        BigDecimal finalPrice,
        String imageUrl
    ) {}

    public record ReturnRecord(
        Long id,
        String reference,
        String status,
        String reason,
        String comment,
        String approvalMode,
        String previousOrderStatus,
        String resolution,
        BigDecimal refundAmount,
        String refundStatus,
        String source,
        LocalDateTime requestedAt,
        LocalDateTime resolvedAt,
        Long resolvedBy,
        String adminNote
    ) {}
}
