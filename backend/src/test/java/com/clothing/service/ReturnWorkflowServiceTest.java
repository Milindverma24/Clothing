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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReturnWorkflowServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private ReturnRequestRepository returnRequestRepository;
    @Mock private OrderLifecycleService orderLifecycleService;
    @Mock private InventoryService inventoryService;
    @Mock private OrderAuditService auditService;
    @Mock private IdempotencyService idempotencyService;
    @Mock private UserNotificationRepository notificationRepository;
    @Mock private EntityManager entityManager;

    private ReturnWorkflowService service;
    private User customer;
    private Order order;

    @BeforeEach
    void setUp() {
        service = new ReturnWorkflowService(orderRepository, returnRequestRepository, orderLifecycleService,
            inventoryService, auditService, idempotencyService, notificationRepository, entityManager, new ObjectMapper());

        customer = new User();
        customer.setId(7L);
        customer.setEmail("customer@example.com");

        order = new Order();
        order.setId(500L);
        order.setOrderNumber("ORD-500");
        order.setUser(customer);
        order.setStatus("DELIVERED");
        order.setTotal(new BigDecimal("2699.00"));
        order.setShippingAddress("42 Boulevard, Mumbai");
        order.setCreatedAt(LocalDateTime.now().minusDays(3));
        OrderItem item = new OrderItem();
        item.setId(900L);
        item.setProductId(15970L);
        item.setProductName("Fleece Hoodie");
        item.setSize("L");
        item.setQuantity(1);
        item.setFinalPrice(new BigDecimal("2699.00"));
        order.setItems(new ArrayList<>(List.of(item)));

        when(orderLifecycleService.findUserOrder(7L, "ORD-500")).thenReturn(order);
        when(orderRepository.save(any(Order.class))).thenAnswer(i -> i.getArgument(0));
        when(returnRequestRepository.save(any(ReturnRequest.class))).thenAnswer(i -> {
            ReturnRequest rr = i.getArgument(0);
            if (rr.getId() == null) rr.setId(42L);
            return rr;
        });
        when(inventoryService.restockOrderItems(any())).thenReturn(List.of("SKU-15970-L +1"));
    }

    private ReturnRequest captureSavedRequest() {
        ArgumentCaptor<ReturnRequest> captor = ArgumentCaptor.forClass(ReturnRequest.class);
        verify(returnRequestRepository, atLeastOnce()).save(captor.capture());
        return captor.getValue();
    }

    // ---------------- Submission: the ₹5,000 rule ----------------

    @Test
    @DisplayName("≤ ₹5,000 delivered order: auto-approved, RETURN_APPROVED, restocked, reference in message")
    void autoApprovesDeliveredOrderAtOrBelowThreshold() {
        ReturnOrderResponseDTO res = service.submitReturn(7L, "ORD-500", "Size/fit issue", null, "AI_CONCIERGE", null);

        assertEquals("RETURN_APPROVED", order.getStatus());
        assertEquals("APPROVED", order.getReturnStatus());
        assertEquals("AUTONOMOUS", order.getApprovalType());
        assertTrue(order.getRefundReference().startsWith("RF-"));
        assertNotNull(order.getPickupDate());
        assertEquals("RETURN_APPROVED", res.getStatus());
        assertTrue(res.getMessage().contains("RR-000042"));
        assertEquals(false, res.getReturnRequest().get("requiresAdminApproval"));

        ReturnRequest rr = captureSavedRequest();
        assertEquals("APPROVED", rr.getStatus());
        assertEquals("AUTO", rr.getApprovalMode());
        assertEquals("DELIVERED", rr.getPreviousOrderStatus());
        assertEquals("RETURN_APPROVED", rr.getResolution());
        assertNotNull(rr.getRequestedAt());
        assertNotNull(rr.getResolvedAt());
        verify(entityManager).refresh(order, LockModeType.PESSIMISTIC_WRITE);
        verify(inventoryService, times(1)).restockOrderItems(order);
    }

    @Test
    @DisplayName("Exactly ₹5,000 is auto-approved; ₹5,000.01 needs admin approval")
    void thresholdBoundary() {
        order.setTotal(new BigDecimal("5000.00"));
        service.submitReturn(7L, "ORD-500", null, null, null, null);
        assertEquals("RETURN_APPROVED", order.getStatus());

        Order other = new Order();
        other.setId(501L);
        other.setOrderNumber("ORD-501");
        other.setUser(customer);
        other.setStatus("DELIVERED");
        other.setCreatedAt(LocalDateTime.now().minusDays(1));
        other.setTotal(new BigDecimal("5000.01"));
        when(orderLifecycleService.findUserOrder(7L, "ORD-501")).thenReturn(other);

        service.submitReturn(7L, "ORD-501", null, null, null, null);
        assertEquals("RETURN_PENDING_APPROVAL", other.getStatus());
    }

    @Test
    @DisplayName("> ₹5,000: RETURN_PENDING_APPROVAL, pending record with stage, no restock")
    void routesHighValueOrderToAdmin() {
        order.setStatus("SHIPPED");
        order.setTotal(new BigDecimal("12999.00"));

        ReturnOrderResponseDTO res = service.submitReturn(7L, "ORD-500", "Changed my mind", "note", "AI_CONCIERGE", null);

        assertEquals("RETURN_PENDING_APPROVAL", order.getStatus());
        assertEquals("AWAITING_APPROVAL", order.getReturnStatus());
        assertEquals("ADMIN_PENDING", order.getApprovalType());
        assertTrue(res.getMessage().contains("₹5,000"));
        assertEquals(true, res.getReturnRequest().get("requiresAdminApproval"));

        ReturnRequest rr = captureSavedRequest();
        assertEquals("PENDING_APPROVAL", rr.getStatus());
        assertEquals("ADMIN", rr.getApprovalMode());
        assertEquals("SHIPPED", rr.getPreviousOrderStatus());
        assertNull(rr.getResolvedAt());
        verify(inventoryService, never()).restockOrderItems(any());
    }

    @Test
    @DisplayName("Pre-shipment (PACKED) ≤ ₹5,000: approved return cancels the order and restocks")
    void preShipmentReturnBecomesCancellation() {
        order.setStatus("PACKED");

        service.submitReturn(7L, "ORD-500", null, null, null, null);

        assertEquals("CANCELLED", order.getStatus());
        assertNull(order.getReturnTrackingNumber());
        assertEquals("CANCELLED", captureSavedRequest().getResolution());
        verify(inventoryService, times(1)).restockOrderItems(order);
        verify(auditService).logMutation(eq(7L), eq(500L), eq("ORDER_CANCELLED"), eq("SYSTEM"), any(), any());
    }

    // ---------------- Submission: validation ----------------

    @Test
    @DisplayName("Duplicate request is rejected with 409 Conflict and nothing is written")
    void rejectsDuplicateRequest() {
        when(returnRequestRepository.existsByOrderId(500L)).thenReturn(true);

        assertThrows(ConflictException.class, () -> service.submitReturn(7L, "ORD-500", null, null, null, null));
        verify(returnRequestRepository, never()).save(any());
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Not yet processing (CONFIRMED): rejected, customer told to cancel instead")
    void rejectsOrdersNotYetProcessing() {
        order.setStatus("CONFIRMED");
        ApiException ex = assertThrows(ApiException.class, () -> service.submitReturn(7L, "ORD-500", null, null, null, null));
        assertTrue(ex.getMessage().contains("cancel"));
    }

    @Test
    @DisplayName("Delivered outside the 14-day window: rejected")
    void rejectsExpiredDeliveredOrder() {
        order.setCreatedAt(LocalDateTime.now().minusDays(20));
        ApiException ex = assertThrows(ApiException.class, () -> service.submitReturn(7L, "ORD-500", null, null, null, null));
        assertTrue(ex.getMessage().contains("14 days"));
    }

    @Test
    @DisplayName("Another customer's order is treated as not found")
    void enforcesOwnership() {
        assertThrows(ResourceNotFoundException.class,
            () -> service.submitReturnForOrder(99L, order, "reason", null, "WEB_PORTAL"));
        verify(returnRequestRepository, never()).save(any());
    }

    // ---------------- Admin decisions ----------------

    private ReturnRequest pendingRequest(String stage) {
        ReturnRequest rr = new ReturnRequest(order, customer, "Too big", "PENDING_APPROVAL", new BigDecimal("12999.00"), "PENDING");
        rr.setId(43L);
        rr.setPreviousOrderStatus(stage);
        rr.setApprovalMode("ADMIN");
        order.setStatus("RETURN_PENDING_APPROVAL");
        order.setReturnStatus("AWAITING_APPROVAL");
        order.setTotal(new BigDecimal("12999.00"));
        when(returnRequestRepository.findFirstByOrderIdOrderByCreatedAtDesc(500L)).thenReturn(Optional.of(rr));
        return rr;
    }

    @Test
    @DisplayName("Admin approve (requested while SHIPPED): RETURN_APPROVED, restocked, resolver recorded")
    void adminApprovesInTransitReturn() {
        ReturnRequest rr = pendingRequest("SHIPPED");

        service.approveReturn(order, 1L, "Approved after review");

        assertEquals("RETURN_APPROVED", order.getStatus());
        assertEquals("ADMIN_APPROVED", order.getApprovalType());
        assertEquals("APPROVED", rr.getStatus());
        assertEquals(1L, rr.getResolvedBy());
        assertEquals("Approved after review", rr.getAdminNote());
        assertNotNull(rr.getResolvedAt());
        verify(entityManager).refresh(order, LockModeType.PESSIMISTIC_WRITE);
        verify(inventoryService, times(1)).restockOrderItems(order);
        verify(auditService).logMutation(eq(1L), eq(500L), eq("RETURN_APPROVED"), eq("ADMIN"), any(), any());
    }

    @Test
    @DisplayName("Admin approve (requested while PROCESSING): order is cancelled")
    void adminApprovesPreShipmentReturn() {
        pendingRequest("PROCESSING");
        service.approveReturn(order, 1L, null);
        assertEquals("CANCELLED", order.getStatus());
        verify(inventoryService, times(1)).restockOrderItems(order);
    }

    @Test
    @DisplayName("Admin reject: order restored to its pre-request status, note stored, no restock")
    void adminRejectRestoresStatus() {
        ReturnRequest rr = pendingRequest("DELIVERED");

        service.rejectReturn(order, 1L, "Worn item");

        assertEquals("DELIVERED", order.getStatus());
        assertEquals("REJECTED", order.getReturnStatus());
        assertNull(order.getRefundReference());
        assertEquals("REJECTED", rr.getStatus());
        assertEquals("Worn item", rr.getAdminNote());
        assertNotNull(rr.getResolvedAt());
        verify(inventoryService, never()).restockOrderItems(any());
    }

    @Test
    @DisplayName("Deciding an already-decided return is a 409 and does not restock again")
    void cannotDecideTwice() {
        ReturnRequest rr = pendingRequest("DELIVERED");
        rr.setStatus("APPROVED");

        assertThrows(ConflictException.class, () -> service.approveReturn(order, 1L, null));
        assertThrows(ConflictException.class, () -> service.rejectReturn(order, 1L, null));
        verify(inventoryService, never()).restockOrderItems(any());
    }

    // ---------------- Candidate list ----------------

    @Test
    @DisplayName("Candidates: eligible orders enabled, existing returns disabled, expired delivered hidden")
    void buildsCandidateList() {
        Order expired = new Order();
        expired.setId(502L);
        expired.setOrderNumber("ORD-502");
        expired.setUser(customer);
        expired.setStatus("DELIVERED");
        expired.setTotal(new BigDecimal("999"));
        expired.setCreatedAt(LocalDateTime.now().minusDays(30));

        Order pending = new Order();
        pending.setId(503L);
        pending.setOrderNumber("ORD-503");
        pending.setUser(customer);
        pending.setStatus("RETURN_PENDING_APPROVAL");
        pending.setTotal(new BigDecimal("9999"));
        pending.setCreatedAt(LocalDateTime.now().minusDays(2));
        ReturnRequest pendingRr = new ReturnRequest(pending, customer, "x", "PENDING_APPROVAL", new BigDecimal("9999"), "PENDING");
        pendingRr.setId(44L);

        when(orderRepository.findAllByUserIdAndStatusInOrderByCreatedAtDesc(eq(7L), anyCollection()))
            .thenReturn(List.of(order, expired, pending));
        when(returnRequestRepository.findAllByOrderIdInOrderByCreatedAtDesc(anyCollection())).thenReturn(List.of(pendingRr));

        List<ReturnCandidateDTO> candidates = service.getReturnCandidates(7L);

        assertEquals(2, candidates.size());
        assertEquals("ORD-500", candidates.get(0).orderNumber());
        assertTrue(candidates.get(0).returnEligible());
        assertFalse(candidates.get(0).requiresAdminApproval());

        ReturnCandidateDTO pendingCandidate = candidates.get(1);
        assertEquals("ORD-503", pendingCandidate.orderNumber());
        assertFalse(pendingCandidate.returnEligible());
        assertTrue(pendingCandidate.requiresAdminApproval());
        assertEquals("PENDING_APPROVAL", pendingCandidate.returnStatus());
        assertEquals("RR-000044", pendingCandidate.returnReference());
    }

    @Test
    @DisplayName("ReturnRequest reference and INR formatting helpers")
    void helpers() {
        assertEquals("₹5,000", ReturnWorkflowService.formatInr(new BigDecimal("5000.00")));
        assertEquals("₹2,699.50", ReturnWorkflowService.formatInr(new BigDecimal("2699.5")));
        ReturnRequest rr = new ReturnRequest();
        assertNull(rr.getReference());
        rr.setId(7L);
        assertEquals("RR-000007", rr.getReference());
    }
}
