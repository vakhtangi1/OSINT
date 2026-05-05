package com.osint.backend.dto;

public class BlockchainVerifyResponse {

    private Long personId;
    private boolean verified;
    private String blockchainHash;
    private String blockchainTxHash;
    private String message;

    public BlockchainVerifyResponse() {
    }

    public BlockchainVerifyResponse(Long personId,
                                    boolean verified,
                                    String blockchainHash,
                                    String blockchainTxHash,
                                    String message) {
        this.personId = personId;
        this.verified = verified;
        this.blockchainHash = blockchainHash;
        this.blockchainTxHash = blockchainTxHash;
        this.message = message;
    }

    public Long getPersonId() {
        return personId;
    }

    public boolean isVerified() {
        return verified;
    }

    public String getBlockchainHash() {
        return blockchainHash;
    }

    public String getBlockchainTxHash() {
        return blockchainTxHash;
    }

    public String getMessage() {
        return message;
    }

    public void setPersonId(Long personId) {
        this.personId = personId;
    }

    public void setVerified(boolean verified) {
        this.verified = verified;
    }

    public void setBlockchainHash(String blockchainHash) {
        this.blockchainHash = blockchainHash;
    }

    public void setBlockchainTxHash(String blockchainTxHash) {
        this.blockchainTxHash = blockchainTxHash;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}