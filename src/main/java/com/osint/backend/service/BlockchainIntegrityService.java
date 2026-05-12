package com.osint.backend.service;

import com.osint.backend.model.PersonRecord;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Service
public class BlockchainIntegrityService {

    /*
     * Remix VM demo contract address.
     * Later, when using Sepolia, replace this with real deployed contract address.
     */
    private static final String CONTRACT_ADDRESS =
            "0xd9145CCE52D386f254917e481eB44e9943F39138";

    /**
     * Generate hash from STABLE, UNENCRYPTED fields only.
     * IMPORTANT: Do NOT include:
     * - id (changes on save)
     * - createdAt (changes on save)
     * - blockchainHash, blockchainTxHash, blockchainVerified (self-referential)
     * - profilePhotoUrl (can change without affecting investigation)
     * - searchText, emailHash, phoneHash (derived/encrypted values)
     */
    public String generatePersonRecordHash(PersonRecord record) {
        // Use ONLY stable fields that define the person's identity
        List<String> stableFields = new ArrayList<>();

        // Core identity fields
        stableFields.add(safe(record.getFullName()));
        stableFields.add(safe(record.getFirstName()));
        stableFields.add(safe(record.getLastName()));

        // Professional information
        stableFields.add(safe(record.getCompany()));
        stableFields.add(safe(record.getJobTitle()));
        stableFields.add(safe(record.getLocation()));

        // Contact information (if public)
        stableFields.add(safe(record.getEmail()));
        stableFields.add(safe(record.getPhoneNumber()));

        // Source and evidence
        stableFields.add(safe(record.getSourceUrl()));
        stableFields.add(safe(record.getSourceType()));

        // Content that was collected
        stableFields.add(safe(record.getCollectedText()));
        stableFields.add(safe(record.getNotes()));

        // Case association (important for integrity)
        stableFields.add(safe(record.getCaseId()));

        // Sort to ensure consistent order regardless of how fields are added
        Collections.sort(stableFields);

        // Join with delimiter
        String raw = String.join("|", stableFields);

        System.out.println("DEBUG - Fields being hashed: " + raw);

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
            System.out.println("DEBUG - No blockchain hash stored for record ID: " + record.getId());
            return false;
        }

        String currentHash = generatePersonRecordHash(record);
        String storedHash = record.getBlockchainHash();

        System.out.println("DEBUG - Current hash: " + currentHash);
        System.out.println("DEBUG - Stored hash: " + storedHash);
        System.out.println("DEBUG - Hashes match: " + currentHash.equals(storedHash));

        return currentHash.equals(storedHash);
    }

    /**
     * Debug method to see what would be hashed without actually hashing
     */
    public String getHashPreview(PersonRecord record) {
        List<String> stableFields = new ArrayList<>();
        stableFields.add("fullName=" + safe(record.getFullName()));
        stableFields.add("firstName=" + safe(record.getFirstName()));
        stableFields.add("lastName=" + safe(record.getLastName()));
        stableFields.add("company=" + safe(record.getCompany()));
        stableFields.add("jobTitle=" + safe(record.getJobTitle()));
        stableFields.add("location=" + safe(record.getLocation()));
        stableFields.add("email=" + safe(record.getEmail()));
        stableFields.add("phoneNumber=" + safe(record.getPhoneNumber()));
        stableFields.add("sourceUrl=" + safe(record.getSourceUrl()));
        stableFields.add("sourceType=" + safe(record.getSourceType()));
        stableFields.add("collectedText=" + safe(record.getCollectedText()).substring(0, Math.min(100, safe(record.getCollectedText()).length())));
        stableFields.add("notes=" + safe(record.getNotes()).substring(0, Math.min(100, safe(record.getNotes()).length())));
        stableFields.add("caseId=" + safe(record.getCaseId()));

        Collections.sort(stableFields);
        return String.join(" | ", stableFields);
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