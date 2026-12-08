package com.clothing.service;

import com.clothing.dto.DiscoveryDTO;
import com.clothing.dto.DiscoveryDTO.Facet;
import com.clothing.dto.DiscoveryDTO.PriceBand;
import com.clothing.dto.ProductSearchDTO;
import com.clothing.dto.RecommendationDTO;
import com.clothing.dto.RecommendationDTO.Item;
import com.clothing.dto.RecommendationDTO.Section;
import com.clothing.entity.Product;
import com.clothing.entity.ProductVariant;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ProductRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Catalog discovery for the shopping assistant: live "what's new / what's selling"
 * rails, filter facets that only offer options with stock behind them, and
 * personalised recommendations built from what the shopper has shown interest in.
 *
 * Everything is derived from the product catalog and real order history; nothing
 * here reads customers' chat text.
 */
@Service
public class ProductDiscoveryService {

    static final int RAIL_SIZE = 8;
    static final int MAX_SEEDS_PER_SIGNAL = 20;
    private static final int TRENDING_WINDOW_DAYS = 90;
    private static final int MAX_FACETS = 10;
    private static final int MAX_POPULAR_SEARCHES = 8;

    /** What tends to be bought alongside a sub-category, for "complete the look", strongest pairing first. */
    private static final Map<String, List<String>> COMPLEMENTS = Map.ofEntries(
            Map.entry("topwear", List.of("bottomwear", "shoes", "belts", "watches", "eyewear")),
            Map.entry("bottomwear", List.of("topwear", "shoes", "belts", "socks")),
            Map.entry("dress", List.of("shoes", "bags", "jewellery", "watches")),
            Map.entry("shoes", List.of("socks", "bottomwear", "topwear")),
            Map.entry("sandal", List.of("bottomwear", "topwear")),
            Map.entry("flip flops", List.of("bottomwear", "topwear")),
            Map.entry("watches", List.of("belts", "wallets", "topwear")),
            Map.entry("bags", List.of("shoes", "jewellery", "watches")),
            Map.entry("belts", List.of("bottomwear", "wallets", "shoes")),
            Map.entry("innerwear", List.of("socks", "loungewear and nightwear")),
            Map.entry("jewellery", List.of("bags", "watches", "dress")),
            Map.entry("fragrance", List.of("watches", "wallets"))
    );

    /** Sub-categories kept out of storefront highlight rails (still searchable and recommendable). */
    private static final Set<String> BACKSTAGE_SUBCATEGORIES = Set.of(
            "innerwear", "loungewear and nightwear", "fragrance", "skin care", "skin", "lips", "makeup", "nails",
            "bath and body", "hair", "beauty accessories", "free gifts", "vouchers");

    private static final Set<String> NEUTRAL_COLOURS = Set.of("black", "white", "grey", "navy blue", "beige", "brown", "off white");

    public enum Signal {
        CART(3.0), WISHLIST(2.5), VIEWED(2.0), PURCHASED(1.5);

        final double weight;

        Signal(double weight) {
            this.weight = weight;
        }
    }

    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final ProductSearchService productSearchService;

    public ProductDiscoveryService(ProductRepository productRepository,
                                   OrderRepository orderRepository,
                                   ProductSearchService productSearchService) {
        this.productRepository = productRepository;
        this.orderRepository = orderRepository;
        this.productSearchService = productSearchService;
    }

    // ------------------------------------------------------------------
    // Discovery
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public DiscoveryDTO discover(String rawGender) {
        String gender = normalizeGender(rawGender);
        List<Product> all = productRepository.findAll();
        CatalogIndex index = new CatalogIndex(all);
        List<Product> pool = shoppable(all, gender);
        Map<Long, Long> unitsSold = unitsSold(index);

        List<Product> newArrivals = diverse(
                pool.stream().sorted(Comparator.comparingInt(ProductDiscoveryService::showcaseTier).thenComparing(NEWEST_FIRST)).toList(),
                RAIL_SIZE, 2);
        Set<Long> shown = newArrivals.stream().map(Product::getId).collect(Collectors.toSet());
        List<Product> trending = diverse(
                pool.stream()
                        .filter(p -> !shown.contains(p.getId()))
                        .sorted(trendingOrder(unitsSold))
                        .toList(),
                RAIL_SIZE, 2);

        return new DiscoveryDTO(
                gender,
                toDtos(newArrivals),
                toDtos(trending),
                popularSearches(pool, unitsSold),
                facet(pool, Product::getArticleType, ProductDiscoveryService::prettyType),
                facet(pool, Product::getUsageCategory, Function.identity()),
                facet(pool, Product::getBaseColour, Function.identity()),
                priceBands(pool)
        );
    }

    // ------------------------------------------------------------------
    // Recommendations
    // ------------------------------------------------------------------

    /**
     * @param userId   authenticated customer (from the security context) or null for guests;
     *                 used only to read that customer's own purchase history
     * @param viewed   recently viewed product ids, most recent first
     * @param cart     product ids currently in the bag
     * @param wishlist saved product ids
     */
    @Transactional(readOnly = true)
    public RecommendationDTO recommend(Long userId,
                                       List<Long> viewed,
                                       List<Long> cart,
                                       List<Long> wishlist,
                                       String rawGender,
                                       int requestedLimit) {
        int limit = Math.max(4, Math.min(requestedLimit, 12));
        List<Product> all = productRepository.findAll();
        CatalogIndex index = new CatalogIndex(all);

        List<Long> purchased = userId == null
                ? List.of()
                : orderRepository.findRecentlyPurchasedProductIds(userId, PageRequest.of(0, MAX_SEEDS_PER_SIGNAL));

        Map<Long, Seed> seeds = new LinkedHashMap<>();
        addSeeds(seeds, index, cart, Signal.CART);
        addSeeds(seeds, index, wishlist, Signal.WISHLIST);
        addSeeds(seeds, index, viewed, Signal.VIEWED);
        addSeeds(seeds, index, purchased, Signal.PURCHASED);

        String gender = normalizeGender(rawGender);
        if (gender == null) gender = dominantGender(seeds.values());
        Map<Long, Long> unitsSold = unitsSold(index);

        List<Product> pool = shoppable(all, gender).stream()
                .filter(p -> !seeds.containsKey(p.getId()))
                .toList();

        if (seeds.isEmpty()) {
            return coldStart(pool, unitsSold, limit);
        }

        Profile profile = new Profile(seeds.values(), pool);
        List<Scored> similar = new ArrayList<>();
        List<Scored> complements = new ArrayList<>();
        for (Product candidate : pool) {
            double s = profile.similarity(candidate);
            if (s > 0) similar.add(new Scored(candidate, s));
            double c = profile.complement(candidate);
            if (c > 0) complements.add(new Scored(candidate, c));
        }
        similar.sort(Comparator.comparingDouble(Scored::score).reversed().thenComparing(sc -> sc.product().getId()));
        complements.sort(Comparator.comparingDouble(Scored::score).reversed().thenComparing(sc -> sc.product().getId()));

        List<Product> picked = diverse(similar.stream().map(Scored::product).toList(), limit, 3);
        Set<Long> shown = picked.stream().map(Product::getId).collect(Collectors.toCollection(HashSet::new));

        List<Product> looks = diverse(
                complements.stream().map(Scored::product).filter(p -> !shown.contains(p.getId())).toList(),
                Math.min(limit, 6), 2);
        looks.forEach(p -> shown.add(p.getId()));

        List<String> basedOn = basedOn(seeds.values());
        List<Section> sections = new ArrayList<>();
        if (!picked.isEmpty()) {
            sections.add(new Section("for-you", "Picked for you", "Similar in style to what you like",
                    picked.stream().map(p -> new Item(toDto(p), profile.similarityReason(p))).toList()));
        }
        if (!looks.isEmpty()) {
            sections.add(new Section("complete-the-look", "Complete the look", "Pieces that go with what you like",
                    looks.stream().map(p -> new Item(toDto(p), profile.complementReason(p))).toList()));
        }
        if (picked.size() < limit / 2) {
            List<Product> fresh = diverse(
                    pool.stream().filter(p -> !shown.contains(p.getId())).sorted(NEWEST_FIRST).toList(), limit, 2);
            if (!fresh.isEmpty()) {
                sections.add(new Section("new-arrivals", "New arrivals", "Just in",
                        fresh.stream().map(p -> new Item(toDto(p), "New in")).toList()));
            }
        }
        return new RecommendationDTO(true, basedOn, sections);
    }

    private RecommendationDTO coldStart(List<Product> pool, Map<Long, Long> unitsSold, int limit) {
        List<Product> trending = diverse(pool.stream().sorted(trendingOrder(unitsSold)).toList(), limit, 2);
        Set<Long> shown = trending.stream().map(Product::getId).collect(Collectors.toSet());
        List<Product> fresh = diverse(
                pool.stream().filter(p -> !shown.contains(p.getId())).sorted(NEWEST_FIRST).toList(), limit, 2);

        List<Section> sections = new ArrayList<>();
        if (!trending.isEmpty()) {
            sections.add(new Section("trending", "Trending now", "What customers are buying",
                    trending.stream().map(p -> new Item(toDto(p), trendingReason(p, unitsSold))).toList()));
        }
        if (!fresh.isEmpty()) {
            sections.add(new Section("new-arrivals", "New arrivals", "Just in",
                    fresh.stream().map(p -> new Item(toDto(p), "New in")).toList()));
        }
        return new RecommendationDTO(false, List.of(), sections);
    }

    // ------------------------------------------------------------------
    // Building blocks
    // ------------------------------------------------------------------

    record Seed(Product product, Signal signal, double weight) {}

    private record Scored(Product product, double score) {}

    /** Resolves ids sent by clients/orders: storefront ids are the catalog's external ids, admin ids are row ids. */
    static final class CatalogIndex {
        private final Map<Long, Product> byExternalId = new HashMap<>();
        private final Map<Long, Product> byId = new HashMap<>();

        CatalogIndex(List<Product> products) {
            for (Product p : products) {
                if (p.getExternalProductId() != null) byExternalId.put(p.getExternalProductId(), p);
                if (p.getId() != null) byId.put(p.getId(), p);
            }
        }

        Optional<Product> resolve(Long id) {
            if (id == null) return Optional.empty();
            Product p = byExternalId.get(id);
            return Optional.ofNullable(p != null ? p : byId.get(id));
        }
    }

    private void addSeeds(Map<Long, Seed> seeds, CatalogIndex index, List<Long> ids, Signal signal) {
        if (ids == null) return;
        int position = 0;
        for (Long id : ids.stream().limit(MAX_SEEDS_PER_SIGNAL).toList()) {
            Optional<Product> product = index.resolve(id);
            if (product.isEmpty()) continue;
            // Older signals count for less, but never vanish entirely.
            double weight = signal.weight * Math.max(0.4, 1.0 - 0.06 * position++);
            Seed existing = seeds.get(product.get().getId());
            if (existing == null || existing.weight() < weight) {
                seeds.put(product.get().getId(), new Seed(product.get(), signal, weight));
            }
        }
    }

    /** Profile of what the shopper has engaged with, normalised so weights sum to 1. */
    private final class Profile {
        private final List<Seed> seeds;
        private final Map<String, Double> types = new HashMap<>();
        private final Map<String, Double> subCategories = new HashMap<>();
        private final Map<String, Double> usages = new HashMap<>();
        private final Map<String, Double> colours = new HashMap<>();
        private final double averagePrice;
        private final int minYear;
        private final int maxYear;

        Profile(Collection<Seed> seedList, List<Product> pool) {
            this.seeds = seedList.stream().sorted(Comparator.comparingDouble(Seed::weight).reversed()).toList();
            double total = seeds.stream().mapToDouble(Seed::weight).sum();
            double priceSum = 0;
            for (Seed seed : seeds) {
                double w = seed.weight() / total;
                Product p = seed.product();
                types.merge(key(p.getArticleType()), w, Double::sum);
                subCategories.merge(key(p.getSubCategory()), w, Double::sum);
                usages.merge(key(p.getUsageCategory()), w, Double::sum);
                colours.merge(key(p.getBaseColour()), w, Double::sum);
                priceSum += w * price(p);
            }
            this.averagePrice = priceSum;
            IntSummaryStatistics years = pool.stream()
                    .map(Product::getReleaseYear).filter(Objects::nonNull)
                    .mapToInt(Integer::intValue).summaryStatistics();
            this.minYear = years.getCount() > 0 ? years.getMin() : 0;
            this.maxYear = years.getCount() > 0 ? years.getMax() : 0;
        }

        /** Zero unless the candidate shares an article type or sub-category with something the shopper engaged with. */
        double similarity(Product c) {
            double type = types.getOrDefault(key(c.getArticleType()), 0.0);
            double sub = subCategories.getOrDefault(key(c.getSubCategory()), 0.0);
            if (type == 0 && sub == 0) return 0;
            return 3.0 * type + 1.5 * sub
                    + 1.0 * usages.getOrDefault(key(c.getUsageCategory()), 0.0)
                    + 0.5 * colours.getOrDefault(key(c.getBaseColour()), 0.0)
                    + priceAffinity(c) + 0.3 * recency(c);
        }

        double complement(Product c) {
            double score = 0;
            String candidateSub = key(c.getSubCategory());
            for (Map.Entry<String, Double> e : subCategories.entrySet()) {
                int rank = COMPLEMENTS.getOrDefault(e.getKey(), List.of()).indexOf(candidateSub);
                if (rank >= 0) {
                    score += 2.5 * e.getValue() * (1.0 - 0.15 * rank);
                }
            }
            if (score == 0) return 0;
            double neutral = NEUTRAL_COLOURS.contains(key(c.getBaseColour())) ? 0.3 : 0;
            return score + 0.5 * priceAffinity(c) + 0.8 * usages.getOrDefault(key(c.getUsageCategory()), 0.0)
                    + 0.3 * recency(c) + neutral;
        }

        String similarityReason(Product c) {
            Seed match = seeds.stream()
                    .filter(s -> key(s.product().getArticleType()).equals(key(c.getArticleType())))
                    .findFirst()
                    .or(() -> seeds.stream()
                            .filter(s -> key(s.product().getSubCategory()).equals(key(c.getSubCategory())))
                            .findFirst())
                    .orElse(seeds.get(0));
            String name = shortName(match.product().getName());
            return switch (match.signal()) {
                case CART -> "Similar to " + name + " in your bag";
                case WISHLIST -> "Similar to " + name + " you saved";
                case VIEWED -> "Because you viewed " + name;
                case PURCHASED -> "Because you bought " + name;
            };
        }

        String complementReason(Product c) {
            String candidateSub = key(c.getSubCategory());
            return seeds.stream()
                    .filter(s -> COMPLEMENTS.getOrDefault(key(s.product().getSubCategory()), List.of()).contains(candidateSub))
                    .findFirst()
                    .map(s -> "Goes with " + shortName(s.product().getName()))
                    .orElse("Completes the look");
        }

        private double priceAffinity(Product c) {
            if (averagePrice <= 0) return 0;
            return Math.max(0, 1 - Math.abs(price(c) - averagePrice) / averagePrice);
        }

        private double recency(Product c) {
            if (c.getReleaseYear() == null || maxYear <= minYear) return 0;
            return (double) (c.getReleaseYear() - minYear) / (maxYear - minYear);
        }
    }

    /** Active products with stock that fit the gender filter (unisex always fits). */
    static List<Product> shoppable(List<Product> products, String gender) {
        return products.stream()
                .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()))
                .filter(ProductDiscoveryService::inStock)
                .filter(p -> gender == null
                        || gender.equalsIgnoreCase(p.getGender())
                        || "Unisex".equalsIgnoreCase(p.getGender()))
                .toList();
    }

    static boolean inStock(Product p) {
        List<ProductVariant> variants = p.getVariants();
        if (variants == null || variants.isEmpty()) return true;
        return variants.stream().anyMatch(v -> v.getStock() != null && v.getStock() > 0);
    }

    /** Newest first: merchandised NEW badge, then catalog year, then most recently added. */
    static final Comparator<Product> NEWEST_FIRST = Comparator
            .comparing((Product p) -> !"NEW".equalsIgnoreCase(p.getBadge()))
            .thenComparing(Product::getReleaseYear, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(Product::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(Product::getId, Comparator.nullsLast(Comparator.reverseOrder()));

    private static Comparator<Product> trendingOrder(Map<Long, Long> unitsSold) {
        return Comparator
                .comparing((Product p) -> unitsSold.getOrDefault(p.getId(), 0L), Comparator.reverseOrder())
                .thenComparingInt(ProductDiscoveryService::showcaseTier)
                .thenComparing(p -> !"BESTSELLER".equalsIgnoreCase(p.getBadge()))
                .thenComparing(NEWEST_FIRST);
    }

    /**
     * Merchandising order for highlight rails in a clothing store: everyday apparel and footwear (0),
     * then accessories (1), then intimates and personal care (2).
     */
    static int showcaseTier(Product p) {
        if (BACKSTAGE_SUBCATEGORIES.contains(key(p.getSubCategory())) || "personal care".equals(key(p.getMasterCategory()))) {
            return 2;
        }
        String master = key(p.getMasterCategory());
        return master.equals("apparel") || master.equals("footwear") ? 0 : 1;
    }

    private static String trendingReason(Product p, Map<Long, Long> unitsSold) {
        long units = unitsSold.getOrDefault(p.getId(), 0L);
        if (units > 0) return units == 1 ? "Recently bought" : "Bought " + units + " times recently";
        if ("BESTSELLER".equalsIgnoreCase(p.getBadge())) return "Bestseller";
        return "Popular pick";
    }

    /** Units sold per product row id over the trending window, from real orders. */
    private Map<Long, Long> unitsSold(CatalogIndex index) {
        Map<Long, Long> units = new HashMap<>();
        List<Object[]> rows = orderRepository.findTopSellingProductIds(
                LocalDateTime.now().minusDays(TRENDING_WINDOW_DAYS), PageRequest.of(0, 200));
        for (Object[] row : rows) {
            Long productId = row[0] == null ? null : ((Number) row[0]).longValue();
            long qty = row[1] == null ? 0 : ((Number) row[1]).longValue();
            index.resolve(productId).ifPresent(p -> units.merge(p.getId(), qty, Long::sum));
        }
        return units;
    }

    /** Takes items in order while capping how many share an article type, then tops up if short. */
    static List<Product> diverse(List<Product> ordered, int size, int maxPerType) {
        List<Product> picked = new ArrayList<>();
        List<Product> skipped = new ArrayList<>();
        Map<String, Integer> perType = new HashMap<>();
        for (Product p : ordered) {
            if (picked.size() >= size) break;
            String type = key(p.getArticleType());
            if (perType.getOrDefault(type, 0) < maxPerType) {
                picked.add(p);
                perType.merge(type, 1, Integer::sum);
            } else {
                skipped.add(p);
            }
        }
        for (Product p : skipped) {
            if (picked.size() >= size) break;
            picked.add(p);
        }
        return picked;
    }

    /** Search ideas people actually act on: weighted by units sold, backed by enough stock to show results. */
    private static List<Facet> popularSearches(List<Product> pool, Map<Long, Long> unitsSold) {
        Map<String, double[]> scores = new HashMap<>(); // query -> [score, count]
        Map<String, String> labels = new HashMap<>();
        Map<String, String> typeOf = new HashMap<>();
        for (Product p : pool) {
            String type = p.getArticleType();
            if (type == null || type.isBlank() || showcaseTier(p) == 2) continue;
            double weight = 1 + 5.0 * unitsSold.getOrDefault(p.getId(), 0L);
            String pretty = prettyType(type);
            addSearch(scores, labels, typeOf, type, pretty, type, weight);
            if (p.getBaseColour() != null && !p.getBaseColour().isBlank()) {
                addSearch(scores, labels, typeOf, p.getBaseColour() + " " + type, p.getBaseColour() + " " + pretty, type, weight);
            }
            String usage = p.getUsageCategory();
            if (usage != null && !usage.isBlank() && !"Casual".equalsIgnoreCase(usage)
                    && !type.toLowerCase(Locale.ROOT).contains(usage.toLowerCase(Locale.ROOT))) {
                addSearch(scores, labels, typeOf, usage + " " + type, usage + " " + pretty, type, weight);
            }
        }
        Comparator<Map.Entry<String, double[]>> byScore =
                Comparator.comparingDouble((Map.Entry<String, double[]> e) -> e.getValue()[0]).reversed()
                        .thenComparing(e -> e.getKey());
        // Plain types ("Watches") and specific ideas ("Black T-shirts") are ranked separately and
        // interleaved, otherwise broad types always outscore the more useful specific searches.
        Iterator<String> plain = scores.entrySet().stream()
                .filter(e -> e.getValue()[1] >= 2 && e.getKey().equals(typeOf.get(e.getKey())))
                .sorted(byScore).map(Map.Entry::getKey).iterator();
        Iterator<String> specific = scores.entrySet().stream()
                .filter(e -> e.getValue()[1] >= 2 && !e.getKey().equals(typeOf.get(e.getKey())))
                .sorted(byScore).map(Map.Entry::getKey).iterator();

        List<Facet> out = new ArrayList<>();
        Map<String, Integer> perType = new HashMap<>();
        boolean takePlain = true;
        while (out.size() < MAX_POPULAR_SEARCHES && (plain.hasNext() || specific.hasNext())) {
            Iterator<String> source = (takePlain && plain.hasNext()) || !specific.hasNext() ? plain : specific;
            takePlain = !takePlain;
            String query = source.next();
            String type = key(typeOf.get(query));
            if (perType.getOrDefault(type, 0) >= 2) continue;
            perType.merge(type, 1, Integer::sum);
            out.add(new Facet(query, labels.get(query), (long) scores.get(query)[1]));
        }
        return out;
    }

    private static void addSearch(Map<String, double[]> scores, Map<String, String> labels, Map<String, String> typeOf,
                                  String query, String label, String type, double weight) {
        double[] entry = scores.computeIfAbsent(query, k -> new double[2]);
        entry[0] += weight;
        entry[1] += 1;
        labels.putIfAbsent(query, label);
        typeOf.putIfAbsent(query, type);
    }

    private static List<Facet> facet(List<Product> pool, Function<Product, String> field, Function<String, String> label) {
        Map<String, Long> counts = pool.stream()
                .map(field)
                .filter(v -> v != null && !v.isBlank())
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        return counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(e -> e.getKey()))
                .limit(MAX_FACETS)
                .map(e -> new Facet(e.getKey(), label.apply(e.getKey()), e.getValue()))
                .toList();
    }

    /** Four bands cut at the catalog's own quartiles (rounded to ₹500), so each holds a fair share of stock. */
    static List<PriceBand> priceBands(List<Product> pool) {
        List<BigDecimal> prices = pool.stream()
                .map(Product::getBasePrice).filter(Objects::nonNull).sorted().toList();
        if (prices.isEmpty()) return List.of();
        BigDecimal lowest = prices.get(0);
        BigDecimal highest = prices.get(prices.size() - 1);
        TreeSet<BigDecimal> cuts = new TreeSet<>();
        for (double q : new double[]{0.25, 0.5, 0.75}) {
            BigDecimal raw = prices.get((int) Math.floor(q * (prices.size() - 1)));
            BigDecimal rounded = raw.divide(BigDecimal.valueOf(500), 0, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(500));
            if (rounded.compareTo(lowest) > 0 && rounded.compareTo(highest) <= 0) cuts.add(rounded);
        }
        List<BigDecimal> edges = new ArrayList<>(cuts);
        List<PriceBand> bands = new ArrayList<>();
        BigDecimal cent = new BigDecimal("0.01");
        for (int i = 0; i <= edges.size(); i++) {
            BigDecimal min = i == 0 ? null : edges.get(i - 1);
            BigDecimal max = i == edges.size() ? null : edges.get(i).subtract(cent);
            long count = prices.stream()
                    .filter(p -> (min == null || p.compareTo(min) >= 0) && (max == null || p.compareTo(max) <= 0))
                    .count();
            if (count == 0) continue;
            String label;
            if (min == null) label = "Under " + inr(edges.isEmpty() ? highest : edges.get(0));
            else if (max == null) label = inr(min) + " & above";
            else label = inr(min) + " – " + inr(edges.get(i));
            bands.add(new PriceBand(label, min, max, count));
        }
        if (edges.isEmpty()) {
            return List.of(new PriceBand("All prices", null, null, prices.size()));
        }
        return bands;
    }

    private String dominantGender(Collection<Seed> seeds) {
        Map<String, Double> weights = new HashMap<>();
        double total = 0;
        for (Seed s : seeds) {
            String g = s.product().getGender();
            if (g == null || "Unisex".equalsIgnoreCase(g)) continue;
            weights.merge(g, s.weight(), Double::sum);
            total += s.weight();
        }
        if (total == 0) return null;
        final double sum = total;
        return weights.entrySet().stream()
                .filter(e -> e.getValue() / sum >= 0.6)
                .map(Map.Entry::getKey)
                .findFirst()
                .orElse(null);
    }

    private static List<String> basedOn(Collection<Seed> seeds) {
        EnumSet<Signal> present = EnumSet.noneOf(Signal.class);
        seeds.forEach(s -> present.add(s.signal()));
        List<String> out = new ArrayList<>();
        if (present.contains(Signal.CART)) out.add("your bag");
        if (present.contains(Signal.WISHLIST)) out.add("saved items");
        if (present.contains(Signal.VIEWED)) out.add("recently viewed");
        if (present.contains(Signal.PURCHASED)) out.add("past orders");
        return out;
    }

    static String normalizeGender(String raw) {
        if (raw == null) return null;
        return switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "men", "man", "male" -> "Men";
            case "women", "woman", "female" -> "Women";
            case "boys" -> "Boys";
            case "girls" -> "Girls";
            case "unisex" -> "Unisex";
            default -> null;
        };
    }

    static String prettyType(String articleType) {
        if (articleType == null) return "";
        return switch (articleType) {
            case "Tshirts" -> "T-shirts";
            case "Perfume and Body Mist" -> "Perfumes";
            default -> articleType;
        };
    }

    static String shortName(String name) {
        if (name == null) return "this piece";
        if (name.length() <= 32) return name;
        int cut = name.lastIndexOf(' ', 32);
        return name.substring(0, cut > 12 ? cut : 32) + "…";
    }

    private static String inr(BigDecimal amount) {
        NumberFormat format = NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-IN"));
        return "₹" + format.format(amount.setScale(0, RoundingMode.HALF_UP));
    }

    private static String key(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private static double price(Product p) {
        return p.getBasePrice() == null ? 0 : p.getBasePrice().doubleValue();
    }

    private List<ProductSearchDTO> toDtos(List<Product> products) {
        return products.stream().map(this::toDto).toList();
    }

    private ProductSearchDTO toDto(Product p) {
        return productSearchService.mapToDTO(p);
    }
}
