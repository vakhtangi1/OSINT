package com.osint.backend.dto;

public record LinkedInPersonData(
        String fullName,
        String jobTitle,
        String company,
        String location,
        String sourceUrl,
        String collectedText
) {}