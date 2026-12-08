package com.clothing.service;

import com.clothing.dto.ProductSearchDTO;
import com.clothing.entity.Product;
import com.clothing.entity.User;
import com.clothing.entity.WishlistItem;
import com.clothing.exception.ApiException;
import com.clothing.repository.ProductRepository;
import com.clothing.repository.UserRepository;
import com.clothing.repository.WishlistItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class WishlistService {

    private final WishlistItemRepository wishlistRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ProductSearchService productSearchService;

    public WishlistService(
        WishlistItemRepository wishlistRepository,
        UserRepository userRepository,
        ProductRepository productRepository,
        ProductSearchService productSearchService
    ) {
        this.wishlistRepository = wishlistRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.productSearchService = productSearchService;
    }

    /** Saved pieces as storefront cards (live price, sizes and stock), newest first. */
    @Transactional(readOnly = true)
    public List<ProductSearchDTO> getUserWishlist(Long userId) {
        return wishlistRepository.findAllByUserIdOrderByCreatedAtDesc(userId)
            .stream()
            .map(WishlistItem::getProduct)
            .map(productSearchService::mapToDTO)
            .collect(Collectors.toList());
    }

    /** The ids the storefront uses (catalog ids), so its saved state matches the server's. */
    @Transactional(readOnly = true)
    public List<Long> getUserWishlistProductIds(Long userId) {
        return wishlistRepository.findAllByUserIdOrderByCreatedAtDesc(userId)
            .stream()
            .map(item -> ProductRepository.clientIdOf(item.getProduct()))
            .collect(Collectors.toList());
    }

    @Transactional
    public void addToWishlist(Long userId, Long productId) {
        Product product = productRepository.findByClientId(productId)
            .orElseThrow(() -> new ApiException("Product not found"));
        if (wishlistRepository.existsByUserIdAndProductId(userId, product.getId())) {
            return;
        }

        User user = userRepository.findById(userId)
            .orElseThrow(() -> new ApiException("User not found"));
        wishlistRepository.save(new WishlistItem(user, product));
    }

    @Transactional
    public void removeFromWishlist(Long userId, Long productId) {
        Long rowId = productRepository.findByClientId(productId).map(Product::getId).orElse(productId);
        wishlistRepository.deleteByUserIdAndProductId(userId, rowId);
    }

    @Transactional
    public List<Long> syncGuestWishlist(Long userId, List<Long> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return getUserWishlistProductIds(userId);
        }

        User user = userRepository.findById(userId)
            .orElseThrow(() -> new ApiException("User not found"));

        for (Long productId : productIds) {
            productRepository.findByClientId(productId).ifPresent(product -> {
                if (!wishlistRepository.existsByUserIdAndProductId(userId, product.getId())) {
                    wishlistRepository.save(new WishlistItem(user, product));
                }
            });
        }

        return getUserWishlistProductIds(userId);
    }
}
