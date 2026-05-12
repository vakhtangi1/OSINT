package com.osint.backend.controller;

import com.osint.backend.ai.AiProfileAnalyzer;
import com.osint.backend.dto.BlockchainVerifyResponse;
import com.osint.backend.model.PersonRecord;
import com.osint.backend.repository.PersonRecordRepository;
import com.osint.backend.service.PersonRecordService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/person-records")
@CrossOrigin(origins = "http://localhost:5173", allowedHeaders = "*", allowCredentials = "true")
public class PersonRecordController {

    private final PersonRecordService personRecordService;
    private final PersonRecordRepository personRecordRepository;
    private final AiProfileAnalyzer aiProfileAnalyzer;

    public PersonRecordController(PersonRecordService personRecordService,
                                  PersonRecordRepository personRecordRepository,
                                  AiProfileAnalyzer aiProfileAnalyzer) {
        this.personRecordService = personRecordService;
        this.personRecordRepository = personRecordRepository;
        this.aiProfileAnalyzer = aiProfileAnalyzer;
    }

    @PostMapping
    public PersonRecord createRecord(@RequestBody PersonRecord record,
                                     Authentication auth) {
        System.out.println("Received person record with photo URL: " + record.getProfilePhotoUrl());
        return personRecordService.createRecord(record, actor(auth));
    }

    @GetMapping
    public List<PersonRecord> getAllRecords() {
        return personRecordService.getAllRecords();
    }

    @GetMapping("/{id}")
    public PersonRecord getRecordById(@PathVariable Long id) {
        return personRecordService.getRecordById(id);
    }

    @GetMapping("/{id}/analyze")
    public Map<String, Object> analyzePerson(@PathVariable Long id,
                                             Authentication auth) {
        PersonRecord person = personRecordService.getRecordById(id);
        String analysis = aiProfileAnalyzer.analyze(person);

        return Map.of(
                "summary", analysis,
                "keyTraits", List.of(),
                "riskFactors", List.of(),
                "recommendations", "Review the saved source data and verify important claims manually.",
                "confidenceAssessment", "Analysis is based only on saved public OSINT fields.",
                "dataCompleteness", estimateCompleteness(person)
        );
    }

    @GetMapping("/case/{caseId}")
    public List<PersonRecord> getRecordsByCaseId(@PathVariable Long caseId) {
        return personRecordService.getRecordsByCaseId(caseId);
    }

    @GetMapping("/search")
    public List<PersonRecord> search(@RequestParam(required = false) String name,
                                     @RequestParam(required = false) String query,
                                     Authentication auth) {
        if (query != null && !query.isBlank()) {
            return personRecordService.globalSearch(query, actor(auth));
        }

        return personRecordService.searchByFullName(
                name == null ? "" : name,
                actor(auth)
        );
    }

    @GetMapping("/global-search")
    public List<PersonRecord> globalSearch(@RequestParam String query,
                                           Authentication auth) {
        return personRecordService.globalSearch(query, actor(auth));
    }

    @PutMapping("/{id}")
    public PersonRecord updateRecord(@PathVariable Long id,
                                     @RequestBody PersonRecord record,
                                     Authentication auth) {
        return personRecordService.updateRecord(id, record, actor(auth));
    }

    @DeleteMapping("/{id}")
    public String deleteRecord(@PathVariable Long id,
                               Authentication auth) {
        personRecordService.deleteRecord(id, actor(auth));
        return "Person record deleted successfully";
    }

    @GetMapping("/{id}/blockchain/verify")
    public BlockchainVerifyResponse verifyBlockchain(@PathVariable Long id,
                                                     Authentication auth) {
        return personRecordService.verifyBlockchain(id, actor(auth));
    }

    private String actor(Authentication auth) {
        return auth != null ? auth.getName() : "unknown";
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
}