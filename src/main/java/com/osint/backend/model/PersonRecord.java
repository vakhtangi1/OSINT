package com.osint.backend.model;

import com.osint.backend.security.CryptoUtil;
import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "person_records")
public class PersonRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long caseId;

    @Column(columnDefinition = "TEXT")
    private String firstName;

    @Column(columnDefinition = "TEXT")
    private String lastName;

    @Column(columnDefinition = "TEXT")
    private String fullName;

    @Column(columnDefinition = "TEXT")
    private String jobTitle;

    @Column(columnDefinition = "TEXT")
    private String company;

    @Column(columnDefinition = "TEXT")
    private String location;

    @Column(columnDefinition = "TEXT")
    private String email;

    @Column(columnDefinition = "TEXT")
    private String phoneNumber;

    @Column(columnDefinition = "TEXT")
    private String profilePhotoUrl;

    @Column(columnDefinition = "TEXT")
    private String sourceUrl;

    @Column(columnDefinition = "TEXT")
    private String sourceType;

    @Column(columnDefinition = "TEXT")
    private String collectedText;

    @Column(columnDefinition = "TEXT")
    private String notes;

    private Double confidenceScore;

    private LocalDateTime createdAt;

    @Column(columnDefinition = "TEXT")
    private String searchText;

    @Column(length = 255)
    private String emailHash;

    @Column(length = 255)
    private String phoneHash;

    @Column(columnDefinition = "TEXT")
    private String blockchainHash;

    @Column(columnDefinition = "TEXT")
    private String blockchainTxHash;

    private Boolean blockchainVerified = false;

    public PersonRecord() {
    }

    @PrePersist
    @PreUpdate
    private void encryptBeforeSave() {
        firstName = encrypt(firstName);
        lastName = encrypt(lastName);
        fullName = encrypt(fullName);
        jobTitle = encrypt(jobTitle);
        company = encrypt(company);
        location = encrypt(location);
        email = encrypt(email);
        phoneNumber = encrypt(phoneNumber);
        // DO NOT ENCRYPT profilePhotoUrl and sourceUrl - they are public URLs
        // profilePhotoUrl = encrypt(profilePhotoUrl);
        // sourceUrl = encrypt(sourceUrl);
        sourceType = encrypt(sourceType);
        collectedText = encrypt(collectedText);
        notes = encrypt(notes);
        searchText = encrypt(searchText);
    }

    @PostLoad
    private void decryptAfterLoad() {
        firstName      = tryDecrypt(firstName);
        lastName       = tryDecrypt(lastName);
        fullName       = tryDecrypt(fullName);
        jobTitle       = tryDecrypt(jobTitle);
        company        = tryDecrypt(company);
        location       = tryDecrypt(location);
        email          = tryDecrypt(email);
        phoneNumber    = tryDecrypt(phoneNumber);
        // DO NOT DECRYPT profilePhotoUrl and sourceUrl
        // profilePhotoUrl = tryDecrypt(profilePhotoUrl);
        // sourceUrl = tryDecrypt(sourceUrl);
        sourceType     = tryDecrypt(sourceType);
        collectedText  = tryDecrypt(collectedText);
        notes          = tryDecrypt(notes);
        searchText     = tryDecrypt(searchText);
    }

    private String tryDecrypt(String value) {
        if (value == null || value.isBlank()) return value;
        try {
            return CryptoUtil.decrypt(value);
        } catch (Exception e) {
            return value;
        }
    }

    private String encrypt(String value) {
        if (value == null || value.isBlank()) {
            return value;
        }

        if (value.startsWith("v1:")) {
            return value;
        }

        return CryptoUtil.encrypt(value);
    }

    private String clean(String value) {
        return value == null ? null : value.trim();
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getCaseId() {
        return caseId;
    }

    public void setCaseId(Long caseId) {
        this.caseId = caseId;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = clean(firstName);
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = clean(lastName);
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = clean(fullName);
    }

    public String getJobTitle() {
        return jobTitle;
    }

    public void setJobTitle(String jobTitle) {
        this.jobTitle = clean(jobTitle);
    }

    public String getCompany() {
        return company;
    }

    public void setCompany(String company) {
        this.company = clean(company);
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = clean(location);
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = clean(email);
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = clean(phoneNumber);
    }

    public String getProfilePhotoUrl() {
        return profilePhotoUrl;
    }

    public void setProfilePhotoUrl(String profilePhotoUrl) {
        this.profilePhotoUrl = clean(profilePhotoUrl);
    }

    public String getSourceUrl() {
        return sourceUrl;
    }

    public void setSourceUrl(String sourceUrl) {
        this.sourceUrl = clean(sourceUrl);
    }

    public String getSourceType() {
        return sourceType;
    }

    public void setSourceType(String sourceType) {
        this.sourceType = clean(sourceType);
    }

    public String getCollectedText() {
        return collectedText;
    }

    public void setCollectedText(String collectedText) {
        this.collectedText = clean(collectedText);
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = clean(notes);
    }

    public Double getConfidenceScore() {
        return confidenceScore;
    }

    public void setConfidenceScore(Double confidenceScore) {
        this.confidenceScore = confidenceScore;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getSearchText() {
        return searchText;
    }

    public void setSearchText(String searchText) {
        this.searchText = clean(searchText);
    }

    public String getEmailHash() {
        return emailHash;
    }

    public void setEmailHash(String emailHash) {
        this.emailHash = emailHash;
    }

    public String getPhoneHash() {
        return phoneHash;
    }

    public void setPhoneHash(String phoneHash) {
        this.phoneHash = phoneHash;
    }

    public String getBlockchainHash() {
        return blockchainHash;
    }

    public void setBlockchainHash(String blockchainHash) {
        this.blockchainHash = blockchainHash;
    }

    public String getBlockchainTxHash() {
        return blockchainTxHash;
    }

    public void setBlockchainTxHash(String blockchainTxHash) {
        this.blockchainTxHash = blockchainTxHash;
    }

    public Boolean getBlockchainVerified() {
        return blockchainVerified;
    }

    public void setBlockchainVerified(Boolean blockchainVerified) {
        this.blockchainVerified = blockchainVerified;
    }
}