package com.mydays.sync;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface MessageRepository extends JpaRepository<Message, UUID> {
    List<Message> findByPairIdAndCreatedAtAfterOrderByCreatedAtAsc(UUID pairId, Instant after, Limit limit);

    /** Borra de una vez (un solo DELETE) los mensajes viejos de un vínculo. */
    @Modifying
    @Query("delete from Message m where m.pairId = :pairId and m.createdAt < :before")
    int deleteOld(UUID pairId, Instant before);
}
