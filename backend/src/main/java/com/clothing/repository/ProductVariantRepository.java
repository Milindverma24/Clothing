package com.clothing.repository;

import com.clothing.entity.ProductVariant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    /**
     * Atomically adds stock back to a variant (single UPDATE, no read-modify-write race)
     * and reactivates it if it had sold out. Quantity must be positive.
     */
    @Modifying
    @Query("UPDATE ProductVariant v SET v.stock = COALESCE(v.stock, 0) + :quantity, " +
           "v.status = CASE WHEN v.status = 'OUT_OF_STOCK' THEN 'ACTIVE' ELSE v.status END " +
           "WHERE v.id = :variantId AND :quantity > 0")
    int incrementStock(@Param("variantId") Long variantId, @Param("quantity") int quantity);
}
