package com.osint.backend.service;

import com.osint.backend.model.PersonRecord;
import org.springframework.stereotype.Service;

import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
public class FreeOsintSearchService {

    private final PersonRecordService personRecordService;

    public FreeOsintSearchService(PersonRecordService personRecordService) {
        this.personRecordService = personRecordService;
    }

    public List<Map<String, Object>> searchAndSavePerson(String name, Long caseId, String actor) {
        List<Map<String, Object>> savedResults = new ArrayList<>();

        try {
            // Try Wikipedia API first
            Map<String, String> wikiResult = searchWikipedia(name);

            if (wikiResult != null && !wikiResult.isEmpty()) {
                PersonRecord record = createRecordFromWikipedia(name, caseId, actor, wikiResult);
                PersonRecord saved = personRecordService.createRecord(record, actor);
                savedResults.add(convertToMap(saved));
            } else {
                // Create a record with avatar only
                PersonRecord record = createAvatarOnlyRecord(name, caseId, actor);
                PersonRecord saved = personRecordService.createRecord(record, actor);
                savedResults.add(convertToMap(saved));
            }

        } catch (Exception e) {
            System.err.println("Search failed: " + e.getMessage());

            try {
                PersonRecord fallbackRecord = createAvatarOnlyRecord(name, caseId, actor);
                PersonRecord saved = personRecordService.createRecord(fallbackRecord, actor);
                savedResults.add(convertToMap(saved));
            } catch (Exception ex) {
                System.err.println("Failed to create fallback record: " + ex.getMessage());
            }
        }

        return savedResults;
    }

    private Map<String, String> searchWikipedia(String query) {
        Map<String, String> result = new HashMap<>();

        try {
            String encodedQuery = URLEncoder.encode(query, StandardCharsets.UTF_8);

            // First, get the page summary
            String summaryUrl = "https://en.wikipedia.org/api/rest_v1/page/summary/" + encodedQuery;
            String summaryJson = fetchUrl(summaryUrl);

            if (summaryJson != null && !summaryJson.contains("missing")) {
                String title = extractJsonValue(summaryJson, "title");
                String extract = extractJsonValue(summaryJson, "extract");
                String pageUrl = "https://en.wikipedia.org/wiki/" + encodedQuery;

                // Try to get thumbnail from summary
                String thumbnail = extractJsonValueFromObject(summaryJson, "thumbnail", "source");

                // If no thumbnail, try to get from page images
                if (thumbnail == null || thumbnail.isEmpty()) {
                    thumbnail = getWikipediaImage(encodedQuery);
                }

                // If still no thumbnail, generate avatar
                if (thumbnail == null || thumbnail.isEmpty()) {
                    thumbnail = generateAvatarUrl(query);
                }

                result.put("title", title);
                result.put("extract", extract);
                result.put("thumbnail", thumbnail);
                result.put("url", pageUrl);
            }

        } catch (Exception e) {
            System.err.println("Wikipedia search failed: " + e.getMessage());
        }

        return result.isEmpty() ? null : result;
    }

    private String getWikipediaImage(String pageTitle) {
        try {
            // Use Wikipedia API to get page images
            String apiUrl = "https://en.wikipedia.org/w/api.php?action=query&titles=" + pageTitle +
                    "&prop=pageimages&format=json&pithumbsize=200";
            String json = fetchUrl(apiUrl);

            if (json != null) {
                // Look for thumbnail URL
                String searchFor = "\"thumbnail\":";
                int thumbIndex = json.indexOf(searchFor);
                if (thumbIndex > 0) {
                    String sourceSearch = "\"source\":\"";
                    int sourceIndex = json.indexOf(sourceSearch, thumbIndex);
                    if (sourceIndex > 0) {
                        sourceIndex += sourceSearch.length();
                        int endIndex = json.indexOf("\"", sourceIndex);
                        if (endIndex > sourceIndex) {
                            String imageUrl = json.substring(sourceIndex, endIndex);
                            return imageUrl.replace("\\/", "/");
                        }
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("Failed to get Wikipedia image: " + e.getMessage());
        }
        return null;
    }

    private String fetchUrl(String urlString) {
        try {
            URL url = new URL(urlString);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);

            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                Scanner scanner = new Scanner(conn.getInputStream(), "UTF-8");
                String response = scanner.useDelimiter("\\A").next();
                scanner.close();
                conn.disconnect();
                return response;
            }
            conn.disconnect();
        } catch (Exception e) {
            System.err.println("Fetch failed: " + e.getMessage());
        }
        return null;
    }

    private PersonRecord createRecordFromWikipedia(String name, Long caseId, String actor, Map<String, String> wikiData) {
        PersonRecord record = new PersonRecord();
        record.setCaseId(caseId);
        record.setFullName(name);
        record.setSourceUrl(wikiData.get("url"));
        record.setCollectedText(wikiData.get("extract"));
        record.setSourceType("WIKIPEDIA");
        record.setConfidenceScore(0.7);
        record.setCreatedAt(java.time.LocalDateTime.now());

        // Use Wikipedia thumbnail if available, otherwise generate avatar
        String photoUrl = wikiData.get("thumbnail");
        if (photoUrl == null || photoUrl.isEmpty()) {
            photoUrl = generateAvatarUrl(name);
        }
        record.setProfilePhotoUrl(photoUrl);

        // Try to extract job title from the extract
        String extract = wikiData.get("extract");
        if (extract != null) {
            String jobTitle = extractJobTitle(extract);
            if (jobTitle != null && !jobTitle.isEmpty()) {
                record.setJobTitle(jobTitle);
            }

            String company = extractCompany(extract);
            if (company != null && !company.isEmpty()) {
                record.setCompany(company);
            }

            String location = extractLocation(extract);
            if (location != null && !location.isEmpty()) {
                record.setLocation(location);
            }
        }

        return record;
    }

    private String extractJobTitle(String text) {
        String[] titles = {"CEO", "CTO", "CFO", "Founder", "Co-founder", "President",
                "Director", "Manager", "Engineer", "Developer", "Analyst",
                "Entrepreneur", "Investor", "Executive", "Chairman"};
        for (String title : titles) {
            if (text.contains(title)) {
                // Get context around the title
                int index = text.indexOf(title);
                int start = Math.max(0, index - 30);
                int end = Math.min(text.length(), index + title.length() + 30);
                String context = text.substring(start, end);
                if (context.length() > 100) {
                    return title;
                }
                return context.trim();
            }
        }
        return null;
    }

    private String extractCompany(String text) {
        String[] companies = {"Tesla", "SpaceX", "Amazon", "Google", "Microsoft", "Apple",
                "Facebook", "Meta", "Netflix", "OpenAI", "Neuralink", "Boring Company"};
        for (String company : companies) {
            if (text.contains(company)) {
                return company;
            }
        }
        return null;
    }

    private String extractLocation(String text) {
        String[] locations = {"Austin", "Texas", "California", "New York", "London",
                "San Francisco", "Los Angeles", "Seattle", "Boston"};
        for (String location : locations) {
            if (text.contains(location)) {
                return location;
            }
        }
        return null;
    }

    private PersonRecord createAvatarOnlyRecord(String name, Long caseId, String actor) {
        PersonRecord record = new PersonRecord();
        record.setCaseId(caseId);
        record.setFullName(name);
        record.setCollectedText("No online information found. Please add details manually.");
        record.setSourceType("MANUAL");
        record.setConfidenceScore(0.3);
        record.setCreatedAt(java.time.LocalDateTime.now());
        record.setProfilePhotoUrl(generateAvatarUrl(name));

        return record;
    }

    private String generateAvatarUrl(String name) {
        try {
            return "https://ui-avatars.com/api/?name=" +
                    URLEncoder.encode(name, StandardCharsets.UTF_8) +
                    "&background=1a73e8&color=fff&size=128&bold=true&rounded=true";
        } catch (Exception e) {
            return "https://ui-avatars.com/api/?name=Unknown&background=1a73e8&color=fff&size=128&bold=true&rounded=true";
        }
    }

    private String extractJsonValue(String json, String key) {
        String searchKey = "\"" + key + "\":";
        int startIndex = json.indexOf(searchKey);
        if (startIndex == -1) return "";

        startIndex += searchKey.length();
        while (startIndex < json.length() && (json.charAt(startIndex) == ' ' || json.charAt(startIndex) == '\"' || json.charAt(startIndex) == ':')) {
            if (json.charAt(startIndex) == '\"') {
                startIndex++;
                break;
            }
            startIndex++;
        }

        int endIndex = startIndex;
        boolean escaped = false;
        while (endIndex < json.length()) {
            char c = json.charAt(endIndex);
            if (escaped) {
                escaped = false;
            } else if (c == '\\') {
                escaped = true;
            } else if (c == '\"') {
                break;
            }
            endIndex++;
        }

        if (endIndex > startIndex) {
            String value = json.substring(startIndex, endIndex);
            return value.replace("\\n", " ").replace("\\\"", "\"").replace("\\\\", "\\");
        }

        return "";
    }

    private String extractJsonValueFromObject(String json, String objectKey, String valueKey) {
        String objectSearch = "\"" + objectKey + "\":";
        int objectStart = json.indexOf(objectSearch);
        if (objectStart == -1) return "";

        int braceStart = json.indexOf("{", objectStart);
        if (braceStart == -1) return "";

        int braceCount = 1;
        int braceEnd = braceStart + 1;
        while (braceEnd < json.length() && braceCount > 0) {
            char c = json.charAt(braceEnd);
            if (c == '{') braceCount++;
            if (c == '}') braceCount--;
            braceEnd++;
        }

        String objectJson = json.substring(braceStart, braceEnd);
        String value = extractJsonValue(objectJson, valueKey);

        // If value is empty, try source instead
        if (value.isEmpty()) {
            value = extractJsonValue(objectJson, "source");
        }

        return value;
    }

    private Map<String, Object> convertToMap(PersonRecord record) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", record.getId());
        map.put("fullName", record.getFullName());
        map.put("jobTitle", record.getJobTitle());
        map.put("company", record.getCompany());
        map.put("location", record.getLocation());
        map.put("profilePhotoUrl", record.getProfilePhotoUrl());
        map.put("sourceUrl", record.getSourceUrl());
        map.put("collectedText", record.getCollectedText());
        map.put("sourceType", record.getSourceType());
        map.put("confidenceScore", record.getConfidenceScore());
        return map;
    }
}