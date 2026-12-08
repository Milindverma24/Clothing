package com.clothing.service;

import com.clothing.dto.AdminOrderDTO;
import com.clothing.entity.Order;
import com.clothing.entity.OrderItem;
import com.clothing.entity.User;
import com.clothing.exception.ConflictException;
import com.clothing.exception.ResourceNotFoundException;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ReturnRequestRepository;
import com.clothing.repository.UserNotificationRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
class AdminOrderServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private ReturnRequestRepository returnRequestRepository;
    @Mock private ReturnWorkflowService returnWorkflowService;
    @Mock private InventoryService inventoryService;
    @Mock private OrderAuditService auditService;
    @Mock private UserNotificationRepository notificationRepository;
    @Mock private EntityManager entityManager;

    private AdminOrderService service;
    private Order order;

    @BeforeEach
    void setUp() {
        service = new AdminOrderService(orderRepository, returnRequestRepository, returnWorkflowService,
            inventoryService, auditService, notificationRepository, entityManager);

        User customer = new User();
        customer.setId(7L);
        order = new Order();
        order.setId(600L);
        order.setOrderNumber("ORD-600");
        order.setUser(customer);
        order.setStatus("PROCESSING");
        order.setTotal(new BigDecimal("1999"));
        order.setCreatedAt(LocalDateTime.now());
        OrderItem item = new OrderItem();
        item.setId(1L);
        item.setProductId(10L);
        item.setProductName("Tee");
        item.setQuantity(2);
        order.setItems(new ArrayList<>(List.of(item)));

        when(orderRepository.findById(600L)).thenReturn(Optional.of(order));
        when(orderRepository.findByOrderNumber("ORD-600")).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(i -> i.getArgument(0));
        when(returnRequestRepository.findAllByOrderIdOrderByCreatedAtDesc(600L)).thenReturn(List.of());
    }

    @Test
    @DisplayName("Valid transition PROCESSING → PACKED is applied, audited and offers SHIPPED next")
    void appliesValidTransition() {
        AdminOrderDTO dto = service.updateStatus("ORD-600", "packed", 1L);

        assertEquals("PACKED", order.getStatus());
        assertEquals("PACKED", dto.status());
        assertEquals(List.of("SHIPPED", "CANCELLED"), dto.allowedNextStatuses());
        verify(auditService).logMutation(eq(1L), eq(600L), eq("ORDER_STATUS_CHANGED"), eq("ADMIN"), any(), contains("PROCESSING -> PACKED"));
        verify(inventoryService, never()).restockOrderItems(any());
    }

    @Test
    @DisplayName("Skipping steps (PROCESSING → DELIVERED) is rejected with 409")
    void rejectsInvalidTransition() {
        ConflictException ex = assertThrows(ConflictException.class, () -> service.updateStatus("600", "DELIVERED", 1L));
        assertTrue(ex.getMessage().contains("PACKED"));
        assertEquals("PROCESSING", order.getStatus());
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Admin cancellation restocks inventory in the same transaction")
    void cancellationRestocks() {
        service.updateStatus("600", "CANCELLED", 1L);
        assertEquals("CANCELLED", order.getStatus());
        verify(inventoryService, times(1)).restockOrderItems(order);
    }

    @Test
    @DisplayName("Fulfillment changes are blocked while a return awaits approval")
    void blockedWhileReturnPending() {
        order.setStatus("RETURN_PENDING_APPROVAL");
        assertThrows(ConflictException.class, () -> service.updateStatus("600", "SHIPPED", 1L));

        AdminOrderDTO dto = AdminOrderService.toDto(order, List.of());
        assertTrue(dto.returnAwaitingApproval());
        assertTrue(dto.allowedNextStatuses().isEmpty());
    }

    @Test
    @DisplayName("Unknown order reference is a 404")
    void unknownOrder() {
        assertThrows(ResourceNotFoundException.class, () -> service.updateStatus("ORD-404", "PACKED", 1L));
    }
}
