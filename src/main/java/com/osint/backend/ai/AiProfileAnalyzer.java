package com.osint.backend.ai;

import com.osint.backend.model.PersonRecord;
import org.springframework.stereotype.Service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@Service
public class AiProfileAnalyzer {

    private final LocalMistralClient mistralClient;

    public AiProfileAnalyzer(LocalMistralClient mistralClient) {
        this.mistralClient = mistralClient;
    }

    public String analyze(PersonRecord person) {
        String prompt = """
                You are an OSINT intelligence analyst. Analyze this person profile and return ONLY a valid JSON object — no markdown, no code fences, no explanation.

                Person:
                Full name: %s
                Company: %s
                Job title: %s
                Location: %s
                Email: %s
                Phone: %s
                Source URL: %s
                Collected public text: %s
                Analyst notes: %s

                Return ONLY this JSON structure:
                {
                  "professionalIdentity": "1-2 sentence summary of who this person likely is professionally",
                  "careerSummary": "2-3 sentence summary of their career and background",
                  "skills": ["skill1", "skill2", "skill3"],
                  "digitalFootprint": "1-2 sentences about their online presence and platforms",
                  "dataQuality": "1 sentence about data completeness and limitations",
                  "osintSummary": "2-3 sentence final academic-style OSINT summary"
                }

                Rules:
                - Do NOT infer religion, politics, ethnicity, health, or criminal history
                - If a field is unknown, write "Insufficient public data available"
                - skills must be a JSON array of strings, max 6 items
                - Return ONLY the JSON object, nothing else
                """.formatted(
                safe(person.getFullName()),
                safe(person.getCompany()),
                safe(person.getJobTitle()),
                safe(person.getLocation()),
                safe(person.getEmail()),
                safe(person.getPhoneNumber()),
                safe(person.getSourceUrl()),
                safe(person.getCollectedText()),
                safe(person.getNotes())
        );

        return mistralClient.generate(prompt);
    }

    private String safe(String value) {
        return value == null || value.isBlank() ? "N/A" : value;
    }
}