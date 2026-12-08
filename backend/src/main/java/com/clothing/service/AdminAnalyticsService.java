package com.clothing.service;

import com.clothing.dto.AdminAnalyticsDTO;
import com.clothing.dto.AdminAnalyticsDTO.*;
import com.clothing.entity.Order;
import com.clothing.entity.OrderItem;
import com.clothing.entity.Product;
import com.clothing.exception.ApiException;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ProductRepository;
import com.clothing.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Admin analytics computed from the order and account tables.
 * Cancelled orders are excluded from revenue, units and average order value.
 */
@Service
public class AdminAnalyticsService {

    private static final Set<String> RETURN_STATES = Set.of("REQUESTED", "APPROVED", "PICKUP_SCHEDULED", "RETURNED", "REFUNDED");

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;

    public AdminAnalyticsService(OrderRepository orderRepository, UserRepository userRepository, ProductRepository productRepository) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
    }

    private record Window(LocalDateTime from, LocalDateTime to, String bucket) {}

    @Transactional(readOnly = true)
    public AdminAnalyticsDTO analytics(String range) {
        String key = range == null ? "30d" : range.toLowerCase();
        Window current = window(key);
        long spanDays = Math.max(1, ChronoUnit.DAYS.between(current.from(), current.to()));
        Window previous = "all".equals(key) ? null
                : new Window(current.from().minusDays(spanDays), current.from(), current.bucket());

        List<Order> orders = orderRepository.findPlacedBetweenWithItems(current.from(), current.to());
        List<Order> live = orders.stream().filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus())).toList();

        Kpis kpis = kpis(orders, current);
        Kpis prev = null;
        if (previous != null) {
            prev = kpis(orderRepository.findPlacedBetweenWithItems(previous.from(), previous.to()), previous);
        }

        return new AdminAnalyticsDTO(
                key,
                current.from(),
                current.to(),
                current.bucket(),
                kpis,
                prev,
                series(live, current),
                ordersByStatus(orders),
                topProducts(live),
                topCategories(live),
                couponUsage(live),
                returns(orders)
        );
    }

    private Window window(String key) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime endOfToday = LocalDate.now().plusDays(1).atStartOfDay();
        return switch (key) {
            case "today" -> new Window(LocalDate.now().atStartOfDay(), endOfToday, "hour");
            case "7d" -> new Window(LocalDate.now().minusDays(6).atStartOfDay(), endOfToday, "day");
            case "30d" -> new Window(LocalDate.now().minusDays(29).atStartOfDay(), endOfToday, "day");
            case "90d" -> new Window(LocalDate.now().minusDays(89).atStartOfDay(), endOfToday, "week");
            case "year" -> new Window(LocalDate.now().withDayOfYear(1).atStartOfDay(), endOfToday, "month");
            case "all" -> new Window(LocalDateTime.of(2000, 1, 1, 0, 0), now.plusSeconds(1), "month");
            default -> throw new ApiException("Unknown range. Use today, 7d, 30d, 90d, year or all.");
        };
    }

    private Kpis kpis(List<Order> orders, Window w) {
        List<Order> live = orders.stream().filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus())).toList();
        BigDecimal revenue = live.stream().map(o -> nz(o.getTotal())).reduce(BigDecimal.ZERO, BigDecimal::add);
        long units = live.stream().flatMap(o -> o.getItems().stream())
                .mapToLong(i -> i.getQuantity() != null ? i.getQuantity() : 0).sum();
        BigDecimal aov = live.isEmpty() ? BigDecimal.ZERO
                : revenue.divide(BigDecimal.valueOf(live.size()), 0, RoundingMode.HALF_UP);
        BigDecimal discounts = live.stream().map(o -> nz(o.getDiscount())).reduce(BigDecimal.ZERO, BigDecimal::add);

        Set<Long> payers = live.stream().filter(o -> o.getUser() != null).map(o -> o.getUser().getId()).collect(Collectors.toSet());
        Set<Long> earlier = new HashSet<>(orderRepository.findCustomerIdsWithOrdersBefore(w.from()));
        long returning = payers.stream().filter(earlier::contains).count();
        long newCustomers = userRepository.countByRoleIgnoreCaseAndCreatedAtGreaterThanEqualAndCreatedAtLessThan("CUSTOMER", w.from(), w.to());
        long cancelled = orders.size() - live.size();
        long assistant = live.stream().filter(o -> "AI_CHATBOT".equalsIgnoreCase(o.getOrderSource())).count();

        return new Kpis(revenue, live.size(), aov, units, newCustomers, returning, payers.size(), cancelled, discounts, assistant);
    }

    private List<SeriesPoint> series(List<Order> live, Window w) {
        Map<LocalDateTime, BigDecimal[]> buckets = new LinkedHashMap<>();
        LocalDateTime cursor = bucketStart(w.from(), w.bucket());
        LocalDateTime end = w.to();
        // For "all time" begin at the first order rather than the year 2000.
        if (w.from().getYear() == 2000) {
            cursor = live.stream().map(Order::getCreatedAt).filter(Objects::nonNull).min(Comparator.naturalOrder())
                    .map(d -> bucketStart(d, w.bucket()))
                    .orElse(bucketStart(LocalDateTime.now(), w.bucket()));
        }
        int guard = 0;
        while (cursor.isBefore(end) && guard++ < 400) {
            buckets.put(cursor, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            cursor = next(cursor, w.bucket());
        }
        for (Order o : live) {
            if (o.getCreatedAt() == null) continue;
            BigDecimal[] cell = buckets.get(bucketStart(o.getCreatedAt(), w.bucket()));
            if (cell == null) continue;
            cell[0] = cell[0].add(nz(o.getTotal()));
            cell[1] = cell[1].add(BigDecimal.ONE);
        }
        DateTimeFormatter fmt = switch (w.bucket()) {
            case "hour" -> DateTimeFormatter.ofPattern("HH:00");
            case "month" -> DateTimeFormatter.ofPattern("MMM yyyy");
            default -> DateTimeFormatter.ofPattern("d MMM");
        };
        List<SeriesPoint> points = new ArrayList<>();
        buckets.forEach((start, cell) -> points.add(new SeriesPoint(start.format(fmt), start, cell[0], cell[1].longValue())));
        return points;
    }

    private static LocalDateTime bucketStart(LocalDateTime t, String bucket) {
        return switch (bucket) {
            case "hour" -> t.truncatedTo(ChronoUnit.HOURS);
            case "week" -> t.toLocalDate().minusDays(t.getDayOfWeek().getValue() - 1L).atStartOfDay();
            case "month" -> t.toLocalDate().withDayOfMonth(1).atStartOfDay();
            default -> t.toLocalDate().atStartOfDay();
        };
    }

    private static LocalDateTime next(LocalDateTime t, String bucket) {
        return switch (bucket) {
            case "hour" -> t.plusHours(1);
            case "week" -> t.plusWeeks(1);
            case "month" -> t.plusMonths(1);
            default -> t.plusDays(1);
        };
    }

    private List<CountRow> ordersByStatus(List<Order> orders) {
        Map<String, Long> counts = orders.stream()
                .collect(Collectors.groupingBy(o -> o.getStatus() == null ? "UNKNOWN" : o.getStatus().toUpperCase(),
                        TreeMap::new, Collectors.counting()));
        return counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .map(e -> new CountRow(e.getKey(), e.getValue()))
                .toList();
    }

    private List<ProductRow> topProducts(List<Order> live) {
        Map<Long, long[]> units = new HashMap<>();
        Map<Long, BigDecimal> revenue = new HashMap<>();
        Map<Long, OrderItem> sample = new HashMap<>();
        for (Order o : live) {
            for (OrderItem i : o.getItems()) {
                if (i.getProductId() == null) continue;
                units.computeIfAbsent(i.getProductId(), k -> new long[1])[0] += i.getQuantity() != null ? i.getQuantity() : 0;
                revenue.merge(i.getProductId(), lineTotal(i), BigDecimal::add);
                sample.putIfAbsent(i.getProductId(), i);
            }
        }
        return revenue.entrySet().stream()
                .sorted(Map.Entry.<Long, BigDecimal>comparingByValue().reversed())
                .limit(8)
                .map(e -> {
                    OrderItem i = sample.get(e.getKey());
                    return new ProductRow(e.getKey(), i.getProductName(), i.getImageUrl(), units.get(e.getKey())[0], e.getValue());
                })
                .toList();
    }

    private List<CategoryRow> topCategories(List<Order> live) {
        Map<Long, String> categoryByProduct = new HashMap<>();
        Map<String, long[]> units = new HashMap<>();
        Map<String, BigDecimal> revenue = new HashMap<>();
        for (Order o : live) {
            for (OrderItem i : o.getItems()) {
                if (i.getProductId() == null) continue;
                String category = categoryByProduct.computeIfAbsent(i.getProductId(), id ->
                        productRepository.findByClientId(id).map(AdminAnalyticsService::categoryOf).orElse("Other"));
                units.computeIfAbsent(category, k -> new long[1])[0] += i.getQuantity() != null ? i.getQuantity() : 0;
                revenue.merge(category, lineTotal(i), BigDecimal::add);
            }
        }
        return revenue.entrySet().stream()
                .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed())
                .limit(8)
                .map(e -> new CategoryRow(e.getKey(), units.get(e.getKey())[0], e.getValue()))
                .toList();
    }

    private static String categoryOf(Product p) {
        if (p.getArticleType() != null && !p.getArticleType().isBlank()) return p.getArticleType();
        if (p.getSubCategory() != null && !p.getSubCategory().isBlank()) return p.getSubCategory();
        return p.getMasterCategory() != null ? p.getMasterCategory() : "Other";
    }

    private List<CouponRow> couponUsage(List<Order> live) {
        Map<String, long[]> count = new HashMap<>();
        Map<String, BigDecimal> discount = new HashMap<>();
        for (Order o : live) {
            if (o.getCouponCode() == null || o.getCouponCode().isBlank()) continue;
            String code = o.getCouponCode().trim().toUpperCase();
            count.computeIfAbsent(code, k -> new long[1])[0]++;
            discount.merge(code, nz(o.getDiscount()), BigDecimal::add);
        }
        return count.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue()[0], a.getValue()[0]))
                .map(e -> new CouponRow(e.getKey(), e.getValue()[0], discount.get(e.getKey())))
                .toList();
    }

    private Returns returns(List<Order> orders) {
        long requested = orders.stream().filter(o -> o.getReturnStatus() != null && RETURN_STATES.contains(o.getReturnStatus().toUpperCase())).count();
        long awaiting = orders.stream().filter(o -> "ADMIN_PENDING".equalsIgnoreCase(o.getApprovalType())).count();
        List<Order> refunded = orders.stream().filter(o -> "REFUNDED".equalsIgnoreCase(o.getReturnStatus()) || "REFUNDED".equalsIgnoreCase(o.getStatus())).toList();
        BigDecimal refundedAmount = refunded.stream().map(o -> nz(o.getRefundAmount())).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Returns(requested, awaiting, refunded.size(), refundedAmount);
    }

    private static BigDecimal lineTotal(OrderItem i) {
        if (i.getFinalPrice() != null) return i.getFinalPrice();
        BigDecimal unit = nz(i.getUnitPrice());
        return unit.multiply(BigDecimal.valueOf(i.getQuantity() != null ? i.getQuantity() : 0));
    }

    private static BigDecimal nz(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
