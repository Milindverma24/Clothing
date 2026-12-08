package com.clothing.service;

import com.clothing.entity.Order;
import com.clothing.entity.OrderItem;
import com.clothing.entity.Product;
import com.clothing.entity.ProductVariant;
import com.clothing.repository.ProductRepository;
import com.clothing.repository.ProductVariantRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Puts stock back when an order is cancelled or a return is approved.
 * Always runs inside the caller's transaction so the stock change commits or rolls back
 * together with the order status change.
 */
@Service
public class InventoryService {

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;

    public InventoryService(ProductRepository productRepository, ProductVariantRepository variantRepository) {
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
    }

    /**
     * Restocks every line of the order. Returns a human-readable list of adjustments for the audit log.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public List<String> restockOrderItems(Order order) {
        List<String> adjustments = new ArrayList<>();
        if (order == null || order.getItems() == null) {
            return adjustments;
        }
        for (OrderItem item : order.getItems()) {
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            if (item.getProductId() == null || qty <= 0) {
                continue;
            }
            Product product = productRepository.findById(item.getProductId())
                .or(() -> productRepository.findByExternalProductId(item.getProductId()))
                .orElse(null);
            ProductVariant variant = matchVariant(product, item.getSize());
            if (variant == null) {
                adjustments.add(item.getSku() + ": no variant found, not restocked");
                continue;
            }
            variantRepository.incrementStock(variant.getId(), qty);
            adjustments.add(variant.getSku() + " +" + qty);
        }
        return adjustments;
    }

    /** Same rule checkout uses to decrement stock: size match, else the first variant. */
    static ProductVariant matchVariant(Product product, String size) {
        if (product == null || product.getVariants() == null || product.getVariants().isEmpty()) {
            return null;
        }
        return product.getVariants().stream()
            .filter(v -> size != null && size.equalsIgnoreCase(v.getSize()))
            .findFirst()
            .orElse(product.getVariants().get(0));
    }
}
