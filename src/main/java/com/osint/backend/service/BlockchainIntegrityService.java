package com.osint.backend.service;

import com.osint.backend.model.PersonRecord;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.UUID;

@Service
public class BlockchainIntegrityService {

    /*
     * Remix VM demo contract address.
     * Later, when using Sepolia, replace this with real deployed contract address.
     */
    private static final String CONTRACT_ADDRESS =
            "0xd9145CCE52D386f254917e481eB44e9943F39138";

    public String generatePersonRecordHash(PersonRecord record) {
        String raw = String.join("|",
                safe(record.getCaseId()),
                safe(record.getFullName()),
                safe(record.getFirstName()),
                safe(record.getLastName()),
                safe(record.getCompany()),
                safe(record.getJobTitle()),
                safe(record.getLocation()),
                safe(record.getEmail()),
                safe(record.getPhoneNumber()),
                safe(record.getSourceUrl()),
                safe(record.getSourceType()),
                safe(record.getCollectedText()),
                safe(record.getNotes())
        );

        return sha256(raw);
    }

    public String submitHashToBlockchain(String recordHash,
                                         String entityType,
                                         Long entityId) {
        /*
         * Remix VM cannot be called directly from Spring Boot.
         * This creates a blockchain-style demo transaction hash.
         * Later we replace this method with real Web3j Sepolia transaction.
         */
        String rawTx = CONTRACT_ADDRESS
                + "|"
                + entityType
                + "|"
                + entityId
                + "|"
                + recordHash
                + "|"
                + Instant.now()
                + "|"
                + UUID.randomUUID();

        return "0x" + sha256(rawTx);
    }

    public boolean verifyPersonRecord(PersonRecord record) {
        if (record.getBlockchainHash() == null || record.getBlockchainHash().isBlank()) {
            return false;
        }

        String currentHash = generatePersonRecordHash(record);

        return currentHash.equals(record.getBlockchainHash());
    }

    private String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    value.getBytes(StandardCharsets.UTF_8)
            );

            StringBuilder hex = new StringBuilder();

            for (byte b : hash) {
                String item = Integer.toHexString(0xff & b);

                if (item.length() == 1) {
                    hex.append('0');
                }

                hex.append(item);
            }

            return hex.toString();

        } catch (Exception e) {
            throw new RuntimeException("Failed to generate SHA-256 hash", e);
        }
    }

    private String safe(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }
}