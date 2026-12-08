package com.clothing.controller;

import com.clothing.dto.*;
import com.clothing.security.UserPrincipal;
import com.clothing.service.AiConversationService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/admin/ai-conversations")
public class AdminAiConversationController {

    private final AiConversationService aiConversationService;

    public AdminAiConversationController(AiConversationService aiConversationService) {
        this.aiConversationService = aiConversationService;
    }

    /**
     * Lists paginated AI conversations with filtering by status, dateRange, and search query.
     * GET /api/admin/ai-conversations
     */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<AiConversationSummaryDTO>>> getConversations(
            @RequestParam(required = false) String search,
            @RequestParam(required = false, defaultValue = "ALL") String status,
            @RequestParam(required = false, defaultValue = "ALL") String intent,
            @RequestParam(required = false, defaultValue = "ALL") String dateRange,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        Page<AiConversationSummaryDTO> result = aiConversationService.getConversations(
                search, status, intent, dateRange, page, size
        );
        return ResponseEntity.ok(ApiResponse.ok(result));
    }

    /**
     * Returns full conversation details including chronological message history, sources, and products.
     * GET /api/admin/ai-conversations/{id}
     */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<AiConversationDetailDTO>> getConversationDetail(
            @PathVariable Long id) {

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(id);
        return ResponseEntity.ok(ApiResponse.ok(detail));
    }

    /**
     * Returns messages list for a conversation.
     * GET /api/admin/ai-conversations/{id}/messages
     */
    @GetMapping("/{id}/messages")
    public ResponseEntity<ApiResponse<List<AiMessageDTO>>> getMessages(
            @PathVariable Long id) {

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(id);
        return ResponseEntity.ok(ApiResponse.ok(detail.getMessages()));
    }

    /**
     * Sends a human administrator / support agent reply into the conversation.
     * Allows support personnel to answer questions when RAG has insufficient context,
     * or conduct live person-to-person support.
     * POST /api/admin/ai-conversations/{id}/reply
     */
    @PostMapping("/{id}/reply")
    public ResponseEntity<ApiResponse<AiMessageDTO>> sendAdminReply(
            @PathVariable Long id,
            @RequestBody AdminReplyRequestDTO request,
            @AuthenticationPrincipal UserPrincipal principal) {

        String message = request.getMessage() != null ? request.getMessage().trim() : "";
        if (message.isEmpty()) {
            throw new com.clothing.exception.ApiException("Write a reply before sending.");
        }
        if (message.length() > 4000) {
            throw new com.clothing.exception.ApiException("Replies are limited to 4,000 characters.");
        }
        // The name shown to the customer is the signed-in admin's, not whatever the client sends.
        String adminName = principal != null && principal.getFullName() != null && !principal.getFullName().isBlank()
                ? principal.getFullName() + " (Nova support)"
                : "Nova support";
        AiMessageDTO reply = aiConversationService.sendAdminReply(id, message, adminName);
        com.clothing.service.AdminAuditService.describe("Replied in conversation #" + id + ": \"" + abbreviate(message) + "\"");
        return ResponseEntity.ok(ApiResponse.ok(reply));
    }

    /**
     * Returns all RAG knowledge sources cited in this conversation.
     * GET /api/admin/ai-conversations/{id}/sources
     */
    @GetMapping("/{id}/sources")
    public ResponseEntity<ApiResponse<List<AiSourceDTO>>> getSources(
            @PathVariable Long id) {

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(id);
        return ResponseEntity.ok(ApiResponse.ok(detail.getAllSources()));
    }

    /**
     * Returns all catalog products recommended in this conversation.
     * GET /api/admin/ai-conversations/{id}/products
     */
    @GetMapping("/{id}/products")
    public ResponseEntity<ApiResponse<List<AiProductDTO>>> getProducts(
            @PathVariable Long id) {

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(id);
        return ResponseEntity.ok(ApiResponse.ok(detail.getAllProducts()));
    }

    /**
     * Returns AI conversation statistics and operational observability metrics.
     * GET /api/admin/ai-conversations/stats
     */
    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<AiConversationStatsDTO>> getStats() {
        AiConversationStatsDTO stats = aiConversationService.getStats();
        return ResponseEntity.ok(ApiResponse.ok(stats));
    }

    /**
     * Returns questions the AI could not answer or lacked sufficient knowledge context.
     * GET /api/admin/ai-conversations/unanswered
     */
    @GetMapping("/unanswered")
    public ResponseEntity<ApiResponse<Page<UnansweredQuestionDTO>>> getUnanswered(
            @RequestParam(defaultValue = "OPEN") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        Page<UnansweredQuestionDTO> result = aiConversationService.getUnansweredQuestions(
                status, Math.max(0, page), Math.min(100, Math.max(1, size)));
        return ResponseEntity.ok(ApiResponse.ok(result));
    }

    /**
     * Marks an unanswered question RESOLVED or DISMISSED (or OPEN again), with an optional note,
     * e.g. which knowledge base document now covers it.
     * PATCH /api/admin/ai-conversations/unanswered/{messageId}
     */
    @PatchMapping("/unanswered/{messageId}")
    public ResponseEntity<ApiResponse<UnansweredQuestionDTO>> reviewUnanswered(
            @PathVariable Long messageId,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal UserPrincipal principal) {

        String adminName = principal != null ? principal.getFullName() : "Admin";
        UnansweredQuestionDTO updated = aiConversationService.reviewUnanswered(
                messageId, body.get("status"), body.get("note"), adminName);
        com.clothing.service.AdminAuditService.describe("Question " + updated.getStatus().toLowerCase()
                + ": \"" + abbreviate(updated.getUserQuestion()) + "\"");
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    private static String abbreviate(String text) {
        if (text == null) return "";
        return text.length() <= 80 ? text : text.substring(0, 77) + "...";
    }

    /**
     * Updates conversation status (e.g. ARCHIVED or CLOSED).
     * PATCH /api/admin/ai-conversations/{id}/status
     */
    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<String>> updateStatus(
            @PathVariable Long id,
            @RequestParam String status) {

        if (status == null || !Set.of("ACTIVE", "CLOSED", "ARCHIVED").contains(status.toUpperCase())) {
            throw new com.clothing.exception.ApiException("Status must be ACTIVE, CLOSED or ARCHIVED.");
        }
        aiConversationService.updateStatus(id, status);
        com.clothing.service.AdminAuditService.describe("Conversation #" + id + " set to " + status.toUpperCase());
        return ResponseEntity.ok(ApiResponse.ok("Status updated successfully to " + status));
    }

    /**
     * Exports conversation transcript as CSV or JSON.
     * GET /api/admin/ai-conversations/{id}/export?format=csv
     */
    @GetMapping("/{id}/export")
    public ResponseEntity<String> exportConversation(
            @PathVariable Long id,
            @RequestParam(defaultValue = "csv") String format) {

        String payload = aiConversationService.exportConversation(id, format);

        String filename = "conversation-" + id + "." + format.toLowerCase();
        MediaType mediaType = "csv".equalsIgnoreCase(format) ? MediaType.parseMediaType("text/csv") : MediaType.APPLICATION_JSON;

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(mediaType)
                .body(payload);
    }
}
