package com.osint.backend.controller;

import com.osint.backend.ai.AiProfileAnalyzer;
import com.osint.backend.ai.LocalMistralClient;
import com.osint.backend.model.PersonRecord;
import com.osint.backend.service.PersonRecordService;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "http://localhost:5173")
public class AiAnalysisController {

    private final PersonRecordService personRecordService;
    private final AiProfileAnalyzer aiProfileAnalyzer;
    private final LocalMistralClient groqClient;

    public AiAnalysisController(
            PersonRecordService personRecordService,
            AiProfileAnalyzer aiProfileAnalyzer,
            LocalMistralClient groqClient
    ) {
        this.personRecordService = personRecordService;
        this.aiProfileAnalyzer = aiProfileAnalyzer;
        this.groqClient = groqClient;
    }

    @PostMapping("/analyze/person/{id}")
    public AiPersonAnalysisResponse analyzePerson(@PathVariable Long id) {
        PersonRecord person = personRecordService.getRecordById(id);
        String raw = aiProfileAnalyzer.analyze(person);

        // Parse structured JSON from analyzer
        String clean = raw.trim();
        if (clean.startsWith("```")) {
            clean = clean.replaceAll("(?s)^```[a-zA-Z]*\\s*", "").replaceAll("```\\s*$", "").trim();
        }
        int start = clean.indexOf('{');
        int end   = clean.lastIndexOf('}');
        if (start >= 0 && end > start) clean = clean.substring(start, end + 1);

        Map<String, Object> parsed = parseJsonToMap(clean);

        String professionalIdentity = str(parsed, "professionalIdentity");
        String careerSummary        = str(parsed, "careerSummary");
        String digitalFootprint     = str(parsed, "digitalFootprint");
        String dataQuality          = str(parsed, "dataQuality");
        String osintSummary         = str(parsed, "osintSummary");

        // Build a clean summary from structured fields
        String summary = osintSummary.isBlank() ? professionalIdentity : osintSummary;

        // Extract skills as keyTraits
        List<String> skills = extractList(parsed, "skills");

        // Build rich confidence assessment
        String confidenceAssessment = String.join(" | ",
                List.of(professionalIdentity, careerSummary, digitalFootprint, dataQuality)
                        .stream().filter(s -> !s.isBlank() && !s.equals("Insufficient public data available"))
                        .toList()
        );

        return new AiPersonAnalysisResponse(
                person.getId(),
                person.getFullName(),
                summary,
                skills,
                List.of(),
                "Review source reliability and cross-reference with additional public sources.",
                confidenceAssessment.isBlank() ? dataQuality : confidenceAssessment,
                estimateCompleteness(person)
        );
    }

    @PostMapping("/enrich")
    public Map<String, Object> enrichPerson(@RequestBody Map<String, String> payload) {
        String name = payload.getOrDefault("name", "").trim();

        if (name.isEmpty()) {
            Map<String, Object> err = new HashMap<>();
            err.put("error", "Name is required");
            return err;
        }

        String prompt = """
You are an OSINT intelligence analyst. Based on publicly available information, research this person and return what you know.

Person name: %s

Return ONLY a valid JSON object — no markdown, no code fences, no explanation before or after.
Use this exact structure:
{
  "firstName": "",
  "lastName": "",
  "fullName": "",
  "company": "",
  "jobTitle": "",
  "location": "",
  "email": "",
  "phoneNumber": "",
  "profilePhotoUrl": "",
  "sourceUrl": "",
  "sourceType": "LINKEDIN",
  "collectedText": "detailed public summary: career, education, skills, public activity",
  "notes": "any investigation leads, unusual associations, or red flags",
  "confidenceScore": 0.8
}

Rules:
- sourceType must be one of: LINKEDIN, GITHUB, GOOGLE, PDF, OTHER
- Leave unknown fields as empty string ""
- confidenceScore: 0.0 to 1.0 based on how well-known this person is publicly
- collectedText: write a rich paragraph with everything public you know about them
- email and phoneNumber: only include if genuinely public, otherwise leave empty ""
- Do NOT include sensitive attributes like religion, ethnicity, health or criminal history
""".formatted(name);

        try {
            String raw = groqClient.generate(prompt);
            String clean = raw.trim();
            if (clean.startsWith("```")) {
                clean = clean.replaceAll("(?s)^```[a-zA-Z]*\\s*", "").replaceAll("```\\s*$", "").trim();
            }
            int start = clean.indexOf('{');
            int end   = clean.lastIndexOf('}');
            if (start >= 0 && end > start) clean = clean.substring(start, end + 1);
            return parseJsonToMap(clean);

        } catch (Exception e) {
            Map<String, Object> fallback = new HashMap<>();
            fallback.put("error",          "Enrichment failed: " + e.getMessage());
            fallback.put("fullName",        name);
            fallback.put("collectedText",   "Could not automatically retrieve information for this person.");
            fallback.put("confidenceScore", 0.0);
            return fallback;
        }
    }

    // ── Helpers ──

    private String str(Map<String, Object> map, String key) {
        Object val = map.get(key);
        return val instanceof String s ? s : "";
    }

    @SuppressWarnings("unchecked")
    private List<String> extractList(Map<String, Object> map, String key) {
        Object val = map.get(key);
        if (val instanceof List<?> list) {
            return list.stream()
                    .filter(i -> i instanceof String)
                    .map(i -> (String) i)
                    .toList();
        }
        // fallback: try parsing a comma-separated string
        if (val instanceof String s && !s.isBlank()) {
            return Arrays.stream(s.split(",")).map(String::trim).filter(i -> !i.isBlank()).toList();
        }
        return List.of();
    }

    private Map<String, Object> parseJsonToMap(String json) {
        Map<String, Object> map = new HashMap<>();
        json = json.trim();
        if (json.startsWith("{")) json = json.substring(1);
        if (json.endsWith("}"))   json = json.substring(0, json.length() - 1);

        int i = 0;
        while (i < json.length()) {
            while (i < json.length() && Character.isWhitespace(json.charAt(i))) i++;
            if (i >= json.length() || json.charAt(i) == '}') break;

            if (json.charAt(i) != '"') { i++; continue; }
            int keyStart = i + 1;
            int keyEnd   = json.indexOf('"', keyStart);
            if (keyEnd < 0) break;
            String key = json.substring(keyStart, keyEnd);
            i = keyEnd + 1;

            while (i < json.length() && (json.charAt(i) == ':' || Character.isWhitespace(json.charAt(i)))) i++;
            if (i >= json.length()) break;

            char c = json.charAt(i);
            if (c == '"') {
                int valStart = i + 1;
                int valEnd   = findStringEnd(json, valStart);
                if (valEnd < 0) break;
                String val = json.substring(valStart, valEnd)
                        .replace("\\n", "\n").replace("\\\"", "\"").replace("\\\\", "\\");
                map.put(key, val);
                i = valEnd + 1;
            } else if (c == '[') {
                // parse simple string array
                List<String> items = new ArrayList<>();
                i++;
                while (i < json.length() && json.charAt(i) != ']') {
                    while (i < json.length() && (Character.isWhitespace(json.charAt(i)) || json.charAt(i) == ',')) i++;
                    if (i < json.length() && json.charAt(i) == '"') {
                        int vs = i + 1;
                        int ve = findStringEnd(json, vs);
                        if (ve < 0) break;
                        items.add(json.substring(vs, ve));
                        i = ve + 1;
                    } else {
                        i++;
                    }
                }
                map.put(key, items);
                if (i < json.length() && json.charAt(i) == ']') i++;
            } else if (Character.isDigit(c) || c == '-' || c == '.') {
                int numEnd = i;
                while (numEnd < json.length() && (Character.isDigit(json.charAt(numEnd))
                        || json.charAt(numEnd) == '.' || json.charAt(numEnd) == '-')) numEnd++;
                String numStr = json.substring(i, numEnd);
                try {
                    if (numStr.contains(".")) map.put(key, Double.parseDouble(numStr));
                    else                      map.put(key, Long.parseLong(numStr));
                } catch (NumberFormatException ex) { map.put(key, numStr); }
                i = numEnd;
            } else if (c == 't' || c == 'f') {
                if (json.startsWith("true", i))       { map.put(key, true);  i += 4; }
                else if (json.startsWith("false", i)) { map.put(key, false); i += 5; }
            } else if (c == 'n') {
                map.put(key, null); i += 4;
            } else { i++; }

            while (i < json.length() && (json.charAt(i) == ',' || Character.isWhitespace(json.charAt(i)))) i++;
        }
        return map;
    }

    private int findStringEnd(String text, int start) {
        boolean escaped = false;
        for (int i = start; i < text.length(); i++) {
            char c = text.charAt(i);
            if (escaped) { escaped = false; }
            else if (c == '\\') { escaped = true; }
            else if (c == '"') { return i; }
        }
        return -1;
    }

    private int estimateCompleteness(PersonRecord person) {
        int total = 8, filled = 0;
        if (hasText(person.getFullName()))      filled++;
        if (hasText(person.getCompany()))        filled++;
        if (hasText(person.getJobTitle()))       filled++;
        if (hasText(person.getLocation()))       filled++;
        if (hasText(person.getEmail()))          filled++;
        if (hasText(person.getPhoneNumber()))    filled++;
        if (hasText(person.getSourceUrl()))      filled++;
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
    ) {}
}