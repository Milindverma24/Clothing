package com.clothing.repository;

import com.clothing.entity.AdminAuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {

    @Query("SELECT l FROM AdminAuditLog l WHERE " +
           "(:resource IS NULL OR l.resource = :resource) AND " +
           "(:outcome IS NULL OR l.outcome = :outcome) AND " +
           "(:since IS NULL OR l.createdAt >= :since) AND " +
           "(:search IS NULL OR LOWER(l.summary) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(l.actorEmail) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(l.actorName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(l.action) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(l.resourceId) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<AdminAuditLog> search(
            @Param("resource") String resource,
            @Param("outcome") String outcome,
            @Param("since") LocalDateTime since,
            @Param("search") String search,
            Pageable pageable);

    @Query("SELECT DISTINCT l.resource FROM AdminAuditLog l ORDER BY l.resource")
    List<String> findDistinctResources();
}
