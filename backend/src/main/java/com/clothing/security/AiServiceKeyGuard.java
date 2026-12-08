package com.clothing.security;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Confirms that a request really comes from the AI agent microservice.
 *
 * <p>Endpoints such as {@code /api/chat/sync-turn} write customer conversation history, so
 * they must not be callable by browsers. The agent proves itself with the shared
 * {@code X-AI-Service-Key} header; the customer it acts for is identified separately, from the
 * customer JWT it forwards (verified by {@link JwtAuthenticationFilter}).
 */
@Component
public class AiServiceKeyGuard {

    private static final Logger log = LoggerFactory.getLogger(AiServiceKeyGuard.class);

    @Value("${AI_SERVICE_API_KEY:${ai.service.api-key:}}")
    private String aiServiceApiKey;

    public boolean isTrustedAgent(HttpServletRequest request) {
        String incoming = request.getHeader("X-AI-Service-Key");
        if (!StringUtils.hasText(incoming)) {
            return false;
        }
        if (!StringUtils.hasText(aiServiceApiKey)) {
            log.warn("AI agent call rejected: AI_SERVICE_API_KEY is not configured on the backend.");
            return false;
        }
        return MessageDigest.isEqual(
                aiServiceApiKey.trim().getBytes(StandardCharsets.UTF_8),
                incoming.trim().getBytes(StandardCharsets.UTF_8));
    }
}
