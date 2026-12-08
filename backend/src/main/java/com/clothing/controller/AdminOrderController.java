package com.clothing.controller;

import com.clothing.dto.AdminOrderDTO;
import com.clothing.dto.AdminOrderPageDTO;
import com.clothing.dto.ApiResponse;
import com.clothing.dto.ReturnDecisionRequest;
import com.clothing.dto.UpdateOrderStatusRequest;
import com.clothing.entity.Order;
import com.clothing.security.UserPrincipal;
import com.clothing.service.AdminOrderService;
import com.clothing.service.CustomerOrderService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/orders")
@PreAuthorize("hasRole('ADMIN')")
public class AdminOrderController {

    private final CustomerOrderService orderService;
    private final AdminOrderService adminOrderService;

    public AdminOrderController(CustomerOrderService orderService, AdminOrderService adminOrderService) {
        this.orderService = orderService;
        this.adminOrderService = adminOrderService;
    }

    /** Full, unpaginated list. Kept for the dashboard overview and customer views. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<Order>>> getAllOrders() {
        return ResponseEntity.ok(ApiResponse.ok(orderService.getAllOrders()));
    }

    /**
     * Server-side search, status filtering and pagination for the Orders page.
     * GET /api/admin/orders/search?q=ORD-12&status=SHIPPED,OUT_FOR_DELIVERY&page=0&size=20
     */
    @GetMapping("/search")
    public ResponseEntity<ApiResponse<AdminOrderPageDTO>> searchOrders(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) List<String> status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(ApiResponse.ok(adminOrderService.search(q, status, page, size)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<AdminOrderDTO>> getOrderDetails(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.ok(adminOrderService.getOrder(id)));
    }

    /** Fulfillment status change; only valid transitions are accepted (409 otherwise). */
    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<AdminOrderDTO>> updateOrderStatus(
        @PathVariable String id,
        @Valid @RequestBody UpdateOrderStatusRequest body,
        @AuthenticationPrincipal UserPrincipal principal
    ) {
        AdminOrderDTO order = adminOrderService.updateStatus(id, body.status(), adminId(principal));
        com.clothing.service.AdminAuditService.describe("Order " + order.orderNumber() + " moved to " + order.status());
        return ResponseEntity.ok(ApiResponse.ok(order, "Order status updated to " + order.status()));
    }

    @PostMapping("/{id}/return/approve")
    public ResponseEntity<ApiResponse<AdminOrderDTO>> approveOrderReturn(
        @PathVariable String id,
        @Valid @RequestBody(required = false) ReturnDecisionRequest body,
        @AuthenticationPrincipal UserPrincipal principal
    ) {
        AdminOrderDTO order = adminOrderService.approveReturn(id, adminId(principal), body != null ? body.note() : null);
        com.clothing.service.AdminAuditService.describe("Approved return for order " + order.orderNumber());
        return ResponseEntity.ok(ApiResponse.ok(order, "Return approved"));
    }

    @PostMapping("/{id}/return/reject")
    public ResponseEntity<ApiResponse<AdminOrderDTO>> rejectOrderReturn(
        @PathVariable String id,
        @Valid @RequestBody(required = false) ReturnDecisionRequest body,
        @AuthenticationPrincipal UserPrincipal principal
    ) {
        AdminOrderDTO order = adminOrderService.rejectReturn(id, adminId(principal), body != null ? body.note() : null);
        com.clothing.service.AdminAuditService.describe("Rejected return for order " + order.orderNumber());
        return ResponseEntity.ok(ApiResponse.ok(order, "Return rejected"));
    }

    private static Long adminId(UserPrincipal principal) {
        return principal != null ? principal.getId() : null;
    }
}
