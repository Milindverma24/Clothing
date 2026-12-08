package com.clothing.service;

import com.clothing.dto.DiscoveryDTO;
import com.clothing.dto.InstantSearchDTO;
import com.clothing.dto.ProductSearchDTO;
import com.clothing.dto.SearchResponseDTO;
import com.clothing.entity.Product;
import com.clothing.entity.ProductImage;
import com.clothing.entity.ProductVariant;
import com.clothing.repository.ProductRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class ProductSearchService {

    private static final Logger log = LoggerFactory.getLogger(ProductSearchService.class);

    private final ProductRepository productRepository;

    // Common synonyms, typo corrections, and abbreviations in clothing commerce
    private static final Map<String, String> SYNONYMS = new HashMap<>();

    static {
        SYNONYMS.put("blk", "black");
        SYNONYMS.put("blak", "black");
        SYNONYMS.put("blck", "black");
        SYNONYMS.put("wht", "white");
        SYNONYMS.put("whte", "white");
        SYNONYMS.put("gry", "grey");
        SYNONYMS.put("blu", "blue");
        SYNONYMS.put("tshrt", "tshirt");
        SYNONYMS.put("t-shirt", "tshirt");
        SYNONYMS.put("t-shirts", "tshirt");
        SYNONYMS.put("tshirts", "tshirt");
        SYNONYMS.put("tee", "tshirt");
        SYNONYMS.put("tees", "tshirt");
        SYNONYMS.put("shrt", "shirt");
        SYNONYMS.put("shrts", "shirt");
        SYNONYMS.put("shirts", "shirt");
        SYNONYMS.put("mens", "men");
        SYNONYMS.put("men's", "men");
        SYNONYMS.put("man", "men");
        SYNONYMS.put("womens", "women");
        SYNONYMS.put("women's", "women");
        SYNONYMS.put("woman", "women");
        SYNONYMS.put("shoe", "footwear");
        SYNONYMS.put("shoes", "footwear");
        SYNONYMS.put("sneaker", "footwear");
        SYNONYMS.put("sneakers", "footwear");
        SYNONYMS.put("pant", "bottomwear");
        SYNONYMS.put("pants", "bottomwear");
        SYNONYMS.put("trouser", "bottomwear");
        SYNONYMS.put("trousers", "bottomwear");
        SYNONYMS.put("jean", "jeans");
        SYNONYMS.put("watch", "watches");
        SYNONYMS.put("perfume", "fragrance");
        SYNONYMS.put("deo", "fragrance");
        SYNONYMS.put("deodorant", "fragrance");
    }

    public ProductSearchService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    /**
     * Executes intelligent, typo-tolerant search ranked by multi-signal relevance.
     */
    public SearchResponseDTO search(
            String rawQuery,
            String gender,
            String masterCategory,
            String subCategory,
            String articleType,
            String baseColour,
            String usage,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            int page,
            int size,
            String sort) {
        return search(rawQuery, gender, masterCategory, subCategory, articleType, baseColour, usage,
                minPrice, maxPrice, page, size, sort, false);
    }

    /**
     * @param exact when true, search the text as typed (the shopper chose "search instead for");
     *              otherwise a misspelled query is corrected and the correction is reported back.
     */
    public SearchResponseDTO search(
            String rawQuery,
            String gender,
            String masterCategory,
            String subCategory,
            String articleType,
            String baseColour,
            String usage,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            int page,
            int size,
            String sort,
            boolean exact) {

        long startTime = System.currentTimeMillis();
        Ranking ranking = rank(rawQuery, gender, masterCategory, subCategory, articleType, baseColour, usage,
                minPrice, maxPrice, sort, exact);
        List<ScoredProduct> scored = ranking.scored();

        // Pagination
        int totalElements = scored.size();
        int totalPages = (int) Math.ceil((double) totalElements / size);
        int fromIndex = Math.min(page * size, totalElements);
        int toIndex = Math.min(fromIndex + size, totalElements);

        List<ProductSearchDTO> pageContent = scored.subList(fromIndex, toIndex).stream()
                .map(sp -> mapToDTO(sp.product))
                .collect(Collectors.toList());

        SearchResponseDTO response = new SearchResponseDTO(
                pageContent,
                page,
                size,
                totalElements,
                totalPages,
                page >= totalPages - 1
        );
        response.setFallback(ranking.fallback());
        response.setCorrectedQuery(ranking.correctedQuery());

        long latency = System.currentTimeMillis() - startTime;
        log.info("Intelligent search for '{}' returned {} results in {}ms (page {}/{})",
                rawQuery, totalElements, latency, page + 1, Math.max(1, totalPages));

        return response;
    }

    /**
     * What the header search shows as the shopper types: suggestions, the product types that
     * match, the best few products and the total, with any spelling correction applied.
     */
    public InstantSearchDTO instantSearch(String rawQuery, int limit) {
        String normalized = normalizeQuery(rawQuery);
        if (normalized.length() < 2) {
            return new InstantSearchDTO(rawQuery, null, false, 0, List.of(), List.of(), List.of());
        }
        Ranking ranking = rank(rawQuery, null, null, null, null, null, null, null, null, "recommended", false);

        List<DiscoveryDTO.Facet> types = List.of();
        if (!ranking.fallback()) {
            // Only the strong matches: a colour word alone should not pull in watches for "black shirt".
            double cutoff = ranking.scored().isEmpty() ? 0 : ranking.scored().get(0).score * 0.6;
            Map<String, Long> counts = new LinkedHashMap<>();
            ranking.scored().stream().filter(sp -> sp.score >= cutoff).limit(200).forEach(sp -> {
                if (sp.product.getArticleType() != null) counts.merge(sp.product.getArticleType(), 1L, Long::sum);
            });
            types = counts.entrySet().stream()
                    .sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
                    .limit(4)
                    .map(e -> new DiscoveryDTO.Facet(e.getKey(), ProductDiscoveryService.prettyType(e.getKey()), e.getValue()))
                    .toList();
        }
        List<ProductSearchDTO> products = ranking.scored().stream()
                .limit(Math.max(1, Math.min(limit, 12)))
                .map(sp -> mapToDTO(sp.product))
                .toList();
        String forSuggestions = ranking.correctedQuery() != null ? ranking.correctedQuery() : rawQuery;
        return new InstantSearchDTO(
                rawQuery,
                ranking.correctedQuery(),
                ranking.fallback(),
                ranking.fallback() ? 0 : ranking.scored().size(),
                getSuggestions(forSuggestions),
                types,
                products);
    }

    private record Ranking(List<ScoredProduct> scored, boolean fallback, String correctedQuery) {}

    private Ranking rank(
            String rawQuery,
            String gender,
            String masterCategory,
            String subCategory,
            String articleType,
            String baseColour,
            String usage,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String sort,
            boolean exact) {

        String normalizedQuery = normalizeQuery(rawQuery);

        // Fetch candidates from PostgreSQL database
        List<Product> allActive = productRepository.findAll().stream()
                .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        // Misspelled words are replaced by the closest catalog word ("jeens" -> "jeans").
        String correctedQuery = exact ? null : correctQuery(normalizedQuery, vocabulary(allActive), false);
        String effectiveQuery = correctedQuery != null ? correctedQuery : normalizedQuery;
        List<String> queryTokens = tokenizeAndExpand(effectiveQuery);

        // Score each product
        List<ScoredProduct> scored = new ArrayList<>();
        List<Product> filtered = new ArrayList<>();
        for (Product p : allActive) {
            // Apply hard filters first if supplied
            if (gender != null && !gender.isBlank() && !gender.equalsIgnoreCase("ALL")) {
                if (!p.getGender().equalsIgnoreCase(gender) && !"Unisex".equalsIgnoreCase(p.getGender())) {
                    continue;
                }
            }
            if (masterCategory != null && !masterCategory.isBlank() && !masterCategory.equalsIgnoreCase("ALL")) {
                if (p.getMasterCategory() == null || !p.getMasterCategory().equalsIgnoreCase(masterCategory)) {
                    continue;
                }
            }
            if (subCategory != null && !subCategory.isBlank() && !subCategory.equalsIgnoreCase("ALL")) {
                if (p.getSubCategory() == null || !p.getSubCategory().equalsIgnoreCase(subCategory)) {
                    continue;
                }
            }
            if (articleType != null && !articleType.isBlank() && !articleType.equalsIgnoreCase("ALL")) {
                if (p.getArticleType() == null || !p.getArticleType().equalsIgnoreCase(articleType)) {
                    continue;
                }
            }
            if (baseColour != null && !baseColour.isBlank() && !baseColour.equalsIgnoreCase("ALL")) {
                if (p.getBaseColour() == null || !p.getBaseColour().equalsIgnoreCase(baseColour)) {
                    continue;
                }
            }
            if (usage != null && !usage.isBlank() && !usage.equalsIgnoreCase("ALL")) {
                if (p.getUsageCategory() == null || !p.getUsageCategory().equalsIgnoreCase(usage)) {
                    continue;
                }
            }
            if (minPrice != null && p.getBasePrice().compareTo(minPrice) < 0) {
                continue;
            }
            if (maxPrice != null && p.getBasePrice().compareTo(maxPrice) > 0) {
                continue;
            }
            filtered.add(p);

            // Calculate relevance score
            double score = calculateRelevanceScore(p, effectiveQuery, queryTokens);
            if (effectiveQuery.isEmpty() || score > 0.0) {
                scored.add(new ScoredProduct(p, score));
            }
        }

        boolean isFallback = false;

        // Nothing matched: offer the closest pieces (by spelling of type and name), then popular ones.
        if (scored.isEmpty() && !normalizedQuery.isEmpty()) {
            log.info("No exact/fuzzy matches found for '{}'. Initiating fallback recommendations.", normalizedQuery);
            isFallback = true;
            correctedQuery = null;
            String[] rawTokens = normalizedQuery.split("\\s+");
            for (Product p : filtered) {
                double closeness = 0.0;
                String type = p.getArticleType() != null ? p.getArticleType().toLowerCase() : "";
                String name = p.getName() != null ? p.getName().toLowerCase() : "";
                for (String token : rawTokens) {
                    if (token.length() < 3) continue;
                    closeness = Math.max(closeness, stringSimilarity(token, type));
                    for (String word : name.split("\\s+")) {
                        closeness = Math.max(closeness, stringSimilarity(token, word));
                    }
                }
                double fallbackScore = 1.0 + (closeness >= 0.5 ? closeness * 10.0 : 0.0);
                if ("BESTSELLER".equalsIgnoreCase(p.getBadge()) || "NEW".equalsIgnoreCase(p.getBadge())) {
                    fallbackScore += 2.0;
                }
                scored.add(new ScoredProduct(p, fallbackScore));
            }
        }

        // Sorting
        if ("price_asc".equalsIgnoreCase(sort)) {
            scored.sort(Comparator.comparing(sp -> sp.product.getBasePrice()));
        } else if ("price_desc".equalsIgnoreCase(sort)) {
            scored.sort((a, b) -> b.product.getBasePrice().compareTo(a.product.getBasePrice()));
        } else if ("newest".equalsIgnoreCase(sort)) {
            scored.sort((a, b) -> Integer.compare(
                    b.product.getReleaseYear() != null ? b.product.getReleaseYear() : 0,
                    a.product.getReleaseYear() != null ? a.product.getReleaseYear() : 0
            ));
        } else {
            // Default: Sort by relevance score descending
            scored.sort((a, b) -> Double.compare(b.score, a.score));
        }

        return new Ranking(scored, isFallback, correctedQuery);
    }

    /**
     * Autocomplete suggestions built from the live catalog: product types and the colour, gender
     * and occasion phrases that have stock behind them, most common first. Misspelled input is
     * corrected first, so "blak shrit" still suggests "Black Shirts".
     */
    public List<String> getSuggestions(String query) {
        if (query == null || query.trim().length() < 2) {
            return Collections.emptyList();
        }

        String normalized = normalizeQuery(query);
        List<Product> products = productRepository.findAll().stream()
                .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()))
                .toList();

        Set<String> suggestions = new LinkedHashSet<>(phraseSuggestions(normalized, products));
        if (suggestions.size() < 3) {
            String corrected = correctQuery(normalized, vocabulary(products), true);
            if (corrected != null) {
                suggestions.addAll(phraseSuggestions(corrected, products));
            }
        }

        // Shopper words the catalog doesn't use ("sneakers", "trousers", "deo"), including
        // half-typed ones: offer the catalog's own product types for the expanded term.
        if (suggestions.size() < 4 && !normalized.contains(" ")) {
            String expanded = SYNONYMS.getOrDefault(normalized, completePartialTerm(normalized));
            if (expanded != null && !expanded.equals(normalized)) {
                Map<String, Integer> typeCounts = new LinkedHashMap<>();
                for (Product p : products) {
                    if (p.getArticleType() == null) continue;
                    boolean match = Stream.of(p.getMasterCategory(), p.getSubCategory(), p.getArticleType())
                            .filter(Objects::nonNull)
                            .map(v -> v.toLowerCase().replace("-", ""))
                            .anyMatch(v -> v.contains(expanded));
                    if (match) typeCounts.merge(p.getArticleType(), 1, Integer::sum);
                }
                typeCounts.entrySet().stream()
                        .sorted((a, b) -> b.getValue() - a.getValue())
                        .limit(4)
                        .forEach(e -> suggestions.add(ProductDiscoveryService.prettyType(e.getKey())));
            }
        }

        // Product names that start with the text (brands, collections), when phrases are few.
        if (suggestions.size() < 4) {
            for (Product p : products) {
                if (p.getName() != null && p.getName().toLowerCase().startsWith(normalized)) {
                    suggestions.add(p.getName());
                }
                if (suggestions.size() >= 6) break;
            }
        }

        return suggestions.stream().limit(8).toList();
    }

    /**
     * Catalog phrases whose words cover every query word: whole words, abbreviations through the
     * synonym list, and the last word as a prefix since the shopper may still be typing.
     */
    private List<String> phraseSuggestions(String normalized, List<Product> products) {
        String[] words = normalized.split("\\s+");
        if (words.length == 0 || normalized.isBlank()) return List.of();

        Map<String, Integer> phrases = new HashMap<>();
        for (Product p : products) {
            String type = p.getArticleType();
            if (type == null || type.isBlank()) continue;
            String pretty = ProductDiscoveryService.prettyType(type);
            phrases.merge(pretty, 1, Integer::sum);
            if (p.getBaseColour() != null && !p.getBaseColour().isBlank()) {
                phrases.merge(p.getBaseColour() + " " + pretty, 1, Integer::sum);
            }
            if (p.getGender() != null && !p.getGender().isBlank() && !"Unisex".equalsIgnoreCase(p.getGender())) {
                phrases.merge(p.getGender() + " " + pretty, 1, Integer::sum);
            }
            String occasion = p.getUsageCategory();
            if (occasion != null && !occasion.isBlank() && !pretty.toLowerCase().contains(occasion.toLowerCase())) {
                phrases.merge(occasion + " " + pretty, 1, Integer::sum);
            }
        }

        record Match(String phrase, boolean startsWith, int extraWords, int count) {}
        List<Match> matches = new ArrayList<>();
        for (Map.Entry<String, Integer> e : phrases.entrySet()) {
            List<String> phraseWords = new ArrayList<>();
            for (String w : e.getKey().toLowerCase().split("\\s+")) phraseWords.add(w.replace("-", ""));
            boolean all = true;
            for (int i = 0; i < words.length && all; i++) {
                String word = words[i].replace("-", "");
                String alias = SYNONYMS.get(word);
                boolean last = i == words.length - 1;
                int hit = -1;
                for (int j = 0; j < phraseWords.size() && hit < 0; j++) {
                    String pw = phraseWords.get(j);
                    if (pw.equals(word) || (last && pw.startsWith(word))
                            || (alias != null && pw.startsWith(alias))
                            || (word.length() > 3 && word.endsWith("s") && pw.startsWith(word.substring(0, word.length() - 1)))) {
                        hit = j;
                    }
                }
                if (hit < 0) {
                    all = false;
                } else {
                    phraseWords.remove(hit);
                }
            }
            if (all) {
                matches.add(new Match(e.getKey(), e.getKey().toLowerCase().replace("-", "")
                        .startsWith(normalized.replace("-", "")), phraseWords.size(), e.getValue()));
            }
        }
        matches.sort(Comparator.comparing((Match m) -> !m.startsWith())
                .thenComparingInt(Match::extraWords)
                .thenComparing(Comparator.comparingInt(Match::count).reversed()));
        return matches.stream().limit(6).map(Match::phrase).toList();
    }

    // ---- Spelling correction -------------------------------------------------------------

    /** Everyday words shoppers use that the catalog understands through the synonym list. */
    private static final Set<String> SHOPPER_WORDS = Set.of(
            "sneaker", "sneakers", "trouser", "trousers", "pant", "pants", "perfume", "deodorant",
            "tshirt", "tshirts", "tee", "tees", "shoe", "shoes", "jeans", "watch", "watches",
            "men", "mens", "women", "womens", "man", "woman");

    private record Vocabulary(Map<String, Integer> counts, int catalogSize, long builtAt) {}

    private volatile Vocabulary vocabularyCache;

    /** Word frequencies across names, types, colours, categories and occasions (cached briefly). */
    private Map<String, Integer> vocabulary(List<Product> products) {
        Vocabulary cached = vocabularyCache;
        if (cached != null && cached.catalogSize() == products.size()
                && System.currentTimeMillis() - cached.builtAt() < 5 * 60_000L) {
            return cached.counts();
        }
        Map<String, Integer> counts = new HashMap<>();
        for (Product p : products) {
            addWords(counts, p.getName(), 1);
            for (String attribute : new String[] { p.getArticleType(), p.getBaseColour(), p.getSubCategory(),
                    p.getMasterCategory(), p.getUsageCategory(), p.getGender(), p.getSeason() }) {
                addWords(counts, attribute, 3);
            }
        }
        for (String w : SHOPPER_WORDS) counts.merge(w, 50, Integer::sum);
        vocabularyCache = new Vocabulary(counts, products.size(), System.currentTimeMillis());
        return counts;
    }

    private static void addWords(Map<String, Integer> counts, String text, int weight) {
        if (text == null) return;
        for (String w : text.toLowerCase().replace("-", "").split("[^a-z]+")) {
            if (w.length() >= 3) counts.merge(w, weight, Integer::sum);
        }
    }

    /**
     * Replaces words the catalog doesn't know with the closest word it does ("jeens" -> "jeans",
     * "shrit" -> "shirt"). Returns null when nothing needed changing.
     *
     * @param typing treat the last word as possibly unfinished (only correct it if it can't be completed)
     */
    String correctQuery(String normalized, Map<String, Integer> vocabulary, boolean typing) {
        if (normalized == null || normalized.isBlank()) return null;
        String[] tokens = normalized.split("\\s+");
        boolean changed = false;
        for (int i = 0; i < tokens.length; i++) {
            String t = tokens[i].replace("-", "");
            if (t.length() < 3 || !t.chars().allMatch(Character::isLetter)) continue;
            if (vocabulary.containsKey(t) || SYNONYMS.containsKey(t) || completePartialTerm(t) != null) continue;
            if (t.endsWith("s") && vocabulary.containsKey(t.substring(0, t.length() - 1))) continue;
            if (vocabulary.containsKey(t + "s")) continue;
            boolean last = i == tokens.length - 1;
            if (last && (typing || t.length() <= 4) && vocabulary.keySet().stream().anyMatch(w -> w.startsWith(t))) continue;

            int allowed = t.length() <= 4 ? 1 : t.length() <= 7 ? 2 : 3;
            String best = null;
            int bestDistance = Integer.MAX_VALUE;
            int bestCount = -1;
            for (Map.Entry<String, Integer> e : vocabulary.entrySet()) {
                String w = e.getKey();
                if (Math.abs(w.length() - t.length()) > allowed) continue;
                int d = editDistance(t, w, allowed);
                if (d > allowed) continue;
                if (d < bestDistance || (d == bestDistance && e.getValue() > bestCount)) {
                    best = w;
                    bestDistance = d;
                    bestCount = e.getValue();
                }
            }
            if (best != null) {
                tokens[i] = best;
                changed = true;
            }
        }
        if (!changed) return null;
        // When showing a correction, spell out abbreviations too ("blak shrit" -> "black shirt").
        for (int i = 0; i < tokens.length; i++) {
            String full = SYNONYMS.get(tokens[i]);
            if (full != null && full.length() > tokens[i].length() && vocabulary.containsKey(full)) {
                tokens[i] = full;
            }
        }
        return String.join(" ", tokens);
    }

    /** Edit distance counting a swap of two neighbouring letters as one edit; stops early past {@code max}. */
    static int editDistance(String a, String b, int max) {
        int n = a.length(), m = b.length();
        int[][] d = new int[n + 1][m + 1];
        for (int i = 0; i <= n; i++) d[i][0] = i;
        for (int j = 0; j <= m; j++) d[0][j] = j;
        for (int i = 1; i <= n; i++) {
            int rowMin = Integer.MAX_VALUE;
            for (int j = 1; j <= m; j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                d[i][j] = Math.min(Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1), d[i - 1][j - 1] + cost);
                if (i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) {
                    d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
                }
                rowMin = Math.min(rowMin, d[i][j]);
            }
            if (rowMin > max) return max + 1;
        }
        return d[n][m];
    }

    /**
     * Multi-signal relevance scoring algorithm.
     */
    private double calculateRelevanceScore(Product p, String fullQuery, List<String> tokens) {
        if (fullQuery.isEmpty()) {
            return 1.0;
        }

        double score = 0.0;
        String name = p.getName() != null ? p.getName().toLowerCase() : "";
        String masterCat = p.getMasterCategory() != null ? p.getMasterCategory().toLowerCase() : "";
        String subCat = p.getSubCategory() != null ? p.getSubCategory().toLowerCase() : "";
        String articleType = p.getArticleType() != null ? p.getArticleType().toLowerCase() : "";
        String color = p.getBaseColour() != null ? p.getBaseColour().toLowerCase() : "";
        String gender = p.getGender() != null ? p.getGender().toLowerCase() : "";
        String usage = p.getUsageCategory() != null ? p.getUsageCategory().toLowerCase() : "";
        String searchable = p.getSearchableContent() != null ? p.getSearchableContent() : "";

        // 1. Exact phrase in product name
        if (name.equalsIgnoreCase(fullQuery)) {
            score += 120.0;
        } else if (name.contains(fullQuery)) {
            score += 60.0;
        }

        // 2. Product name starts with query
        if (name.startsWith(fullQuery)) {
            score += 40.0;
        }

        // 3. Multi-token evaluation
        int matchedTokens = 0;
        for (String token : tokens) {
            boolean matched = false;

            if (name.contains(token)) {
                score += 25.0;
                matched = true;
            }
            if (articleType.contains(token) || token.contains(articleType)) {
                score += 35.0;
                matched = true;
                // The type itself ("shirt" -> Shirts) beats a type that merely contains it (T-shirts).
                if (articleType.equals(token) || articleType.equals(token + "s")) {
                    score += 15.0;
                }
            }
            if (color.contains(token) || token.contains(color)) {
                score += 30.0;
                matched = true;
            }
            if (gender.equalsIgnoreCase(token) || (token.equals("men") && gender.equals("men")) || (token.equals("women") && gender.equals("women"))) {
                score += 25.0;
                matched = true;
            }
            if (masterCat.contains(token) || subCat.contains(token)) {
                score += 15.0;
                matched = true;
            }
            if (usage.contains(token)) {
                score += 20.0;
                matched = true;
            }
            if (!matched && searchable.contains(token)) {
                score += 10.0;
                matched = true;
            }

            // Fuzzy / Trigram typo tolerance check if token not matched exactly
            if (!matched) {
                double fuzzyScore = calculateFuzzyBonus(token, name, articleType, color);
                if (fuzzyScore > 0.0) {
                    score += fuzzyScore;
                    matched = true;
                }
            }

            if (matched) {
                matchedTokens++;
            }
        }

        // Token completeness bonus
        if (!tokens.isEmpty() && matchedTokens == tokens.size()) {
            score += 30.0;
        }

        return score;
    }

    /**
     * Trigram and edit-distance fuzzy scoring for typo tolerance.
     */
    private double calculateFuzzyBonus(String queryToken, String name, String articleType, String color) {
        if (queryToken.length() < 3) return 0.0;

        // Check against color (e.g. "blak" vs "black", "blu" vs "blue")
        if (!color.isEmpty() && stringSimilarity(queryToken, color) >= 0.72) {
            return 25.0;
        }

        // Check against articleType (e.g. "shrt" vs "shirt", "tshrt" vs "tshirts")
        if (!articleType.isEmpty() && stringSimilarity(queryToken, articleType) >= 0.70) {
            return 25.0;
        }

        // Check individual words in product title
        String[] nameWords = name.split("\\s+");
        for (String word : nameWords) {
            if (word.length() >= 3 && stringSimilarity(queryToken, word) >= 0.75) {
                return 20.0;
            }
        }

        return 0.0;
    }

    /**
     * Computes similarity ratio between 0.0 and 1.0 (Levenshtein distance based).
     */
    public double stringSimilarity(String s1, String s2) {
        if (s1 == null || s2 == null) return 0.0;
        String a = s1.toLowerCase().trim();
        String b = s2.toLowerCase().trim();
        if (a.equals(b)) return 1.0;

        int lenA = a.length();
        int lenB = b.length();
        if (lenA == 0 || lenB == 0) return 0.0;

        int[][] dp = new int[lenA + 1][lenB + 1];
        for (int i = 0; i <= lenA; i++) dp[i][0] = i;
        for (int j = 0; j <= lenB; j++) dp[0][j] = j;

        for (int i = 1; i <= lenA; i++) {
            for (int j = 1; j <= lenB; j++) {
                int cost = (a.charAt(i - 1) == b.charAt(j - 1)) ? 0 : 1;
                dp[i][j] = Math.min(
                        Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1),
                        dp[i - 1][j - 1] + cost
                );
            }
        }

        int maxLen = Math.max(lenA, lenB);
        return 1.0 - ((double) dp[lenA][lenB] / maxLen);
    }

    /**
     * Normalizes query string (lowercase, whitespace, punctuation).
     */
    public String normalizeQuery(String raw) {
        if (raw == null) return "";
        return raw.toLowerCase()
                .replaceAll("[^a-z0-9\\s-]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    /**
     * Tokenizes normalized query and expands synonyms/abbreviations.
     */
    private List<String> tokenizeAndExpand(String normalized) {
        if (normalized.isEmpty()) return Collections.emptyList();

        List<String> result = new ArrayList<>();
        String[] tokens = normalized.split("\\s+");

        for (String t : tokens) {
            String trimmed = t.trim();
            if (trimmed.isEmpty()) continue;

            // Check synonym map
            String completed = SYNONYMS.containsKey(trimmed) ? null : completePartialTerm(trimmed);
            if (SYNONYMS.containsKey(trimmed)) {
                result.add(SYNONYMS.get(trimmed));
            } else if (completed != null) {
                // A half-typed word stands for the term it starts; its fragment would only add
                // look-alike matches ("sneak" ~ "speak").
                result.add(completed);
            } else {
                // Also check singular form if ends with 's' and not 'ss'
                if (trimmed.endsWith("s") && !trimmed.endsWith("ss") && trimmed.length() > 3) {
                    String singular = trimmed.substring(0, trimmed.length() - 1);
                    if (SYNONYMS.containsKey(singular)) {
                        result.add(SYNONYMS.get(singular));
                    } else {
                        result.add(singular);
                    }
                }
                result.add(trimmed);
            }
        }

        return result;
    }

    /**
     * Live search sends half-typed words ("sneak", "trous", "deod"). When a token of four or more
     * letters is the start of exactly one known term, search for that term's expansion instead.
     */
    static String completePartialTerm(String token) {
        if (token.length() < 4) return null;
        Set<String> targets = new LinkedHashSet<>();
        for (Map.Entry<String, String> e : SYNONYMS.entrySet()) {
            if (e.getKey().startsWith(token) && !e.getKey().equals(token)) {
                targets.add(e.getValue());
            }
        }
        if (targets.size() != 1) return null;
        String target = targets.iterator().next();
        return target.equals(token) ? null : target;
    }

    public ProductSearchDTO mapToDTO(Product p) {
        ProductSearchDTO dto = new ProductSearchDTO();
        dto.setId(p.getId());
        dto.setExternalProductId(p.getExternalProductId());
        dto.setName(p.getName());
        dto.setSlug(p.getSlug());
        dto.setDescription(p.getDescription());
        dto.setGender(p.getGender());
        dto.setMasterCategory(p.getMasterCategory());
        dto.setSubCategory(p.getSubCategory());
        dto.setArticleType(p.getArticleType());
        dto.setBaseColour(p.getBaseColour());
        dto.setSeason(p.getSeason());
        dto.setReleaseYear(p.getReleaseYear());
        dto.setUsageCategory(p.getUsageCategory());
        dto.setBasePrice(p.getBasePrice());
        dto.setCompareAtPrice(p.getCompareAtPrice());
        dto.setBadge(p.getBadge());
        dto.setStatus(p.getStatus());

        // Images
        List<String> images = p.getImages().stream()
                .map(ProductImage::getImageUrl)
                .collect(Collectors.toList());
        if (images.isEmpty() && p.getExternalProductId() != null) {
            images = List.of("/images/" + p.getExternalProductId() + ".jpg");
        }
        dto.setImages(images);
        dto.setImageUrl(!images.isEmpty() ? images.get(0) : "/images/15970.jpg");

        // Variants / Sizes & Inventory
        List<String> sizes = p.getVariants().stream()
                .map(ProductVariant::getSize)
                .distinct()
                .collect(Collectors.toList());
        int totalStock = p.getVariants().stream()
                .mapToInt(v -> v.getStock() != null ? v.getStock() : 0)
                .sum();
        dto.setAvailableSizes(sizes);
        dto.setInventory(totalStock);

        return dto;
    }
}
