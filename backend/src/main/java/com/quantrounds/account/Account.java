package com.quantrounds.account;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

@Entity
@Table(name = "accounts")
class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "display_name", nullable = false, length = 128)
    private String displayName;

    @ElementCollection
    @CollectionTable(name = "account_identities", joinColumns = @JoinColumn(name = "account_id"))
    private Set<Identity> identities = new HashSet<>();

    protected Account() {}

    Account(String provider, String subject, String displayName) {
        identities.add(new Identity(provider, subject));
        this.displayName = displayName;
    }

    void rename(String displayName) {
        this.displayName = displayName;
    }

    AccountView view() {
        return new AccountView(id, displayName);
    }

    @Embeddable
    record Identity(@Column(nullable = false, length = 16) String provider,
                    @Column(nullable = false, length = 255) String subject) {}
}
