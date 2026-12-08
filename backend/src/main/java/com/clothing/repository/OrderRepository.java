package com.clothing.repository;

import com.clothing.entity.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {
    Optional<Order> findByOrderNumber(String orderNumber);
    Optional<Order> findByTrackingNumber(String trackingNumber);
    Optional<Order> findByOrderNumberAndUserId(String orderNumber, Long userId);
    Optional<Order> findByTrackingNumberAndUserId(String trackingNumber, Long userId);
    Optional<Order> findByReturnTrackingNumber(String returnTrackingNumber);
    Optional<Order> findByRefundReference(String refundReference);
    List<Order> findAllByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Order> findByIdAndUserId(Long id, Long userId);
    List<Order> findAllByCustomerEmailOrderByCreatedAtDesc(String customerEmail);
    List<Order> findAllByOrderByCreatedAtDesc();
    org.springframework.data.domain.Page<Order> findAllByOrderByCreatedAtDesc(org.springframework.data.domain.Pageable pageable);
    long countByUserId(Long userId);

    List<Order> findAllByUserIdAndStatusInOrderByCreatedAtDesc(Long userId, Collection<String> statuses);

    /** Rows of [productId, unitsSold] for non-cancelled orders since {@code since}, best sellers first. */
    @Query("SELECT i.productId, SUM(i.quantity) FROM Order o JOIN o.items i " +
           "WHERE o.createdAt >= :since AND o.status <> 'CANCELLED' AND i.productId IS NOT NULL " +
           "GROUP BY i.productId ORDER BY SUM(i.quantity) DESC")
    List<Object[]> findTopSellingProductIds(@org.springframework.data.repository.query.Param("since") java.time.LocalDateTime since,
                                            org.springframework.data.domain.Pageable pageable);

    /** Product ids from a customer's own non-cancelled orders, most recent first (recommendation signal). */
    @Query("SELECT i.productId FROM Order o JOIN o.items i " +
           "WHERE o.user.id = :userId AND o.status <> 'CANCELLED' AND i.productId IS NOT NULL ORDER BY o.createdAt DESC")
    List<Long> findRecentlyPurchasedProductIds(@org.springframework.data.repository.query.Param("userId") Long userId,
                                               org.springframework.data.domain.Pageable pageable);

    /** Rows of [status, count] across all orders, for admin filter-tab badges. */
    @Query("SELECT o.status, COUNT(o) FROM Order o GROUP BY o.status")
    List<Object[]> countGroupedByStatus();

    @org.springframework.data.jpa.repository.Query("SELECT o FROM Order o WHERE o.user.id = :customerId AND (" +
           "o.status IN ('PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY') " +
           "OR (o.status = 'DELIVERED' AND o.createdAt >= :fourteenDaysAgo) " +
           "OR EXISTS (SELECT rr FROM ReturnRequest rr WHERE rr.order.id = o.id AND rr.customer.id = :customerId AND rr.status IN ('REQUESTED', 'PENDING_APPROVAL', 'APPROVED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'PROCESSING')) " +
           "OR EXISTS (SELECT cr FROM CancellationRequest cr WHERE cr.order.id = o.id AND cr.customer.id = :customerId AND cr.status IN ('REQUESTED', 'PROCESSING'))" +
           ") ORDER BY o.createdAt DESC")
    List<Order> findTrackableOrders(
        @org.springframework.data.repository.query.Param("customerId") Long customerId,
        @org.springframework.data.repository.query.Param("fourteenDaysAgo") java.time.LocalDateTime fourteenDaysAgo
    );

    /** Statuses meaning the customer received the goods (a later return does not undo that). */
    @Query("SELECT COUNT(o) > 0 FROM Order o JOIN o.items i WHERE o.user.id = :userId "
         + "AND o.status IN ('DELIVERED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED') AND i.productId IN :productIds")
    boolean hasReceivedProduct(@Param("userId") Long userId, @Param("productIds") Collection<Long> productIds);

    @Query("SELECT DISTINCT i.productId FROM Order o JOIN o.items i WHERE o.user.id = :userId "
         + "AND o.status IN ('DELIVERED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED') AND i.productId IS NOT NULL")
    List<Long> findReceivedProductIds(@Param("userId") Long userId);

    /** Orders placed in [from, to), with their items, for admin analytics. */
    @Query("SELECT DISTINCT o FROM Order o LEFT JOIN FETCH o.items WHERE o.createdAt >= :from AND o.createdAt < :to")
    List<Order> findPlacedBetweenWithItems(@Param("from") java.time.LocalDateTime from, @Param("to") java.time.LocalDateTime to);

    /** Ids of customers who placed a non-cancelled order before {@code before}. */
    @Query("SELECT DISTINCT o.user.id FROM Order o WHERE o.user IS NOT NULL AND o.createdAt < :before AND o.status <> 'CANCELLED'")
    List<Long> findCustomerIdsWithOrdersBefore(@Param("before") java.time.LocalDateTime before);
}
