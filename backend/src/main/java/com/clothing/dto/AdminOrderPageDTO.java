package com.clothing.dto;

import java.util.List;
import java.util.Map;

/**
 * One page of admin order search results plus per-status counts for filter badges.
 */
public record AdminOrderPageDTO(
    List<AdminOrderDTO> orders,
    int page,
    int size,
    long totalElements,
    int totalPages,
    Map<String, Long> statusCounts
) {}
