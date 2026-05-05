package com.osint.backend.dto;

public record AiAnalysisResponse(
        Long personId,
        String fullName,
        String analysis
) {
}