package com.osint.backend.ai;

import com.osint.backend.model.PersonRecord;
import org.springframework.stereotype.Service;

@Service
public class AiProfileAnalyzer {

    private final LocalMistralClient mistralClient;

    public AiProfileAnalyzer(LocalMistralClient mistralClient) {
        this.mistralClient = mistralClient;
    }

    public String analyze(PersonRecord person) {
        String prompt = """
                Analyze this OSINT person profile using only the public fields provided.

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

                Tasks:
                1. Identify the likely professional identity.
                2. Summarize the public career/profile information.
                3. Extract visible skills or competencies.
                4. Identify public digital footprint patterns.
                5. Mention data quality limitations and uncertainty.
                6. Do not infer religion, politics, ethnicity, health, criminal history, or other sensitive traits.
                7. Produce a clear academic OSINT-style summary.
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