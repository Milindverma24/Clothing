package com.clothing.service;

import com.clothing.controller.ProductDiscoveryController;
import com.clothing.dto.DiscoveryDTO;
import com.clothing.dto.ProductSearchDTO;
import com.clothing.dto.RecommendationDTO;
import com.clothing.entity.Product;
import com.clothing.entity.ProductVariant;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ProductDiscoveryServiceTest {

    @Mock private ProductRepository productRepository;
    @Mock private OrderRepository orderRepository;

    private ProductDiscoveryService service;
    private final List<Product> catalog = new ArrayList<>();

    @BeforeEach
    void setUp() {
        service = new ProductDiscoveryService(productRepository, orderRepository, new ProductSearchService(productRepository));
        when(productRepository.findAll()).thenReturn(catalog);
        when(orderRepository.findTopSellingProductIds(any(), any())).thenReturn(List.of());
        when(orderRepository.findRecentlyPurchasedProductIds(any(), any())).thenReturn(List.of());
    }

    private Product product(long id, String gender, String sub, String type, String colour, int price, int year) {
        Product p = new Product();
        p.setId(id);
        p.setExternalProductId(10_000 + id);
        p.setName(gender + " " + colour + " " + type + " " + id);
        p.setSlug("p-" + id);
        p.setGender(gender);
        p.setMasterCategory("Apparel");
        p.setSubCategory(sub);
        p.setArticleType(type);
        p.setBaseColour(colour);
        p.setUsageCategory("Casual");
        p.setBasePrice(BigDecimal.valueOf(price));
        p.setReleaseYear(year);
        p.setStatus("ACTIVE");
        ProductVariant v = new ProductVariant();
        v.setSize("M");
        v.setStock(10);
        v.setProduct(p);
        p.getVariants().add(v);
        catalog.add(p);
        return p;
    }

    private static List<Long> ids(List<ProductSearchDTO> dtos) {
        return dtos.stream().map(ProductSearchDTO::getId).toList();
    }

    @Test
    void newArrivalsPutNewBadgeFirstThenLatestYearAndSkipUnshoppableItems() {
        product(1, "Men", "Topwear", "Tshirts", "Black", 999, 2011);
        product(2, "Men", "Topwear", "Shirts", "White", 1499, 2017);
        Product badged = product(3, "Men", "Bottomwear", "Jeans", "Blue", 2499, 2012);
        badged.setBadge("NEW");
        product(4, "Men", "Shoes", "Casual Shoes", "Brown", 2999, 2016).setStatus("ARCHIVED");
        product(5, "Men", "Shoes", "Sports Shoes", "Grey", 3499, 2018).getVariants().get(0).setStock(0);

        DiscoveryDTO result = service.discover(null);

        assertEquals(List.of(3L, 2L, 1L), ids(result.newArrivals()));
    }

    @Test
    void highlightRailsLeadWithApparelAndFootwearOverIntimatesAndPersonalCare() {
        Product bra = product(1, "Women", "Innerwear", "Bra", "Beige", 999, 2017);
        bra.setBadge("NEW");
        Product perfume = product(2, "Women", "Fragrance", "Perfume and Body Mist", "Pink", 1999, 2017);
        perfume.setMasterCategory("Personal Care");
        Product watch = product(3, "Men", "Watches", "Watches", "Silver", 2999, 2016);
        watch.setMasterCategory("Accessories");
        product(4, "Men", "Topwear", "Shirts", "White", 1499, 2012);

        DiscoveryDTO result = service.discover(null);

        assertEquals(List.of(4L, 3L, 1L, 2L), ids(result.newArrivals()));
        assertTrue(result.popularSearches().stream().noneMatch(f -> f.value().contains("Bra")));
    }

    @Test
    void genderFilterKeepsUnisexAndDropsOtherGenders() {
        product(1, "Men", "Topwear", "Tshirts", "Black", 999, 2012);
        product(2, "Women", "Topwear", "Tops", "Pink", 1299, 2012);
        product(3, "Unisex", "Bags", "Backpacks", "Black", 1999, 2012);

        DiscoveryDTO result = service.discover("men");

        assertEquals("Men", result.gender());
        assertTrue(ids(result.newArrivals()).containsAll(List.of(1L, 3L)));
        assertFalse(ids(result.newArrivals()).contains(2L));
    }

    @Test
    void railsCapRepeatsOfOneArticleType() {
        for (int i = 1; i <= 6; i++) product(i, "Men", "Topwear", "Tshirts", "Black", 999, 2017);
        product(7, "Men", "Topwear", "Shirts", "White", 1499, 2011);
        product(8, "Men", "Shoes", "Casual Shoes", "White", 2499, 2011);

        DiscoveryDTO result = service.discover(null);

        List<String> firstFour = result.newArrivals().stream().limit(4).map(ProductSearchDTO::getArticleType).toList();
        assertEquals(2, firstFour.stream().filter("Tshirts"::equals).count(), "only two T-shirts before variety");
        assertTrue(firstFour.containsAll(List.of("Shirts", "Casual Shoes")));
    }

    @Test
    void trendingRanksRealUnitsSoldAndDoesNotRepeatNewArrivals() {
        for (int i = 1; i <= 8; i++) product(i, "Men", "Topwear", "Type" + i, "Black", 999, 2017);
        Product slow = product(20, "Men", "Topwear", "Kurtas", "White", 1999, 2010);
        Product hot = product(21, "Men", "Topwear", "Sweatshirts", "Grey", 2499, 2010);
        // Orders store the storefront (external) id.
        when(orderRepository.findTopSellingProductIds(any(), any()))
                .thenReturn(List.of(new Object[]{hot.getExternalProductId(), 7L}, new Object[]{slow.getExternalProductId(), 1L}));

        DiscoveryDTO result = service.discover(null);

        assertEquals(List.of(21L, 20L), ids(result.trending()).subList(0, 2));
        assertTrue(ids(result.trending()).stream().noneMatch(ids(result.newArrivals())::contains));
    }

    @Test
    void popularSearchesAndFacetsComeFromStockedCatalog() {
        product(1, "Men", "Topwear", "Tshirts", "Black", 999, 2012);
        product(2, "Men", "Topwear", "Tshirts", "Black", 1099, 2012);
        product(3, "Men", "Topwear", "Tshirts", "White", 1199, 2012);
        product(4, "Men", "Shoes", "Casual Shoes", "Brown", 2999, 2012);

        DiscoveryDTO result = service.discover(null);

        assertTrue(result.popularSearches().stream()
                .anyMatch(f -> f.value().equals("Black Tshirts") && f.label().equals("Black T-shirts")));
        assertTrue(result.popularSearches().stream().noneMatch(f -> f.value().equals("Brown Casual Shoes")),
                "a combination needs at least two products behind it");
        assertEquals("Tshirts", result.categories().get(0).value());
        assertEquals(3, result.categories().get(0).count());
    }

    @Test
    void priceBandsFollowTheCatalogWithoutGapsOrOverlap() {
        int[] prices = {899, 999, 1299, 1499, 1799, 2299, 2499, 2799, 3299, 3999, 4499, 4899};
        for (int i = 0; i < prices.length; i++) product(i + 1, "Men", "Topwear", "T" + i, "Black", prices[i], 2012);

        List<DiscoveryDTO.PriceBand> bands = ProductDiscoveryService.priceBands(catalog);

        assertTrue(bands.size() >= 3);
        assertNull(bands.get(0).min());
        assertNull(bands.get(bands.size() - 1).max());
        assertEquals(prices.length, bands.stream().mapToLong(DiscoveryDTO.PriceBand::count).sum());
        for (int i = 1; i < bands.size(); i++) {
            assertEquals(0, bands.get(i).min().subtract(new BigDecimal("0.01")).compareTo(bands.get(i - 1).max()));
        }
        assertTrue(bands.get(0).label().startsWith("Under ₹"));
    }

    @Test
    void guestsWithNoSignalsGetTrendingAndNewArrivals() {
        product(1, "Men", "Topwear", "Tshirts", "Black", 999, 2012);
        product(2, "Women", "Topwear", "Tops", "Pink", 1299, 2016);

        RecommendationDTO result = service.recommend(null, List.of(), List.of(), List.of(), null, 8);

        assertFalse(result.personalized());
        assertEquals("trending", result.sections().get(0).id());
        verify(orderRepository, never()).findRecentlyPurchasedProductIds(any(), any());
    }

    @Test
    void bagItemDrivesSimilarPicksAndCompleteTheLook() {
        Product inBag = product(1, "Men", "Topwear", "Tshirts", "Black", 1000, 2012);
        product(2, "Men", "Topwear", "Tshirts", "White", 1100, 2012);
        product(3, "Men", "Topwear", "Tshirts", "Navy Blue", 4800, 2012);
        product(4, "Women", "Topwear", "Tshirts", "Pink", 1000, 2012);
        product(5, "Men", "Bottomwear", "Jeans", "Blue", 1800, 2012);
        product(6, "Men", "Watches", "Watches", "Silver", 3000, 2012);

        RecommendationDTO result = service.recommend(null, List.of(), List.of(inBag.getExternalProductId()), List.of(), null, 8);

        assertTrue(result.personalized());
        assertEquals(List.of("your bag"), result.basedOn());
        RecommendationDTO.Section forYou = result.sections().get(0);
        assertEquals("for-you", forYou.id());
        List<Long> picked = forYou.items().stream().map(i -> i.product().getId()).toList();
        assertEquals(2L, picked.get(0), "closest price of the same type ranks first");
        assertFalse(picked.contains(1L), "never recommend the item already in the bag");
        assertFalse(picked.contains(4L), "men's bag infers men's recommendations");
        assertTrue(forYou.items().get(0).reason().endsWith("in your bag"));

        RecommendationDTO.Section look = result.sections().stream()
                .filter(s -> s.id().equals("complete-the-look")).findFirst().orElseThrow();
        List<Long> lookIds = look.items().stream().map(i -> i.product().getId()).toList();
        assertTrue(lookIds.containsAll(List.of(5L, 6L)));
        assertTrue(look.items().get(0).reason().startsWith("Goes with"));
    }

    @Test
    void signedInCustomersGetTheirOwnPurchaseHistoryAsASignal() {
        Product bought = product(1, "Women", "Topwear", "Tops", "Pink", 1200, 2012);
        product(2, "Women", "Topwear", "Tops", "White", 1300, 2012);
        when(orderRepository.findRecentlyPurchasedProductIds(eq(42L), any()))
                .thenReturn(List.of(bought.getExternalProductId()));

        RecommendationDTO result = service.recommend(42L, null, null, null, null, 8);

        assertTrue(result.personalized());
        assertEquals(List.of("past orders"), result.basedOn());
        assertTrue(result.sections().get(0).items().get(0).reason().startsWith("Because you bought"));
    }

    @Test
    void explicitGenderOverridesInferredOne() {
        Product viewed = product(1, "Men", "Topwear", "Tshirts", "Black", 1000, 2012);
        product(2, "Women", "Topwear", "Tshirts", "Pink", 1000, 2012);
        product(3, "Men", "Topwear", "Tshirts", "Grey", 1000, 2012);

        RecommendationDTO result = service.recommend(null, List.of(viewed.getExternalProductId()), null, null, "Women", 8);

        List<Long> picked = result.sections().get(0).items().stream().map(i -> i.product().getId()).toList();
        assertEquals(List.of(2L), picked);
    }

    @Test
    void controllerIgnoresMalformedIdsAndCapsTheList() throws Exception {
        Method parse = ProductDiscoveryController.class.getDeclaredMethod("parseIds", String.class);
        parse.setAccessible(true);
        @SuppressWarnings("unchecked")
        List<Long> ids = (List<Long>) parse.invoke(null, "3, abc, -1, 3, 7,");
        assertEquals(List.of(3L, 7L), ids);

        StringBuilder many = new StringBuilder();
        for (int i = 1; i <= 50; i++) many.append(i).append(',');
        @SuppressWarnings("unchecked")
        List<Long> capped = (List<Long>) parse.invoke(null, many.toString());
        assertEquals(20, capped.size());
    }
}
