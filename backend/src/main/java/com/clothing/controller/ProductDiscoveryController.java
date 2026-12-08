package com.clothing.controller;

import com.clothing.dto.ApiResponse;
import com.clothing.dto.DiscoveryDTO;
import com.clothing.dto.RecommendationDTO;
import com.clothing.security.UserPrincipal;
import com.clothing.service.ProductDiscoveryService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;

/**
 * Public catalog discovery used by the shopping assistant. Guests get store-wide
 * rails; a signed-in customer's own purchase history is added from the security
 * context (never from a client-supplied user id).
 */
@RestController
@RequestMapping("/api/products")
public class ProductDiscoveryController {

    private static final int MAX_IDS = 20;

    private final ProductDiscoveryService discoveryService;

    public ProductDiscoveryController(ProductDiscoveryService discoveryService) {
        this.discoveryService = discoveryService;
    }

    /** GET /api/products/discover?gender=Men — new arrivals, trending, popular searches and live facets. */
    @GetMapping("/discover")
    public ResponseEntity<ApiResponse<DiscoveryDTO>> discover(@RequestParam(required = false) String gender) {
        return ResponseEntity.ok(ApiResponse.ok(discoveryService.discover(gender)));
    }

    /** GET /api/products/recommendations?viewed=1,2&cart=3&wishlist=4&gender=Men&limit=8 */
    @GetMapping("/recommendations")
    public ResponseEntity<ApiResponse<RecommendationDTO>> recommendations(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String viewed,
            @RequestParam(required = false) String cart,
            @RequestParam(required = false) String wishlist,
            @RequestParam(required = false) String gender,
            @RequestParam(defaultValue = "8") int limit) {
        Long userId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(ApiResponse.ok(discoveryService.recommend(
                userId, parseIds(viewed), parseIds(cart), parseIds(wishlist), gender, limit)));
    }

    /** Comma-separated ids; anything that is not a positive number is ignored, and at most 20 are kept. */
    static List<Long> parseIds(String raw) {
        List<Long> ids = new ArrayList<>();
        if (raw == null || raw.isBlank()) return ids;
        for (String part : raw.split(",")) {
            if (ids.size() >= MAX_IDS) break;
            try {
                long id = Long.parseLong(part.trim());
                if (id > 0 && !ids.contains(id)) ids.add(id);
            } catch (NumberFormatException ignored) {
                // Skip malformed tokens rather than failing the whole request.
            }
        }
        return ids;
    }
}
