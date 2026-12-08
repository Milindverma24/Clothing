package com.clothing.dto;

import java.util.List;

/**
 * Personalised product suggestions grouped into sections, each item carrying
 * the reason it was picked so the customer can see why.
 */
public record RecommendationDTO(
        boolean personalized,
        List<String> basedOn,
        List<Section> sections
) {
    public record Section(String id, String title, String subtitle, List<Item> items) {}

    public record Item(ProductSearchDTO product, String reason) {}
}
