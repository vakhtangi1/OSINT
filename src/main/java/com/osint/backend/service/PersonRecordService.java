package com.osint.backend.service;

import com.osint.backend.dto.BlockchainVerifyResponse;
import com.osint.backend.model.AuditLog;
import com.osint.backend.model.PersonRecord;
import com.osint.backend.repository.PersonRecordRepository;
import com.osint.backend.security.CryptoUtil;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class PersonRecordService {

    private final PersonRecordRepository personRecordRepository;
    private final AuditLogService auditLogService;
    private final BlockchainIntegrityService blockchainIntegrityService;

    public PersonRecordService(PersonRecordRepository personRecordRepository,
                               AuditLogService auditLogService,
                               BlockchainIntegrityService blockchainIntegrityService) {
        this.personRecordRepository = personRecordRepository;
        this.auditLogService = auditLogService;
        this.blockchainIntegrityService = blockchainIntegrityService;
    }

    public PersonRecord createRecord(PersonRecord record, String actor) {
        record.setCreatedAt(LocalDateTime.now());

        if (record.getConfidenceScore() == null) {
            record.setConfidenceScore(0.5);
        }

        prepareSearchAndHashes(record);

        // First save to get ID and trigger encryption
        PersonRecord saved = personRecordRepository.save(record);

        // Generate hash using decrypted values (the saved entity will be decrypted by @PostLoad)
        // But since we just saved, we need to fetch it again to ensure decryption
        PersonRecord decryptedRecord = personRecordRepository.findById(saved.getId()).orElse(saved);
        String recordHash = blockchainIntegrityService.generatePersonRecordHash(decryptedRecord);
        String txHash = blockchainIntegrityService.submitHashToBlockchain(
                recordHash,
                "PERSON_RECORD",
                saved.getId()
        );

        saved.setBlockchainHash(recordHash);
        saved.setBlockchainTxHash(txHash);
        saved.setBlockchainVerified(true);

        PersonRecord blockchainSaved = personRecordRepository.save(saved);

        auditLogService.log(
                actor,
                AuditLog.Action.CREATE,
                "PERSON_RECORD",
                blockchainSaved.getId(),
                "Created person record and stored blockchain integrity hash: " + safeName(blockchainSaved)
        );

        auditLogService.log(
                actor,
                AuditLog.Action.EXPORT,
                "BLOCKCHAIN_HASH",
                blockchainSaved.getId(),
                "Blockchain hash stored for person record. TX: " + txHash
        );

        return blockchainSaved;
    }

    public List<PersonRecord> getAllRecords() {
        return personRecordRepository.findAll();
    }

    public PersonRecord getRecordById(Long id) {
        return personRecordRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Person record not found"));
    }

    public List<PersonRecord> getRecordsByCaseId(Long caseId) {
        return personRecordRepository.findByCaseId(caseId);
    }

    /**
     * Uses findAll() so @PostLoad decryption fires on every record first,
     * then filters in memory against the decrypted fullName.
     * Direct DB LIKE queries won't work because fullName is stored encrypted.
     */
    public List<PersonRecord> searchByFullName(String name) {
        if (name == null || name.isBlank()) {
            return personRecordRepository.findAll();
        }

        String search = name.trim().toLowerCase();

        return personRecordRepository.findAll()
                .stream()
                .filter(p -> p.getFullName() != null &&
                        p.getFullName().toLowerCase().contains(search))
                .toList();
    }

    public List<PersonRecord> searchByFullName(String name, String actor) {
        auditLogService.log(
                actor,
                AuditLog.Action.SEARCH,
                "PERSON_RECORD",
                null,
                "Searched person by name: " + name
        );

        return searchByFullName(name);
    }

    public List<PersonRecord> globalSearch(String query) {
        if (query == null || query.isBlank()) {
            return personRecordRepository.findAll();
        }

        String cleanQuery = query.trim().toLowerCase();

        String emailHash = CryptoUtil.hmacHash(cleanQuery);
        String phoneHash = CryptoUtil.hmacHash(cleanQuery);

        List<PersonRecord> hashResults =
                personRecordRepository.findByEmailHashOrPhoneHash(emailHash, phoneHash);

        if (!hashResults.isEmpty()) {
            return hashResults;
        }

        return personRecordRepository.searchBySearchText(cleanQuery);
    }

    public List<PersonRecord> globalSearch(String query, String actor) {
        auditLogService.log(
                actor,
                AuditLog.Action.SEARCH,
                "PERSON_RECORD",
                null,
                "Global search query used"
        );

        return globalSearch(query);
    }

    public PersonRecord updateRecord(Long id, PersonRecord updatedRecord, String actor) {
        PersonRecord existing = getRecordById(id);

        // Update fields (these will be decrypted by @PostLoad)
        existing.setCaseId(updatedRecord.getCaseId());
        existing.setFirstName(updatedRecord.getFirstName());
        existing.setLastName(updatedRecord.getLastName());
        existing.setFullName(updatedRecord.getFullName());
        existing.setJobTitle(updatedRecord.getJobTitle());
        existing.setCompany(updatedRecord.getCompany());
        existing.setLocation(updatedRecord.getLocation());
        existing.setEmail(updatedRecord.getEmail());
        existing.setPhoneNumber(updatedRecord.getPhoneNumber());
        existing.setProfilePhotoUrl(updatedRecord.getProfilePhotoUrl());
        existing.setSourceUrl(updatedRecord.getSourceUrl());
        existing.setSourceType(updatedRecord.getSourceType());
        existing.setCollectedText(updatedRecord.getCollectedText());
        existing.setNotes(updatedRecord.getNotes());
        existing.setConfidenceScore(updatedRecord.getConfidenceScore());

        prepareSearchAndHashes(existing);

        // Save to trigger encryption
        PersonRecord saved = personRecordRepository.save(existing);

        // Fetch again to ensure decryption for hash generation
        PersonRecord decryptedRecord = personRecordRepository.findById(saved.getId()).orElse(saved);

        // Generate NEW hash based on updated values (using decrypted data)
        String recordHash = blockchainIntegrityService.generatePersonRecordHash(decryptedRecord);
        String txHash = blockchainIntegrityService.submitHashToBlockchain(
                recordHash,
                "PERSON_RECORD",
                saved.getId()
        );

        saved.setBlockchainHash(recordHash);
        saved.setBlockchainTxHash(txHash);
        saved.setBlockchainVerified(true);

        PersonRecord blockchainSaved = personRecordRepository.save(saved);

        auditLogService.log(
                actor,
                AuditLog.Action.UPDATE,
                "PERSON_RECORD",
                blockchainSaved.getId(),
                "Updated person record and refreshed blockchain hash: " + safeName(blockchainSaved)
        );

        return blockchainSaved;
    }

    public void deleteRecord(Long id, String actor) {
        PersonRecord existing = getRecordById(id);

        personRecordRepository.deleteById(id);

        auditLogService.log(
                actor,
                AuditLog.Action.DELETE,
                "PERSON_RECORD",
                id,
                "Deleted person record: " + safeName(existing)
        );
    }

    public BlockchainVerifyResponse verifyBlockchain(Long id, String actor) {
        PersonRecord record = getRecordById(id);

        boolean verified = blockchainIntegrityService.verifyPersonRecord(record);

        // Only update blockchainVerified status if verification was successful
        // Don't auto-update on failure
        if (verified != record.getBlockchainVerified()) {
            record.setBlockchainVerified(verified);
            personRecordRepository.save(record);
        }

        auditLogService.log(
                actor,
                AuditLog.Action.SEARCH,
                "BLOCKCHAIN_VERIFY",
                id,
                verified
                        ? "Blockchain integrity verification successful - record matches stored hash"
                        : "Blockchain integrity verification failed - record has been modified"
        );

        return new BlockchainVerifyResponse(
                id,
                verified,
                record.getBlockchainHash(),
                record.getBlockchainTxHash(),
                verified
                        ? "Record integrity verified successfully. Hash matches blockchain record."
                        : "Verification failed! The record has been modified since it was created."
        );
    }

    private void prepareSearchAndHashes(PersonRecord record) {
        String email = clean(record.getEmail());
        String phone = clean(record.getPhoneNumber());

        record.setEmailHash(CryptoUtil.hmacHash(email));
        record.setPhoneHash(CryptoUtil.hmacHash(phone));

        String searchText = String.join(" ",
                safe(record.getFirstName()),
                safe(record.getLastName()),
                safe(record.getFullName()),
                safe(record.getCompany()),
                safe(record.getJobTitle()),
                safe(record.getLocation()),
                safe(record.getSourceType())
        ).toLowerCase();

        record.setSearchText(searchText);
    }

    private String clean(String value) {
        return value == null ? null : value.trim();
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }

    private String safeName(PersonRecord record) {
        if (record.getFullName() != null && !record.getFullName().isBlank()) {
            return record.getFullName();
        }

        return (safe(record.getFirstName()) + " " + safe(record.getLastName())).trim();
    }
}