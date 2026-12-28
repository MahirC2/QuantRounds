package com.quantrounds.account;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {

    private final AccountRepository accounts;

    AccountService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AccountView signIn(String provider, String subject, String displayName) {
        if (!"github".equals(provider) && !"google".equals(provider)) {
            throw new IllegalArgumentException("Unsupported identity provider");
        }
        if (subject == null || subject.isBlank() || subject.indexOf('\0') >= 0
                || subject.codePointCount(0, subject.length()) > 255) {
            throw new IllegalArgumentException("Invalid provider subject");
        }

        // No row exists to lock on first login. Serialize that identity across API instances
        // until commit, then look up the exact pair with a fresh READ COMMITTED snapshot.
        accounts.lockIdentity(provider + ":" + subject);
        String name = normalizeDisplayName(displayName);
        return accounts.findByIdentity(provider, subject)
                .map(account -> {
                    account.rename(name);
                    return account;
                })
                .orElseGet(() -> accounts.save(new Account(provider, subject, name)))
                .view();
    }

    @Transactional(readOnly = true)
    public Optional<AccountView> findById(UUID id) {
        return accounts.findById(id).map(Account::view);
    }

    private static String normalizeDisplayName(String displayName) {
        String name = displayName == null ? "" : displayName.replace('\0', ' ').strip();
        if (name.isEmpty()) {
            return "QuantRounds user";
        }
        return name.codePointCount(0, name.length()) > 128 ? name.substring(0, name.offsetByCodePoints(0, 128)) : name;
    }
}
