package com.clothing.repository;

import com.clothing.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {
    Optional<Product> findBySlug(String slug);
    Optional<Product> findByExternalProductId(Long externalProductId);
    Page<Product> findByGender(String gender, Pageable pageable);
    Page<Product> findByMasterCategory(String masterCategory, Pageable pageable);

    /**
     * Resolves an id sent by a client. The storefront identifies products by their catalog
     * (external) id, so that is tried first; the row id is the fallback for older clients.
     */
    default Optional<Product> findByClientId(Long id) {
        if (id == null) return Optional.empty();
        return findByExternalProductId(id).or(() -> findById(id));
    }

    /** The id clients use for a product: its catalog id, or the row id when it has none. */
    static Long clientIdOf(Product product) {
        return product.getExternalProductId() != null ? product.getExternalProductId() : product.getId();
    }
}
