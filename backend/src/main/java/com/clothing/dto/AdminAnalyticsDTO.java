package com.clothing.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Store performance for one period, calculated from orders and accounts in the database.
 * Figures that the platform does not measure (such as visits or conversion rate) are left out
 * rather than estimated.
 */
public record AdminAnalyticsDTO(
        String range,
        LocalDateTime from,
        LocalDateTime to,
        String bucket,
        Kpis kpis,
        Kpis previous,
        List<SeriesPoint> series,
        List<CountRow> ordersByStatus,
        List<ProductRow> topProducts,
        List<CategoryRow> topCategories,
        List<CouponRow> couponUsage,
        Returns returns
) {
    public record Kpis(
            BigDecimal revenue,
            long orders,
            BigDecimal averageOrderValue,
            long unitsSold,
            long newCustomers,
            long returningCustomers,
            long payingCustomers,
            long cancelledOrders,
            BigDecimal discountsGiven,
            long assistantOrders
    ) {}

    public record SeriesPoint(String label, LocalDateTime start, BigDecimal revenue, long orders) {}

    public record CountRow(String key, long count) {}

    public record ProductRow(Long productId, String name, String imageUrl, long units, BigDecimal revenue) {}

    public record CategoryRow(String name, long units, BigDecimal revenue) {}

    public record CouponRow(String code, long orders, BigDecimal discount) {}

    public record Returns(long requested, long awaitingApproval, long refunded, BigDecimal refundedAmount) {}
}
