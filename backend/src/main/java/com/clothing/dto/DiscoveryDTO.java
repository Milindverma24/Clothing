package com.clothing.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Live catalog context for the shopping assistant: what is new, what is selling,
 * what people tend to look for, and the filters that actually have stock behind them.
 */
public record DiscoveryDTO(
        String gender,
        List<ProductSearchDTO> newArrivals,
        List<ProductSearchDTO> trending,
        List<Facet> popularSearches,
        List<Facet> categories,
        List<Facet> occasions,
        List<Facet> colors,
        List<PriceBand> priceBands
) {
    /** value = what to send back as a filter/query, label = what to show. */
    public record Facet(String value, String label, long count) {}

    /** Inclusive price range; max is null for the open-ended top band. */
    public record PriceBand(String label, BigDecimal min, BigDecimal max, long count) {}
}
