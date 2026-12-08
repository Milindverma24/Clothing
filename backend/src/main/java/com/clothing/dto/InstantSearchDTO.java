package com.clothing.dto;

import java.util.List;

/**
 * Everything the header search shows while the shopper types, in one response.
 *
 * @param query          the text as received
 * @param correctedQuery what was searched instead when the text looked misspelled, else null
 * @param fallback       true when nothing matched and {@code products} are popular pieces instead
 * @param total          how many products match (0 when fallback)
 * @param suggestions    search phrases built from the catalog (types, colours, genders)
 * @param productTypes   the product types among the matches, most common first
 * @param products       the best few matches
 */
public record InstantSearchDTO(
        String query,
        String correctedQuery,
        boolean fallback,
        long total,
        List<String> suggestions,
        List<DiscoveryDTO.Facet> productTypes,
        List<ProductSearchDTO> products
) {}
