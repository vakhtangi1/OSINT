package com.osint.backend.controller;

import com.osint.backend.ai.AiProfileAnalyzer;
import com.osint.backend.model.PersonRecord;
import com.osint.backend.service.PersonRecordService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "http://localhost:5173")
public class AiAnalysisController {

    private final PersonRecordService personRecordService;
    private final AiProfileAnalyzer aiProfileAnalyzer;

    public AiAnalysisController(
            PersonRecordService personRecordService,
            AiProfileAnalyzer aiProfileAnalyzer
    ) {
        this.personRecordService = personRecordService;
        this.aiProfileAnalyzer = aiProfileAnalyzer;
    }

    @PostMapping("/analyze/person/{id}")
    public AiPersonAnalysisResponse analyzePerson(@PathVariable Long id) {
        PersonRecord person = personRecordService.getRecordById(id);
        String analysis = aiProfileAnalyzer.analyze(person);

        return new AiPersonAnalysisResponse(
                person.getId(),
                person.getFullName(),
                analysis,
                List.of(),
                List.of(),
                "Review source reliability and update missing fields.",
                "Analysis generated from saved OSINT record.",
                estimateCompleteness(person)
        );
    }

    private int estimateCompleteness(PersonRecord person) {
        int total = 8;
        int filled = 0;

        if (hasText(person.getFullName())) filled++;
        if (hasText(person.getCompany())) filled++;
        if (hasText(person.getJobTitle())) filled++;
        if (hasText(person.getLocation())) filled++;
        if (hasText(person.getEmail())) filled++;
        if (hasText(person.getPhoneNumber())) filled++;
        if (hasText(person.getSourceUrl())) filled++;
        if (hasText(person.getCollectedText()) || hasText(person.getNotes())) filled++;

        return (int) Math.round((filled * 100.0) / total);
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank() && !value.startsWith("v1:");
    }

    public record AiPersonAnalysisResponse(
            Long personId,
            String fullName,
            String summary,
            List<String> keyTraits,
            List<String> riskFactors,
            String recommendations,
            String confidenceAssessment,
            Integer dataCompleteness
    ) {
    }
}