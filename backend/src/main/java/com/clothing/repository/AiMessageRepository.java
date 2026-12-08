package com.clothing.repository;

import org.springframework.data.repository.query.Param;
import java.util.Optional;

import com.clothing.entity.AiMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AiMessageRepository extends JpaRepository<AiMessage, Long> {

    List<AiMessage> findByConversationIdOrderBySequenceNumberAsc(Long conversationId);

    Page<AiMessage> findByErrorStatusNotNullOrderByCreatedAtDesc(Pageable pageable);

    @Query("SELECT m FROM AiMessage m WHERE m.senderType = 'ASSISTANT' AND m.errorStatus IS NOT NULL " +
           "AND (:status IS NULL OR COALESCE(m.reviewStatus, 'OPEN') = :status)")
    Page<AiMessage> findUnansweredQuestions(@Param("status") String status, Pageable pageable);

    @Query("SELECT COUNT(m) FROM AiMessage m WHERE m.senderType = 'ASSISTANT' AND m.errorStatus IS NOT NULL " +
           "AND COALESCE(m.reviewStatus, 'OPEN') = 'OPEN'")
    long countOpenUnanswered();

    @Query("SELECT COUNT(m) FROM AiMessage m WHERE m.conversation.id = :conversationId AND m.senderType = 'ASSISTANT' " +
           "AND m.errorStatus IS NOT NULL AND COALESCE(m.reviewStatus, 'OPEN') = 'OPEN'")
    long countOpenUnansweredInConversation(@Param("conversationId") Long conversationId);

    @Query("SELECT m FROM AiMessage m WHERE m.conversation.id = :conversationId AND m.senderType = 'ASSISTANT' " +
           "AND m.errorStatus IS NOT NULL AND COALESCE(m.reviewStatus, 'OPEN') = 'OPEN'")
    List<AiMessage> findOpenUnansweredInConversation(@Param("conversationId") Long conversationId);

    List<AiMessage> findByConversationIdAndSequenceNumberGreaterThanOrderBySequenceNumberAsc(Long conversationId, Integer sequenceNumber);

    Optional<AiMessage> findFirstByConversationIdAndSenderTypeAndSequenceNumberLessThanOrderBySequenceNumberDesc(
            Long conversationId, String senderType, Integer sequenceNumber);

    long countByIsHelpfulTrue();

    long countByIsHelpfulFalse();

    @Query("SELECT COALESCE(AVG(m.processingTimeMs), 0) FROM AiMessage m WHERE m.senderType = 'ASSISTANT' AND m.processingTimeMs > 0")
    double findAverageProcessingTimeMs();

    @Query("SELECT m.intent, COUNT(m) FROM AiMessage m WHERE m.senderType = 'ASSISTANT' AND m.intent IS NOT NULL GROUP BY m.intent")
    List<Object[]> countByIntentGroup();
}
