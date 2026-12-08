package com.mydays.billing;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {
    List<Subscription> findByDeviceIdOrderByCreatedAtDesc(UUID deviceId);
    Optional<Subscription> findByRecoveryHash(String recoveryHash);
    Optional<Subscription> findByMpPreapprovalId(String mpPreapprovalId);
    Optional<Subscription> findByPlayPurchaseToken(String playPurchaseToken);
}
