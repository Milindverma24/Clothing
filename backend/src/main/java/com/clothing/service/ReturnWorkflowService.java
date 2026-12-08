package com.clothing.service;

import com.clothing.dto.ReturnCandidateDTO;
import com.clothing.dto.ReturnOrderResponseDTO;
import com.clothing.entity.*;
import com.clothing.exception.ApiException;
import com.clothing.exception.ConflictException;
import com.clothing.exception.ResourceNotFoundException;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ReturnRequestRepository;
import com.clothing.repository.UserNotificationRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;

import static com.clothing.service.OrderStatusPolicy.*;

/**
 * Return / cancellation-by-return workflow with the ₹5,000 approval rule.
 *
 * Every submission and decision runs in one transaction that holds a row lock on the order,
 * so concurrent clicks or two admins acting at once cannot create duplicate requests,
 * double-approve, or restock twice.
 */
@Service
public class ReturnWorkflowService {

    private static final Logger log = LoggerFactory.getLogger(ReturnWorkflowService.class);

    public static final String SOURCE_AI_CONCIERGE = "AI_CONCIERGE";
    public static final String SOURCE_WEB_PORTAL = "WEB_PORTAL";

    private static final int MAX_REASON_LENGTH = 500;
    private static final int MAX_COMMENT_LENGTH = 1000;
    private static final int MAX_CANDIDATES = 20;

    private final OrderRepository orderRepository;
    private final ReturnRequestRepository returnRequestRepository;
    private final OrderLifecycleService orderLifecycleService;
    private final InventoryService inventoryService;
    private final OrderAuditService auditService;
    private final IdempotencyService idempotencyService;
    private final UserNotificationRepository notificationRepository;
    private final EntityManager entityManager;
    private final ObjectMapper objectMapper;

    public ReturnWorkflowService(
        OrderRepository orderRepository,
        ReturnRequestRepository returnRequestRepository,
        OrderLifecycleService orderLifecycleService,
        InventoryService inventoryService,
        OrderAuditService auditService,
        IdempotencyService idempotencyService,
        UserNotificationRepository notificationRepository,
        EntityManager entityManager,
        ObjectMapper objectMapper
    ) {
        this.orderRepository = orderRepository;
        this.returnRequestRepository = returnRequestRepository;
        this.orderLifecycleService = orderLifecycleService;
        this.inventoryService = inventoryService;
        this.auditService = auditService;
        this.idempotencyService = idempotencyService;
        this.notificationRepository = notificationRepository;
        this.entityManager = entityManager;
        this.objectMapper = objectMapper;
    }

    /** Outcome of a customer submission, shared by the AI concierge and account portal entry points. */
    public record Submission(Order order, ReturnRequest returnRequest, boolean requiresAdminApproval, String message) {}

    // ------------------------------------------------------------------
    // Customer: list orders for the "Return Order" flow
    // ------------------------------------------------------------------

    /**
     * The customer's orders in a returnable stage, plus orders that already have a return
     * (shown with the button disabled). Eligibility is computed here, never by the client.
     */
    @Transactional(readOnly = true)
    public List<ReturnCandidateDTO> getReturnCandidates(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        Set<String> statuses = new HashSet<>(RETURNABLE_STAGES);
        statuses.addAll(RETURN_IN_PROGRESS);
        List<Order> orders = orderRepository.findAllByUserIdAndStatusInOrderByCreatedAtDesc(customerId, statuses);
        Map<Long, ReturnRequest> latestByOrder = latestReturnByOrder(orders);
        LocalDateTime now = LocalDateTime.now();

        List<ReturnCandidateDTO> candidates = new ArrayList<>();
        for (Order order : orders) {
            ReturnRequest latest = latestByOrder.get(order.getId());
            boolean hasExisting = latest != null || hasLegacyReturn(order);
            String reason = returnIneligibilityReason(order.getStatus(), order.getCreatedAt(), hasExisting, now);
            if (reason != null && !hasExisting) {
                continue; // e.g. delivered outside the window: nothing the customer can act on
            }
            candidates.add(toCandidate(order, latest, reason));
            if (candidates.size() >= MAX_CANDIDATES) {
                break;
            }
        }
        return candidates;
    }

    // ------------------------------------------------------------------
    // Customer: submit
    // ------------------------------------------------------------------

    @Transactional
    public ReturnOrderResponseDTO submitReturn(Long customerId, String orderRef, String reason, String comment,
                                               String source, String idempotencyKey) {
        if (customerId == null) {
            throw new ResourceNotFoundException("Order", "reference", orderRef);
        }
        boolean hasKey = idempotencyKey != null && !idempotencyKey.isBlank();
        if (hasKey) {
            Optional<IdempotencyRecord> existing = idempotencyService.findRecord(idempotencyKey, customerId);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponsePayload(), ReturnOrderResponseDTO.class);
                } catch (Exception e) {
                    log.warn("Could not replay idempotent return response: {}", e.getMessage());
                }
            }
        }

        Order order = orderLifecycleService.findUserOrder(customerId, orderRef);
        Submission submission = submitReturnForOrder(customerId, order, reason, comment, source);
        ReturnOrderResponseDTO response = toResponse(submission, customerId);

        if (hasKey) {
            try {
                idempotencyService.saveRecord(idempotencyKey, customerId, "ORDER_RETURN",
                    order.getOrderNumber(), objectMapper.writeValueAsString(response));
            } catch (Exception e) {
                log.warn("Could not store idempotent return response: {}", e.getMessage());
            }
        }
        return response;
    }

    /**
     * Core submission for an order already resolved for this customer. Applies the ₹5,000 rule
     * to the total stored in the database; nothing the client sends affects the decision.
     */
    @Transactional
    public Submission submitReturnForOrder(Long customerId, Order order, String rawReason, String rawComment, String source) {
        if (order == null || order.getUser() == null || !Objects.equals(order.getUser().getId(), customerId)) {
            throw new ResourceNotFoundException("Order", "id", order != null ? order.getId() : null);
        }
        lockForUpdate(order);

        if (returnRequestRepository.existsByOrderId(order.getId()) || hasLegacyReturn(order)) {
            throw new ConflictException("A return has already been requested for order " + order.getOrderNumber() + ".");
        }
        String ineligible = returnIneligibilityReason(order.getStatus(), order.getCreatedAt(), false, LocalDateTime.now());
        if (ineligible != null) {
            throw new ApiException(ineligible);
        }

        String stage = normalize(order.getStatus());
        BigDecimal total = authoritativeTotal(order);
        boolean needsApproval = requiresAdminApproval(total);
        String reason = clean(rawReason, MAX_REASON_LENGTH, "No reason provided");
        String comment = clean(rawComment, MAX_COMMENT_LENGTH, null);
        String channel = source != null && !source.isBlank() ? source : SOURCE_AI_CONCIERGE;

        ReturnRequest rr = new ReturnRequest(order, order.getUser(), reason, REQUEST_PENDING_APPROVAL, total, "PENDING");
        rr.setPreviousOrderStatus(stage);
        rr.setApprovalMode(needsApproval ? "ADMIN" : "AUTO");
        rr.setSource(channel);
        rr.setComment(comment);
        rr.setPickupAddress(order.getShippingAddress());
        for (OrderItem item : order.getItems()) {
            rr.addItem(new ReturnRequestItem(rr, item, item.getQuantity(), reason));
        }
        rr = returnRequestRepository.save(rr); // assigns the id used in the customer reference

        order.setReturnReason(reason);
        order.setReturnComment(comment);
        order.setReturnSource(channel);
        order.setRefundAmount(total);

        String message;
        if (needsApproval) {
            order.setStatus(RETURN_PENDING_APPROVAL);
            order.setReturnStatus("AWAITING_APPROVAL");
            order.setApprovalType("ADMIN_PENDING");
            order.setRefundReference("RF-PENDING-" + shortCode(6));
            order.setReturnTrackingNumber("RET-PENDING-" + shortCode(6));
            orderRepository.save(order);

            auditService.logMutation(customerId, order.getId(), "RETURN_REQUESTED", "CUSTOMER", rr.getReference(),
                "Awaiting admin approval; total=" + total + "; stage=" + stage + "; reason=" + reason);
            notifyCustomer(order, "Return request received #" + order.getOrderNumber(),
                "Your return request (" + rr.getReference() + ") is over " + formatInr(AUTO_APPROVAL_LIMIT)
                    + " and has been sent to our team for approval.");
            message = "Order " + order.getOrderNumber() + " is over " + formatInr(AUTO_APPROVAL_LIMIT)
                + ", so your return request has been sent to our team for approval. We'll update its status here and in your order history shortly. Reference: "
                + rr.getReference() + ".";
        } else {
            Decision decision = applyApproval(order, rr, null, null, "AUTONOMOUS");
            returnRequestRepository.save(rr);
            orderRepository.save(order);

            auditService.logMutation(customerId, order.getId(), auditActionFor(decision.outcome()), "SYSTEM", rr.getReference(),
                "Auto-approved (total " + total + " <= " + AUTO_APPROVAL_LIMIT + "); stage=" + stage
                    + "; reason=" + reason + "; restocked=" + decision.restocked());
            notifyCustomer(order, "Return approved #" + order.getOrderNumber(), approvalMessage(order, rr, decision.outcome(), stage));
            message = approvalMessage(order, rr, decision.outcome(), stage);
        }
        return new Submission(order, rr, needsApproval, message);
    }

    // ------------------------------------------------------------------
    // Admin: decide
    // ------------------------------------------------------------------

    @Transactional
    public Order approveReturn(Order order, Long adminId, String rawNote) {
        lockForUpdate(order);
        ReturnRequest rr = requestAwaitingDecision(order);
        String note = clean(rawNote, MAX_COMMENT_LENGTH, null);
        String stage = rr.getPreviousOrderStatus();

        Decision decision = applyApproval(order, rr, adminId, note, "ADMIN_APPROVED");
        returnRequestRepository.save(rr);
        orderRepository.save(order);

        auditService.logMutation(adminId, order.getId(), auditActionFor(decision.outcome()), "ADMIN", rr.getReference(),
            "Approved by admin; outcome=" + decision.outcome() + "; restocked=" + decision.restocked()
                + (note != null ? "; note=" + note : ""));
        notifyCustomer(order, "Return approved #" + order.getOrderNumber(), approvalMessage(order, rr, decision.outcome(), stage));
        return order;
    }

    @Transactional
    public Order rejectReturn(Order order, Long adminId, String rawNote) {
        lockForUpdate(order);
        ReturnRequest rr = requestAwaitingDecision(order);
        String note = clean(rawNote, MAX_COMMENT_LENGTH, "Return policy requirements not met");
        LocalDateTime now = LocalDateTime.now();

        rr.setStatus(REQUEST_REJECTED);
        rr.setResolution(REQUEST_REJECTED);
        rr.setResolvedAt(now);
        rr.setResolvedBy(adminId);
        rr.setAdminNote(note);
        rr.setRefundStatus("NOT_APPLICABLE");
        rr.setUpdatedAt(now);

        // Put the order back where fulfillment left it.
        order.setStatus(rr.getPreviousOrderStatus());
        order.setReturnStatus("REJECTED");
        order.setApprovalType("REJECTED");
        order.setRefundAmount(null);
        order.setRefundReference(null);
        order.setReturnTrackingNumber(null);

        returnRequestRepository.save(rr);
        orderRepository.save(order);

        auditService.logMutation(adminId, order.getId(), "RETURN_REJECTED", "ADMIN", rr.getReference(),
            "Rejected by admin; order restored to " + rr.getPreviousOrderStatus() + "; note=" + note);
        notifyCustomer(order, "Return request not approved #" + order.getOrderNumber(),
            "Your return request " + rr.getReference() + " for order #" + order.getOrderNumber() + " was not approved. Reason: " + note);
        return order;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private record Decision(String outcome, List<String> restocked) {}

    /** Marks the request approved, moves the order to its stage-appropriate status and restocks. */
    private Decision applyApproval(Order order, ReturnRequest rr, Long adminId, String note, String approvalType) {
        String stage = rr.getPreviousOrderStatus();
        String outcome = approvedOutcomeFor(stage);
        LocalDateTime now = LocalDateTime.now();

        rr.setStatus(REQUEST_APPROVED);
        rr.setResolution(outcome);
        rr.setApprovedAt(now);
        rr.setResolvedAt(now);
        rr.setResolvedBy(adminId);
        rr.setAdminNote(note);
        rr.setRefundStatus("PROCESSING");
        rr.setUpdatedAt(now);

        order.setStatus(outcome);
        order.setReturnStatus("APPROVED");
        order.setApprovalType(approvalType);
        if (order.getRefundAmount() == null) {
            order.setRefundAmount(rr.getRefundAmount());
        }
        order.setRefundReference("RF-" + shortCode(8));
        if (RETURN_APPROVED.equals(outcome)) {
            order.setReturnTrackingNumber("RET-TRK-" + shortCode(6));
            if (order.getPickupAddress() == null) {
                order.setPickupAddress(order.getShippingAddress());
            }
            if (DELIVERED.equals(stage) && order.getPickupDate() == null) {
                order.setPickupDate(now.plusDays(1).withHour(11).withMinute(0).withSecond(0).withNano(0));
            }
        } else {
            order.setReturnTrackingNumber(null); // never shipped: nothing to collect
        }

        List<String> restocked = inventoryService.restockOrderItems(order);
        return new Decision(outcome, restocked);
    }

    /**
     * The request an admin is deciding on. Orders flagged for approval by the pre-workflow code
     * have no request record; one is created so the decision is still recorded.
     */
    private ReturnRequest requestAwaitingDecision(Order order) {
        Optional<ReturnRequest> latest = returnRequestRepository.findFirstByOrderIdOrderByCreatedAtDesc(order.getId());
        if (latest.isPresent()) {
            ReturnRequest rr = latest.get();
            if (!AWAITING_DECISION.contains(normalize(rr.getStatus()))) {
                throw new ConflictException("The return for order " + order.getOrderNumber()
                    + " has already been " + normalize(rr.getStatus()).toLowerCase() + ".");
            }
            if (rr.getPreviousOrderStatus() == null) {
                rr.setPreviousOrderStatus(legacyStage(order));
            }
            return rr;
        }
        boolean legacyPending = "AWAITING_APPROVAL".equals(normalize(order.getReturnStatus()))
            || RETURN_PENDING_APPROVAL.equals(normalize(order.getStatus()))
            || RETURN_REQUESTED.equals(normalize(order.getStatus()));
        if (!legacyPending || order.getUser() == null) {
            throw new ConflictException("Order " + order.getOrderNumber() + " has no return awaiting a decision.");
        }
        ReturnRequest rr = new ReturnRequest(order, order.getUser(),
            clean(order.getReturnReason(), MAX_REASON_LENGTH, "No reason provided"),
            REQUEST_PENDING_APPROVAL, authoritativeTotal(order), "PENDING");
        rr.setPreviousOrderStatus(legacyStage(order));
        rr.setApprovalMode("ADMIN");
        rr.setSource(order.getReturnSource());
        return returnRequestRepository.save(rr);
    }

    /** Re-reads the order under a row lock so the checks below see committed state. */
    void lockForUpdate(Order order) {
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
    }

    /** The total persisted at checkout; recomputed from line items only if it is missing. */
    static BigDecimal authoritativeTotal(Order order) {
        if (order.getTotal() != null) {
            return order.getTotal();
        }
        BigDecimal items = BigDecimal.ZERO;
        for (OrderItem item : order.getItems()) {
            if (item.getFinalPrice() != null) {
                items = items.add(item.getFinalPrice());
            } else if (item.getUnitPrice() != null && item.getQuantity() != null) {
                items = items.add(item.getUnitPrice().multiply(BigDecimal.valueOf(item.getQuantity())));
            }
        }
        BigDecimal shipping = order.getShipping() != null ? order.getShipping() : BigDecimal.ZERO;
        BigDecimal discount = order.getDiscount() != null ? order.getDiscount() : BigDecimal.ZERO;
        return items.add(shipping).subtract(discount).max(BigDecimal.ZERO);
    }

    private static boolean hasLegacyReturn(Order order) {
        String rs = normalize(order.getReturnStatus());
        return !rs.isEmpty() && !"NONE".equals(rs);
    }

    private static String legacyStage(Order order) {
        String st = normalize(order.getStatus());
        return RETURNABLE_STAGES.contains(st) ? st : DELIVERED;
    }

    private static String auditActionFor(String outcome) {
        return CANCELLED.equals(outcome) ? "ORDER_CANCELLED" : "RETURN_APPROVED";
    }

    private Map<Long, ReturnRequest> latestReturnByOrder(List<Order> orders) {
        Map<Long, ReturnRequest> latest = new HashMap<>();
        if (orders.isEmpty()) {
            return latest;
        }
        List<Long> ids = orders.stream().map(Order::getId).toList();
        for (ReturnRequest rr : returnRequestRepository.findAllByOrderIdInOrderByCreatedAtDesc(ids)) {
            latest.putIfAbsent(rr.getOrder().getId(), rr); // list is newest first
        }
        return latest;
    }

    private static ReturnCandidateDTO toCandidate(Order order, ReturnRequest latest, String ineligibleReason) {
        List<ReturnCandidateDTO.Item> items = order.getItems().stream()
            .map(i -> new ReturnCandidateDTO.Item(i.getProductId(), i.getProductName(), i.getImageUrl(), i.getQuantity(), i.getSize()))
            .toList();
        String returnStatus = latest != null ? latest.getStatus() : (hasLegacyReturn(order) ? order.getReturnStatus() : null);
        BigDecimal total = authoritativeTotal(order);
        return new ReturnCandidateDTO(
            order.getId(),
            order.getOrderNumber(),
            order.getStatus(),
            order.getCreatedAt(),
            total,
            items,
            ineligibleReason == null,
            ineligibleReason,
            requiresAdminApproval(total),
            returnStatus,
            latest != null ? latest.getReference() : null
        );
    }

    private ReturnOrderResponseDTO toResponse(Submission submission, Long customerId) {
        Order order = submission.order();
        ReturnRequest rr = submission.returnRequest();
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("id", rr.getId());
        summary.put("reference", rr.getReference());
        summary.put("status", rr.getStatus());
        summary.put("outcome", rr.getResolution());
        summary.put("approvalMode", rr.getApprovalMode());
        summary.put("requiresAdminApproval", submission.requiresAdminApproval());
        summary.put("refundAmount", rr.getRefundAmount());
        summary.put("refundStatus", rr.getRefundStatus());
        summary.put("reason", rr.getReason());
        summary.put("requestedAt", rr.getRequestedAt());
        summary.put("resolvedAt", rr.getResolvedAt());
        return new ReturnOrderResponseDTO(
            true,
            submission.message(),
            order.getOrderNumber(),
            order.getStatus(),
            orderLifecycleService.mapToOrderDetail(order, customerId),
            summary
        );
    }

    private static String approvalMessage(Order order, ReturnRequest rr, String outcome, String stage) {
        String amount = formatInr(rr.getRefundAmount());
        String head = "Your return for order " + order.getOrderNumber() + " has been approved. ";
        String tail = " Reference: " + rr.getReference() + ".";
        if (CANCELLED.equals(outcome)) {
            return head + "It hadn't shipped yet, so we've cancelled it and a refund of " + amount
                + " is being processed to your original payment method." + tail;
        }
        if (SHIPPED.equals(stage) || OUT_FOR_DELIVERY.equals(stage)) {
            return head + "The parcel is already on its way, so it will be routed back to us, and a refund of "
                + amount + " is being processed." + tail;
        }
        return head + "We'll arrange a courier pickup, and a refund of " + amount
            + " is being processed to your original payment method." + tail;
    }

    private void notifyCustomer(Order order, String title, String message) {
        if (order.getUser() != null) {
            notificationRepository.save(new UserNotification(order.getUser(), title, message, "ORDER",
                "/account/orders/" + order.getId()));
        }
    }

    static String formatInr(BigDecimal amount) {
        BigDecimal value = amount != null ? amount : BigDecimal.ZERO;
        boolean whole = value.stripTrailingZeros().scale() <= 0;
        return "₹" + (whole
            ? String.format(Locale.ENGLISH, "%,d", value.setScale(0, RoundingMode.HALF_UP).longValue())
            : String.format(Locale.ENGLISH, "%,.2f", value));
    }

    private static String clean(String value, int maxLength, String fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLength ? trimmed.substring(0, maxLength) : trimmed;
    }

    private static String shortCode(int length) {
        return UUID.randomUUID().toString().replace("-", "").substring(0, length).toUpperCase(Locale.ROOT);
    }
}
