package com.osint.backend.service;

import com.osint.backend.dto.LinkedInOsintResult;
import com.osint.backend.dto.LinkedInPersonData;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class DuckDuckGoOsintService {

    private static final Logger log = LoggerFactory.getLogger(DuckDuckGoOsintService.class);

    private static final int TIMEOUT_MS     = 15_000;
    private static final int MAX_RETRIES    = 2;
    private static final int RETRY_DELAY_MS = 1_500;
    private static final int MAX_RESULTS    = 10;

    private static final List<String> USER_AGENTS = List.of(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/123.0 Safari/537.36",
            "Mozilla/5.0 (Windows NT 10.0; rv:124.0) Gecko/20100101 Firefox/124.0"
    );

    // -------------------------------------------------------------------------
    // Public API — search results (existing)
    // -------------------------------------------------------------------------

    public List<LinkedInOsintResult> searchLinkedInProfiles(String name) {
        String normalized = normalizeLithuanian(name.trim());
        log.info("LinkedIn OSINT search — original: '{}', normalized: '{}'", name, normalized);

        List<String> queries = buildQueries(normalized);
        List<LinkedInOsintResult> results = new ArrayList<>();

        for (String query : queries) {
            try {
                List<LinkedInOsintResult> batch = searchWithRetry(query);
                results.addAll(batch);
                log.debug("Query '{}' -> {} result(s)", query, batch.size());
                if (results.size() >= MAX_RESULTS) break;
            } catch (Exception e) {
                log.warn("Query failed, skipping: '{}' — {}", query, e.getMessage());
            }
        }

        List<LinkedInOsintResult> unique = removeDuplicates(results);

        if (unique.isEmpty()) {
            log.info("No LinkedIn snippets found for '{}', returning fallback link", normalized);
            unique.add(buildFallback(normalized));
        }

        return unique.subList(0, Math.min(unique.size(), MAX_RESULTS));
    }

    // -------------------------------------------------------------------------
    // Public API — extract structured person data from snippets
    // -------------------------------------------------------------------------

    public List<LinkedInPersonData> extractPersonData(String name) {
        String normalized = normalizeLithuanian(name.trim());
        log.info("Extracting person data for: '{}'", normalized);

        List<LinkedInPersonData> persons = new ArrayList<>();
        List<String> queries = buildQueries(normalized);

        for (String query : queries) {
            try {
                List<LinkedInOsintResult> batch = searchWithRetry(query);
                for (LinkedInOsintResult result : batch) {
                    LinkedInPersonData person = parsePersonFromResult(result);
                    if (person != null) persons.add(person);
                }
                if (persons.size() >= MAX_RESULTS) break;
            } catch (Exception e) {
                log.warn("Extract query failed: '{}' — {}", query, e.getMessage());
            }
        }

        log.info("Extracted {} person(s) for '{}'", persons.size(), normalized);
        return persons;
    }

    // -------------------------------------------------------------------------
    // Parse structured person data from a single search result
    // -------------------------------------------------------------------------

    private LinkedInPersonData parsePersonFromResult(LinkedInOsintResult result) {
        if (result == null || result.snippet() == null) return null;

        String title   = result.title();
        String snippet = result.snippet();
        String url     = result.url();

        String fullName = extractName(title);
        String jobTitle = extractJobTitle(title, snippet);
        String company  = extractCompany(title, snippet);
        String location = extractLocation(snippet);

        if (fullName == null || fullName.isBlank()) return null;

        return new LinkedInPersonData(fullName, jobTitle, company, location, url, snippet);
    }

    // -------------------------------------------------------------------------
    // Field extractors
    // -------------------------------------------------------------------------

    private String extractName(String title) {
        if (title == null) return null;
        String cleaned = title.replaceAll("\\s*\\|.*$", "").trim();
        if (cleaned.contains(" - ")) return cleaned.substring(0, cleaned.indexOf(" - ")).trim();
        return cleaned;
    }

    private String extractJobTitle(String title, String snippet) {
        if (title != null && title.contains(" - ")) {
            String afterDash = title.substring(title.indexOf(" - ") + 3);
            afterDash = afterDash.replaceAll("\\s*\\|.*$", "").trim();
            if (afterDash.contains(" at ")) return afterDash.substring(0, afterDash.indexOf(" at ")).trim();
            if (afterDash.contains(" @ "))  return afterDash.substring(0, afterDash.indexOf(" @ ")).trim();
            return afterDash;
        }
        if (snippet != null) {
            String[] lines = snippet.split("[.·|]");
            if (lines.length > 0) return lines[0].trim();
        }
        return null;
    }

    private String extractCompany(String title, String snippet) {
        if (title != null && title.contains(" at ")) {
            String afterAt = title.substring(title.lastIndexOf(" at ") + 4)
                    .replaceAll("\\s*\\|.*$", "").trim();
            if (!afterAt.isBlank()) return afterAt;
        }
        if (title != null && title.contains(" @ ")) {
            String afterAt = title.substring(title.lastIndexOf(" @ ") + 3)
                    .replaceAll("\\s*\\|.*$", "").trim();
            if (!afterAt.isBlank()) return afterAt;
        }
        if (snippet != null) {
            Matcher m = Pattern.compile("(?:at|@)\\s+([A-Z][\\w\\s&.,]+?)(?:\\s*[·|.]|$)").matcher(snippet);
            if (m.find()) return m.group(1).trim();
        }
        return null;
    }

    private String extractLocation(String snippet) {
        if (snippet == null) return null;
        Matcher m = Pattern.compile("([A-Z][a-z]+(?:\\s[A-Z][a-z]+)*,\\s*[A-Z][a-z]+(?:\\s[A-Z][a-z]+)*)").matcher(snippet);
        if (m.find()) return m.group(1).trim();
        return null;
    }

    // -------------------------------------------------------------------------
    // Query construction
    // -------------------------------------------------------------------------

    private List<String> buildQueries(String name) {
        String quoted = "\"" + name + "\"";
        return List.of(
                quoted + " site:linkedin.com/in",
                name   + " site:linkedin.com/in",
                quoted + " site:linkedin.com",
                name   + " linkedin profile"
        );
    }

    // -------------------------------------------------------------------------
    // HTTP + retry
    // -------------------------------------------------------------------------

    private List<LinkedInOsintResult> searchWithRetry(String query) throws Exception {
        Exception lastError = null;
        for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                return fetchAndParse(query);
            } catch (Exception e) {
                lastError = e;
                if (attempt < MAX_RETRIES) Thread.sleep(RETRY_DELAY_MS);
            }
        }
        throw lastError;
    }

    private List<LinkedInOsintResult> fetchAndParse(String query) throws Exception {
        String url = "https://lite.duckduckgo.com/lite/?q=" + URLEncoder.encode(query, StandardCharsets.UTF_8);
        Document doc = Jsoup.connect(url)
                .userAgent(randomUserAgent())
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                .header("Accept-Encoding", "gzip, deflate, br")
                .header("Referer", "https://lite.duckduckgo.com/")
                .header("Connection", "keep-alive")
                .followRedirects(true)
                .ignoreHttpErrors(true)
                .timeout(TIMEOUT_MS)
                .get();
        return parseResults(doc);
    }

    // -------------------------------------------------------------------------
    // HTML parsing — DuckDuckGo lite version
    // -------------------------------------------------------------------------

    private List<LinkedInOsintResult> parseResults(Document doc) {
        List<LinkedInOsintResult> results = new ArrayList<>();

        // DuckDuckGo lite uses <a class="result-link"> for result links
        for (Element link : doc.select("a.result-link")) {
            String href = cleanUrl(link.attr("href"));
            if (!isLinkedInProfile(href)) continue;

            String title = link.text().trim();
            if (title.isEmpty()) continue;

            // Snippet is in a sibling td or the next tr
            String snippet = "No description available.";
            Element parentTd = link.parent();
            if (parentTd != null) {
                Element parentTr = parentTd.parent();
                if (parentTr != null) {
                    Element nextTr = parentTr.nextElementSibling();
                    if (nextTr != null) {
                        Element snippetTd = nextTr.selectFirst("td.result-snippet, td");
                        if (snippetTd != null && !snippetTd.text().trim().isEmpty()) {
                            snippet = snippetTd.text().trim();
                        }
                    }
                }
            }

            results.add(new LinkedInOsintResult(title, snippet, href));
        }

        // Fallback: scan all <a> tags for LinkedIn URLs if above found nothing
        if (results.isEmpty()) {
            for (Element link : doc.select("a[href]")) {
                String href = cleanUrl(link.attr("href"));
                if (!isLinkedInProfile(href)) continue;

                String title = link.text().trim();
                if (title.isEmpty()) title = href;

                results.add(new LinkedInOsintResult(title, "No description available.", href));
            }
        }

        return results;
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private boolean isLinkedInProfile(String url) {
        return url != null && (url.contains("linkedin.com/in/") || url.contains("linkedin.com/pub/"));
    }

    private String cleanUrl(String href) {
        if (href == null || href.isBlank()) return "";
        if (href.contains("uddg=")) {
            String[] parts = href.split("uddg=");
            if (parts.length > 1) return URLDecoder.decode(parts[1].split("&")[0], StandardCharsets.UTF_8);
        }
        if (href.startsWith("//")) return "https:" + href;
        return href;
    }

    private LinkedInOsintResult buildFallback(String name) {
        String searchUrl = "https://duckduckgo.com/?q=" + URLEncoder.encode("\"" + name + "\" site:linkedin.com/in", StandardCharsets.UTF_8);
        return new LinkedInOsintResult(
                "No LinkedIn snippet found for: " + name,
                "DuckDuckGo did not return parseable LinkedIn results. Click 'Open' to search manually.",
                searchUrl
        );
    }

    private List<LinkedInOsintResult> removeDuplicates(List<LinkedInOsintResult> input) {
        List<LinkedInOsintResult> cleaned = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (LinkedInOsintResult item : input) {
            if (item.url() != null && seen.add(item.url())) cleaned.add(item);
        }
        return cleaned;
    }

    private String randomUserAgent() {
        return USER_AGENTS.get((int) (Math.random() * USER_AGENTS.size()));
    }

    private String normalizeLithuanian(String text) {
        return text
                .replace("ą", "a").replace("č", "c").replace("ę", "e")
                .replace("ė", "e").replace("į", "i").replace("š", "s")
                .replace("ų", "u").replace("ū", "u").replace("ž", "z")
                .replace("Ą", "A").replace("Č", "C").replace("Ę", "E")
                .replace("Ė", "E").replace("Į", "I").replace("Š", "S")
                .replace("Ų", "U").replace("Ū", "U").replace("Ž", "Z");
    }
}