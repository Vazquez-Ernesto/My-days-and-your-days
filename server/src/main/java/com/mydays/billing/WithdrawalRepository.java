package com.mydays.billing;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WithdrawalRepository extends JpaRepository<Withdrawal, UUID> {
    Optional<Withdrawal> findBySubscriptionId(UUID subscriptionId);
    Optional<Withdrawal> findByCode(String code);
    List<Withdrawal> findByRefundOrderByRequestedAtAsc(Withdrawal.Refund refund);
}
