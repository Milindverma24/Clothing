package com.clothing.service;

import com.clothing.entity.Product;
import com.clothing.entity.User;
import com.clothing.entity.WishlistItem;
import com.clothing.exception.ApiException;
import com.clothing.repository.ProductRepository;
import com.clothing.repository.UserRepository;
import com.clothing.repository.WishlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/** The storefront sends catalog ids; the wishlist must store, report and remove by them. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class WishlistServiceTest {

    @Mock private WishlistItemRepository wishlistRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProductRepository productRepository;
    @Mock private ProductSearchService productSearchService;
    @InjectMocks private WishlistService wishlistService;

    private final User user = new User();
    private final Product shirt = new Product();

    @BeforeEach
    void setUp() {
        user.setId(7L);
        shirt.setId(1L);
        shirt.setExternalProductId(15970L);
        shirt.setName("Turtle Check Men Navy Blue Shirt");
        shirt.setBasePrice(new BigDecimal("1799"));
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));
        when(productRepository.findByClientId(anyLong())).thenCallRealMethod();
        when(productRepository.findByExternalProductId(anyLong())).thenReturn(Optional.empty());
        when(productRepository.findById(anyLong())).thenReturn(Optional.empty());
        when(productRepository.findByExternalProductId(15970L)).thenReturn(Optional.of(shirt));
        when(productRepository.findById(1L)).thenReturn(Optional.of(shirt));
    }

    @Test
    @DisplayName("Saving by catalog id stores the product")
    void addByCatalogId() {
        when(wishlistRepository.existsByUserIdAndProductId(7L, 1L)).thenReturn(false);

        wishlistService.addToWishlist(7L, 15970L);

        ArgumentCaptor<WishlistItem> saved = ArgumentCaptor.forClass(WishlistItem.class);
        verify(wishlistRepository).save(saved.capture());
        assertSame(shirt, saved.getValue().getProduct());
    }

    @Test
    @DisplayName("Saving an unknown id is refused")
    void addUnknown() {
        assertThrows(ApiException.class, () -> wishlistService.addToWishlist(7L, 999999L));
        verify(wishlistRepository, never()).save(any());
    }

    @Test
    @DisplayName("Sync after sign-in keeps catalog ids and reports them back, so nothing disappears")
    void syncReturnsCatalogIds() {
        when(wishlistRepository.existsByUserIdAndProductId(7L, 1L)).thenReturn(false);
        when(wishlistRepository.findAllByUserIdOrderByCreatedAtDesc(7L))
                .thenReturn(List.of(new WishlistItem(user, shirt)));

        List<Long> ids = wishlistService.syncGuestWishlist(7L, List.of(15970L, 424242L));

        verify(wishlistRepository, times(1)).save(any());
        assertEquals(List.of(15970L), ids);
    }

    @Test
    @DisplayName("Removing by catalog id deletes the stored row")
    void removeByCatalogId() {
        wishlistService.removeFromWishlist(7L, 15970L);
        verify(wishlistRepository).deleteByUserIdAndProductId(7L, 1L);
    }
}
