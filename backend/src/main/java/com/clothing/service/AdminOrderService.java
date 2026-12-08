package com.clothing.service;

import com.clothing.dto.AdminOrderDTO;
import com.clothing.dto.AdminOrderPageDTO;
import com.clothing.entity.Order;
import com.clothing.entity.ReturnRequest;
import com.clothing.entity.UserNotification;
import com.clothing.exception.ConflictException;
import com.clothing.exception.ResourceNotFoundException;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ReturnRequestRepository;
import com.clothing.repository.UserNotificationRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

import static com.clothing.service.OrderStatusPolicy.*;

/**
 * Admin order management: search, validated fulfillment transitions and return decisions.
 */
@Service
public class AdminOrderService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_QUERY_LENGTH = 100;

    private final OrderRepository orderRepository;
    private final ReturnRequestRepository returnRequestRepository;
    private final ReturnWorkflowService returnWorkflowService;
    private final InventoryService inventoryService;
    private final OrderAuditService auditService;
    private final UserNotificationRepository notificationRepository;
    private final EntityManager entityManager;

    public AdminOrderService(
        OrderRepository orderRepository,
        ReturnRequestRepository returnRequestRepository,
        ReturnWorkflowService returnWorkflowService,
        InventoryService inventoryService,
        OrderAuditService auditService,
        UserNotificationRepository notificationRepository,
        EntityManager entityManager
    ) {
        this.orderRepository = orderRepository;
        this.returnRequestRepository = returnRequestRepository;
        this.returnWorkflowService = returnWorkflowService;
        this.inventoryService = inventoryService;
        this.auditService = auditService;
        this.notificationRepository = notificationRepository;
        this.entityManager = entityManager;
    }

    @Transactional(readOnly = true)
    public AdminOrderPageDTO search(String query, List<String> statuses, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);
        PageRequest pageable = PageRequest.of(safePage, safeSize,
            Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));

        Page<Order> result = orderRepository.findAll(buildSpecification(query, statuses), pageable);
        Map<Long, List<ReturnRequest>> returns = returnsByOrder(result.getContent());
        List<AdminOrderDTO> orders = result.getContent().stream()
            .map(o -> toDto(o, returns.getOrDefault(o.getId(), List.of())))
            .toList();

        return new AdminOrderPageDTO(orders, safePage, safeSize, result.getTotalElements(), result.getTotalPages(), statusCounts());
    }

    @Transactional(readOnly = true)
    public AdminOrderDTO getOrder(String orderRef) {
        Order order = findOrder(orderRef);
        return toDto(order, returnRequestRepository.findAllByOrderIdOrderByCreatedAtDesc(order.getId()));
    }

    /**
     * Moves an order along its fulfillment path. Only transitions in {@link OrderStatusPolicy} are allowed;
     * orders with a return awaiting a decision must be approved or rejected first.
     */
    @Transactional
    public AdminOrderDTO updateStatus(String orderRef, String requestedStatus, Long adminId) {
        Order order = findOrder(orderRef);
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);

        String current = normalize(order.getStatus());
        String target = normalize(requestedStatus);
        List<ReturnRequest> returns = returnRequestRepository.findAllByOrderIdOrderByCreatedAtDesc(order.getId());

        if (current.equals(target)) {
            return toDto(order, returns);
        }
        if (isAwaitingReturnDecision(order, returns)) {
            throw new ConflictException("Order " + order.getOrderNumber()
                + " has a return awaiting a decision. Approve or reject the return first.");
        }
        if (!canTransition(current, target)) {
            List<String> allowed = allowedNextStatuses(current);
            throw new ConflictException("Order " + order.getOrderNumber() + " can't move from " + current + " to " + target + ". "
                + (allowed.isEmpty() ? "No further status changes are allowed." : "Allowed next: " + String.join(", ", allowed) + "."));
        }

        order.setStatus(target);
        List<String> restocked = List.of();
        if (CANCELLED.equals(target)) {
            restocked = inventoryService.restockOrderItems(order);
        } else if (RETURNED.equals(target) || REFUNDED.equals(target)) {
            order.setReturnStatus(target);
            if (!returns.isEmpty()) {
                ReturnRequest latest = returns.get(0);
                LocalDateTime now = LocalDateTime.now();
                if (REFUNDED.equals(target)) {
                    latest.setRefundStatus("COMPLETED");
                    latest.setCompletedAt(now);
                } else {
                    latest.setPickedUpAt(now);
                }
                latest.setUpdatedAt(now);
                returnRequestRepository.save(latest);
            }
        }
        orderRepository.save(order);

        auditService.logMutation(adminId, order.getId(), "ORDER_STATUS_CHANGED", "ADMIN", null,
            current + " -> " + target + (restocked.isEmpty() ? "" : "; restocked=" + restocked));
        if (order.getUser() != null) {
            notificationRepository.save(new UserNotification(order.getUser(),
                "Order update #" + order.getOrderNumber(),
                "Your order #" + order.getOrderNumber() + " is now " + target.toLowerCase(Locale.ROOT).replace('_', ' ') + ".",
                "ORDER", "/account/orders/" + order.getId()));
        }
        return toDto(order, returns);
    }

    @Transactional
    public AdminOrderDTO approveReturn(String orderRef, Long adminId, String note) {
        Order order = returnWorkflowService.approveReturn(findOrder(orderRef), adminId, note);
        return toDto(order, returnRequestRepository.findAllByOrderIdOrderByCreatedAtDesc(order.getId()));
    }

    @Transactional
    public AdminOrderDTO rejectReturn(String orderRef, Long adminId, String note) {
        Order order = returnWorkflowService.rejectReturn(findOrder(orderRef), adminId, note);
        return toDto(order, returnRequestRepository.findAllByOrderIdOrderByCreatedAtDesc(order.getId()));
    }

    // ------------------------------------------------------------------

    private Order findOrder(String ref) {
        if (ref == null || ref.isBlank()) {
            throw new ResourceNotFoundException("Order", "reference", ref);
        }
        String search = ref.trim();
        try {
            Optional<Order> byId = orderRepository.findById(Long.parseLong(search));
            if (byId.isPresent()) {
                return byId.get();
            }
        } catch (NumberFormatException ignored) {
            // not a numeric id
        }
        return orderRepository.findByOrderNumber(search)
            .or(() -> orderRepository.findByTrackingNumber(search))
            .orElseThrow(() -> new ResourceNotFoundException("Order", "reference", search));
    }

    static Specification<Order> buildSpecification(String query, List<String> statuses) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            List<String> wanted = statuses == null ? List.of() : statuses.stream()
                .map(OrderStatusPolicy::normalize)
                .filter(s -> !s.isEmpty())
                .toList();
            if (!wanted.isEmpty()) {
                predicates.add(root.get("status").in(wanted));
            }
            if (query != null && !query.isBlank()) {
                String q = query.trim().toLowerCase(Locale.ROOT);
                if (q.length() > MAX_QUERY_LENGTH) {
                    q = q.substring(0, MAX_QUERY_LENGTH);
                }
                String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("orderNumber")), like, '\\'));
                any.add(cb.like(cb.lower(root.get("customerName")), like, '\\'));
                any.add(cb.like(cb.lower(root.get("customerEmail")), like, '\\'));
                any.add(cb.like(cb.lower(root.get("trackingNumber")), like, '\\'));
                try {
                    any.add(cb.equal(root.get("id"), Long.parseLong(q)));
                } catch (NumberFormatException ignored) {
                    // not a numeric id
                }
                predicates.add(cb.or(any.toArray(new Predicate[0])));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private Map<String, Long> statusCounts() {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Object[] row : orderRepository.countGroupedByStatus()) {
            String status = row[0] != null ? row[0].toString() : "UNKNOWN";
            counts.merge(status, ((Number) row[1]).longValue(), Long::sum);
        }
        return counts;
    }

    private Map<Long, List<ReturnRequest>> returnsByOrder(List<Order> orders) {
        Map<Long, List<ReturnRequest>> map = new HashMap<>();
        if (orders.isEmpty()) {
            return map;
        }
        List<Long> ids = orders.stream().map(Order::getId).toList();
        for (ReturnRequest rr : returnRequestRepository.findAllByOrderIdInOrderByCreatedAtDesc(ids)) {
            map.computeIfAbsent(rr.getOrder().getId(), k -> new ArrayList<>()).add(rr);
        }
        return map;
    }

    private static boolean isAwaitingReturnDecision(Order order, List<ReturnRequest> returns) {
        String st = normalize(order.getStatus());
        return RETURN_PENDING_APPROVAL.equals(st)
            || RETURN_REQUESTED.equals(st)
            || "AWAITING_APPROVAL".equals(normalize(order.getReturnStatus()))
            || returns.stream().anyMatch(r -> AWAITING_DECISION.contains(normalize(r.getStatus())));
    }

    static AdminOrderDTO toDto(Order o, List<ReturnRequest> returns) {
        boolean awaiting = isAwaitingReturnDecision(o, returns);
        List<AdminOrderDTO.Item> items = o.getItems().stream()
            .map(i -> new AdminOrderDTO.Item(i.getId(), i.getProductId(), i.getProductName(), i.getSku(), i.getSize(),
                i.getColor(), i.getQuantity(), i.getUnitPrice(), i.getFinalPrice(), i.getImageUrl()))
            .toList();
        List<AdminOrderDTO.ReturnRecord> history = returns.stream()
            .map(r -> new AdminOrderDTO.ReturnRecord(r.getId(), r.getReference(), r.getStatus(), r.getReason(), r.getComment(),
                r.getApprovalMode(), r.getPreviousOrderStatus(), r.getResolution(), r.getRefundAmount(), r.getRefundStatus(),
                r.getSource(), r.getRequestedAt(), r.getResolvedAt(), r.getResolvedBy(), r.getAdminNote()))
            .toList();
        return new AdminOrderDTO(
            o.getId(), o.getOrderNumber(), o.getCreatedAt(), o.getStatus(),
            awaiting ? List.of() : allowedNextStatuses(o.getStatus()),
            awaiting,
            o.getCustomerName(), o.getCustomerEmail(), o.getCustomerPhone(),
            o.getShippingAddress(), o.getCity(), o.getState(), o.getPostalCode(), o.getCountry(),
            o.getPaymentMethod(), o.getCouponCode(),
            o.getSubtotal(), o.getDiscount(), o.getShipping(), o.getTotal(),
            o.getTrackingNumber(), o.getCarrier(), o.getEstimatedDelivery(),
            o.getOrderSource(), o.getReturnSource(), o.getReturnStatus(),
            o.getRefundAmount(), o.getRefundReference(), o.getReturnTrackingNumber(),
            items, history
        );
    }
}
