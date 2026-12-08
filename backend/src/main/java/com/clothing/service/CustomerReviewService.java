package com.clothing.service;

import com.clothing.dto.ReviewRequest;
import com.clothing.entity.CustomerReview;
import com.clothing.entity.Product;
import com.clothing.entity.User;
import com.clothing.exception.ApiException;
import com.clothing.repository.CustomerReviewRepository;
import com.clothing.repository.OrderRepository;
import com.clothing.repository.ProductRepository;
import com.clothing.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CustomerReviewService {

    private final CustomerReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;

    public CustomerReviewService(
        CustomerReviewRepository reviewRepository,
        UserRepository userRepository,
        ProductRepository productRepository,
        OrderRepository orderRepository
    ) {
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.orderRepository = orderRepository;
    }

    @Transactional(readOnly = true)
    public List<CustomerReview> getUserReviews(Long userId) {
        return reviewRepository.findAllByUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional(readOnly = true)
    public List<CustomerReview> getProductReviews(Long productId) {
        return reviewRepository.findAllByProductIdAndStatusOrderByCreatedAtDesc(productId, "APPROVED");
    }

    @Transactional
    public CustomerReview submitReview(Long userId, ReviewRequest request) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new ApiException("User not found"));
        Product product = productRepository.findByClientId(request.getProductId())
            .orElseThrow(() -> new ApiException("Product not found"));
        if (reviewRepository.existsByUserIdAndProductId(userId, product.getId())) {
            throw new ApiException("You have already reviewed this piece.");
        }

        String title = request.getTitle() == null ? "" : request.getTitle().trim();
        String comment = request.getComment() == null ? "" : request.getComment().trim();
        if (title.isEmpty() || comment.isEmpty()) {
            throw new ApiException("Please add a headline and a few words about the piece.");
        }
        if (title.length() > 120 || comment.length() > 2000) {
            throw new ApiException("Please keep the headline under 120 characters and the review under 2,000.");
        }

        // Order items keep the id the storefront sent, which may be the catalog id or the row id.
        List<Long> ids = product.getExternalProductId() != null
            ? List.of(product.getExternalProductId(), product.getId())
            : List.of(product.getId());
        boolean verifiedPurchase = orderRepository.hasReceivedProduct(userId, ids);

        CustomerReview review = new CustomerReview(user, product, request.getRating(), title, comment, verifiedPurchase);
        return reviewRepository.save(review);
    }

    /** Products from this customer's received orders that they have not reviewed yet (catalog ids). */
    @Transactional(readOnly = true)
    public List<Long> getReviewableProductIds(Long userId) {
        java.util.Set<Long> reviewedRowIds = new java.util.HashSet<>();
        reviewRepository.findAllByUserIdOrderByCreatedAtDesc(userId)
            .forEach(r -> reviewedRowIds.add(r.getProduct().getId()));
        java.util.LinkedHashSet<Long> pending = new java.util.LinkedHashSet<>();
        for (Long id : orderRepository.findReceivedProductIds(userId)) {
            productRepository.findByClientId(id)
                .filter(p -> !reviewedRowIds.contains(p.getId()))
                .ifPresent(p -> pending.add(ProductRepository.clientIdOf(p)));
        }
        return List.copyOf(pending);
    }
}
