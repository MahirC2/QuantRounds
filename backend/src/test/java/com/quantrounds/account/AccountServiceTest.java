package com.quantrounds.account;

import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import jakarta.persistence.EntityManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest(showSql = false)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(AccountService.class)
class AccountServiceTest {

    @Autowired AccountService accounts;
    @Autowired EntityManager entityManager;
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate transactions;

    private final String subject = UUID.randomUUID().toString();

    @Test
    void validatesAppliedAccountMigration(@Autowired Flyway flyway) {
        flyway.validate();
        assertThat(flyway.info().applied()).extracting(migration -> migration.getScript())
                .contains("V1__create_accounts.sql");
    }

    @Test
    void aChangedDisplayNameKeepsTheOriginalAccountId() {
        AccountView first = accounts.signIn("github", subject, "Avery");
        AccountView updated = accounts.signIn("github", subject, "  Casey  ");
        entityManager.flush();
        entityManager.clear();

        assertThat(updated).isEqualTo(new AccountView(first.id(), "Casey"));
        assertThat(accounts.findById(first.id())).contains(updated);
        assertThat(accounts.findById(UUID.randomUUID())).isEmpty();
    }

    @Test
    void identitiesAreScopedToProviderAndSubjectRegardlessOfProfileName() {
        AccountView first = accounts.signIn("github", subject, "Alex");
        AccountView otherProvider = accounts.signIn("google", subject, "Alex");
        AccountView otherSubject = accounts.signIn("github", subject + "2", "Alex");
        entityManager.flush();

        assertThat(first.id()).isNotIn(otherProvider.id(), otherSubject.id());
        assertThat(otherProvider.id()).isNotEqualTo(otherSubject.id());
    }

    @Test
    void missingOrLongNamesFitTheProfileWithoutSplittingUnicodeCharacters() {
        String name = "A".repeat(127) + "🚀";
        assertThat(accounts.signIn("github", subject, null).displayName()).isEqualTo("QuantRounds user");
        assertThat(accounts.signIn("google", subject, name + "B").displayName()).isEqualTo(name);
        entityManager.flush();
    }

    @Test
    void refusesInvalidIdentitiesInsteadOfTruncatingSubjects() {
        assertThatThrownBy(() -> accounts.signIn("other", subject, "Alex"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> accounts.signIn("github", " ", "Alex"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> accounts.signIn("google", "a".repeat(256), "Alex"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void duplicateProviderSubjectRollsBackTheWholeTransaction() {
        assertThatThrownBy(() -> transactions.executeWithoutResult(status -> {
            accounts.signIn("google", subject, subject);
            AccountView second = accounts.signIn("github", subject, subject);
            entityManager.flush();
            jdbc.update("insert into account_identities (provider, subject, account_id) values ('google', ?, ?)",
                    subject, second.id());
        })).isInstanceOf(DuplicateKeyException.class);

        assertThat(countAccountsWithName(subject)).isZero();
        assertThat(countIdentities()).isZero();
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentFirstLoginsCommitOneAccountAndOneIdentity() throws Exception {
        int workers = 6;
        var barrier = new CyclicBarrier(workers);
        var attempts = new ArrayList<Future<AccountView>>();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < workers; i++) {
                attempts.add(executor.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return accounts.signIn("github", subject, subject);
                }));
            }
            AccountView first = attempts.getFirst().get(30, TimeUnit.SECONDS);
            for (var attempt : attempts) {
                assertThat(attempt.get(30, TimeUnit.SECONDS)).isEqualTo(first);
            }
            assertThat(accounts.findById(first.id())).contains(first);
            assertThat(countAccountsWithName(subject)).isOne();
            assertThat(countIdentities()).isOne();
        } finally {
            jdbc.update("delete from accounts where display_name = ?", subject);
        }
    }

    private int countAccountsWithName(String name) {
        return jdbc.queryForObject("select count(*) from accounts where display_name = ?", Integer.class, name);
    }

    private int countIdentities() {
        return jdbc.queryForObject("select count(*) from account_identities where subject = ?", Integer.class, subject);
    }
}
