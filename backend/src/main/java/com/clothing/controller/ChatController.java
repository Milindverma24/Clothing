package com.clothing.controller;

import com.clothing.dto.*;
import com.clothing.entity.AiConversation;
import com.clothing.repository.ProductRepository;
import com.clothing.security.AiServiceKeyGuard;
import com.clothing.security.UserPrincipal;
import com.clothing.service.AiConversationService;
import com.clothing.service.ProductAwareChatbotService;
import com.clothing.service.RagService;
import com.clothing.service.RetrievedChunk;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ProductAwareChatbotService chatbotService;
    private final AiConversationService aiConversationService;
    private final ProductRepository productRepository;
    private final AiServiceKeyGuard aiServiceKeyGuard;
    private final RagService ragService;
    private final com.clothing.config.StoreSettings storeSettings;

    public ChatController(
            ProductAwareChatbotService chatbotService,
            AiConversationService aiConversationService,
            ProductRepository productRepository,
            AiServiceKeyGuard aiServiceKeyGuard,
            RagService ragService,
            com.clothing.config.StoreSettings storeSettings) {
        this.chatbotService = chatbotService;
        this.aiConversationService = aiConversationService;
        this.productRepository = productRepository;
        this.aiServiceKeyGuard = aiServiceKeyGuard;
        this.ragService = ragService;
        this.storeSettings = storeSettings;
    }

    /**
     * Customer-facing AI Chatbot endpoint with RAG Knowledge retrieval and Product Awareness.
     * POST /api/chat
     */
    @PostMapping
    public ResponseEntity<ApiResponse<ChatResponseDTO>> chat(
            @Valid @RequestBody ChatRequestDTO request,
            @org.springframework.security.core.annotation.AuthenticationPrincipal com.clothing.security.UserPrincipal principal) {

        // Identity only ever comes from a verified token. A guest cannot claim an email address,
        // otherwise they could read someone else's orders through the assistant.
        String userEmail = principal != null ? principal.getEmail() : null;
        String userName = principal != null ? principal.getFullName() : null;

        ChatResponseDTO response = chatbotService.processChat(
                request.getMessage(),
                request.getConversationId(),
                request.getSessionId(),
                userName,
                userEmail
        );
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Submits user feedback (helpful 👍 / not helpful 👎) on an AI response.
     * POST /api/chat/feedback
     */
    @PostMapping("/feedback")
    public ResponseEntity<ApiResponse<String>> submitFeedback(
            @Valid @RequestBody AiFeedbackRequestDTO feedbackRequest) {

        aiConversationService.recordFeedback(
                feedbackRequest.getMessageId(),
                feedbackRequest.getHelpful(),
                feedbackRequest.getComment()
        );
        return ResponseEntity.ok(ApiResponse.ok("Feedback recorded successfully."));
    }

    /**
     * Retrieves conversation transcript for customer session resumption with strict IDOR verification.
     * GET /api/chat/history/{conversationId}
     */
    @GetMapping("/history/{conversationId}")
    public ResponseEntity<ApiResponse<AiConversationDetailDTO>> getHistory(
            @PathVariable Long conversationId,
            @org.springframework.security.core.annotation.AuthenticationPrincipal com.clothing.security.UserPrincipal principal) {

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(conversationId);
        if (principal != null) {
            boolean isAdmin = principal.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
            if (!isAdmin) {
                boolean isOwner = (detail.getUserId() != null && detail.getUserId().equals(principal.getId()))
                        || (detail.getUserEmail() != null && detail.getUserEmail().equalsIgnoreCase(principal.getEmail()));
                if (!isOwner) {
                    throw new com.clothing.exception.ApiException("Access denied: You are not authorized to view this conversation.");
                }
            }
        } else {
            // Anonymous guest cannot read random conversations
            throw new com.clothing.exception.ApiException("Authentication required to access conversation history.");
        }
        return ResponseEntity.ok(ApiResponse.ok(detail));
    }

    /**
     * Retrieves the authenticated customer's own AI conversation history.
     * GET /api/chat/my-conversations
     */
    @GetMapping("/my-conversations")
    public ResponseEntity<ApiResponse<List<AiConversationSummaryDTO>>> getMyConversations(
            @org.springframework.security.core.annotation.AuthenticationPrincipal com.clothing.security.UserPrincipal principal) {

        if (principal == null) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        List<AiConversationSummaryDTO> convs = aiConversationService.getUserConversations(principal.getId());
        return ResponseEntity.ok(ApiResponse.ok(convs != null ? convs : Collections.emptyList()));
    }

    /**
     * The customer's current assistant thread, for restoring history after signing in again or on
     * another device, and for picking up replies from the support team.
     * Signed-in customers get their own thread; guests must present their browser session id.
     * GET /api/chat/thread?sessionId=...&conversationId=...&after=0
     */
    @GetMapping("/thread")
    public ResponseEntity<ApiResponse<AiConversationDetailDTO>> getThread(
            @RequestParam(required = false) String sessionId,
            @RequestParam(required = false) Long conversationId,
            @RequestParam(defaultValue = "0") int after,
            @AuthenticationPrincipal UserPrincipal principal) {

        Long userId = principal != null ? principal.getId() : null;
        // A guest session id never unlocks a signed-in customer's thread.
        String guestSession = (userId == null && sessionId != null && !sessionId.startsWith("user_")) ? sessionId : null;
        if (userId == null && guestSession == null) {
            return ResponseEntity.ok(ApiResponse.ok(null));
        }
        return ResponseEntity.ok(ApiResponse.ok(
                aiConversationService.getCustomerThread(userId, guestSession, conversationId, Math.max(0, after)).orElse(null)));
    }

    /**
     * Knowledge base retrieval for the AI agent: returns the indexed passages from the documents the
     * admin uploaded, so answers about policies come from those documents and nothing else.
     * POST /api/chat/knowledge/search  (agent only, X-AI-Service-Key)
     */
    @PostMapping("/knowledge/search")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> searchKnowledge(
            @RequestBody Map<String, Object> body,
            HttpServletRequest httpRequest) {

        if (!aiServiceKeyGuard.isTrustedAgent(httpRequest)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error("Agent credentials required."));
        }
        String query = body.get("query") != null ? body.get("query").toString() : "";
        int topK = 3;
        if (body.get("topK") instanceof Number n) {
            topK = Math.max(1, Math.min(20, n.intValue()));
        }
        List<Map<String, Object>> passages = new ArrayList<>();
        List<RetrievedChunk> chunks;
        if (body.get("terms") instanceof List<?> rawTerms && !rawTerms.isEmpty()) {
            chunks = ragService.retrieveByTerms(rawTerms.stream().map(String::valueOf).toList(), topK);
        } else {
            chunks = ragService.retrieveRelevantChunks(query, topK);
        }
        for (RetrievedChunk chunk : chunks) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("documentName", chunk.getDocumentName());
            row.put("pageNumber", chunk.getPageNumber());
            row.put("score", Math.round(chunk.getScore() * 1000.0) / 1000.0);
            // Fill in [FREE_SHIPPING_THRESHOLD] etc. from the rules the store enforces.
            row.put("content", storeSettings.resolve(chunk.getContent()));
            passages.add(row);
        }
        return ResponseEntity.ok(ApiResponse.ok(passages));
    }

    /**
     * Synchronizes a conversational turn executed by the AI agent into the unified database.
     * Only the agent may call this (X-AI-Service-Key). The customer is taken from the JWT the agent
     * forwards, never from the request body, so nobody can write messages into another account.
     * POST /api/chat/sync-turn
     */
    @PostMapping("/sync-turn")
    public ResponseEntity<ApiResponse<AiConversationDetailDTO>> syncTurn(
            @RequestBody AiSyncTurnRequestDTO request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest httpRequest) {

        if (!aiServiceKeyGuard.isTrustedAgent(httpRequest)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error("Agent credentials required."));
        }

        Long userId = principal != null ? principal.getId() : null;
        String userName = principal != null ? principal.getFullName() : "Guest";
        String userEmail = principal != null ? principal.getEmail() : null;
        String sessionId = principal != null ? "user_" + principal.getId() : request.getSessionId();

        AiConversation conv = aiConversationService.getOrCreateConversation(
                request.getConversationId(),
                sessionId,
                userId,
                userName,
                userEmail,
                request.getUserMessage()
        );

        List<ProductSearchDTO> products = new ArrayList<>();
        if (request.getProductIds() != null && !request.getProductIds().isEmpty()) {
            for (Long pid : request.getProductIds()) {
                productRepository.findById(pid).ifPresent(p -> {
                    ProductSearchDTO dto = new ProductSearchDTO();
                    dto.setId(p.getId());
                    dto.setExternalProductId(p.getExternalProductId());
                    dto.setName(p.getName());
                    dto.setBasePrice(p.getBasePrice() != null ? p.getBasePrice() : java.math.BigDecimal.ZERO);
                    dto.setSlug(p.getSlug());
                    if (p.getImages() != null && !p.getImages().isEmpty()) {
                        dto.setImageUrl(p.getImages().get(0).getImageUrl());
                    }
                    products.add(dto);
                });
            }
        }

        aiConversationService.recordTurn(
                conv,
                request.getUserMessage(),
                request.getAssistantMessage(),
                request.getIntent(),
                request.getSources() != null ? request.getSources() : Collections.emptyList(),
                products,
                request.getLatencyMs() > 0 ? request.getLatencyMs() : 120L,
                request.getModelName() != null ? request.getModelName() : "ai-agent-v2",
                request.getErrorStatus()
        );

        AiConversationDetailDTO detail = aiConversationService.getConversationDetail(conv.getId());
        return ResponseEntity.ok(ApiResponse.ok(detail));
    }
}
