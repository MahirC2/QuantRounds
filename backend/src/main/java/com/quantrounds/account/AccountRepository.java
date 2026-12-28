package com.quantrounds.account;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AccountRepository extends Repository<Account, UUID> {

    Account save(Account account);

    Optional<Account> findById(UUID id);

    @Query("select a from Account a join a.identities i where i.provider = :provider and i.subject = :subject")
    Optional<Account> findByIdentity(String provider, String subject);

    @Query(value = "select 1 from pg_advisory_xact_lock(hashtextextended(:key, 0))", nativeQuery = true)
    void lockIdentity(String key);
}
