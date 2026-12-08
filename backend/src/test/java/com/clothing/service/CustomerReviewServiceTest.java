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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CustomerReviewServiceTest {

    @Mock private CustomerReviewRepository reviewRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProductRepository productRepository;
    @Mock private OrderRepository orderRepository;
    @InjectMocks private CustomerReviewService reviewService;

    private final User user = new User();
    private final Product shirt = new Product();

    @BeforeEach
    void setUp() {
        user.setId(7L);
        shirt.setId(1L);
        shirt.setExternalProductId(15970L);
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));
        when(productRepository.findByClientId(anyLong())).thenCallRealMethod();
        when(productRepository.findByExternalProductId(anyLong())).thenReturn(Optional.empty());
        when(productRepository.findById(anyLong())).thenReturn(Optional.empty());
        when(productRepository.findByExternalProductId(15970L)).thenReturn(Optional.of(shirt));
        when(reviewRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private ReviewRequest request(String title, String comment) {
        ReviewRequest r = new ReviewRequest();
        r.setProductId(15970L);
        r.setRating(5);
        r.setTitle(title);
        r.setComment(comment);
        return r;
    }

    @Test
    @DisplayName("A review of a received piece, sent by catalog id, is a verified purchase")
    void verifiedWhenReceived() {
        when(orderRepository.hasReceivedProduct(eq(7L), any())).thenReturn(true);

        CustomerReview review = reviewService.submitReview(7L, request("Great fit", "True to size."));

        assertTrue(review.getVerifiedPurchase());
        assertSame(shirt, review.getProduct());
    }

    @Test
    @DisplayName("Without a received order the review is not marked as a verified purchase")
    void notVerifiedOtherwise() {
        when(orderRepository.hasReceivedProduct(eq(7L), any())).thenReturn(false);

        CustomerReview review = reviewService.submitReview(7L, request("Nice", "Looks good."));

        assertFalse(review.getVerifiedPurchase());
    }

    @Test
    @DisplayName("A second review of the same piece is refused")
    void duplicateRefused() {
        when(reviewRepository.existsByUserIdAndProductId(7L, 1L)).thenReturn(true);

        assertThrows(ApiException.class, () -> reviewService.submitReview(7L, request("Again", "Second one.")));
        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("A blank headline or review is refused")
    void blankRefused() {
        assertThrows(ApiException.class, () -> reviewService.submitReview(7L, request("  ", "Text")));
        assertThrows(ApiException.class, () -> reviewService.submitReview(7L, request("Title", "")));
    }

    @Test
    @DisplayName("Pieces awaiting a review are received ones not reviewed yet, as catalog ids")
    void pendingReviews() {
        Product reviewed = new Product();
        reviewed.setId(2L);
        reviewed.setExternalProductId(20000L);
        when(productRepository.findByExternalProductId(20000L)).thenReturn(Optional.of(reviewed));
        CustomerReview existing = new CustomerReview(user, reviewed, 4, "Ok", "Fine", true);
        when(reviewRepository.findAllByUserIdOrderByCreatedAtDesc(7L)).thenReturn(List.of(existing));
        when(orderRepository.findReceivedProductIds(7L)).thenReturn(List.of(15970L, 20000L));

        assertEquals(List.of(15970L), reviewService.getReviewableProductIds(7L));
    }
}
