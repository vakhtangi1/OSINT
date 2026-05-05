package com.osint.backend.service;

import com.osint.backend.dto.LinkedInOsintResult;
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

@Service
public class DuckDuckGoOsintService {

    private static final Logger log = LoggerFactory.getLogger(DuckDuckGoOsintService.class);

    private static final int TIMEOUT_MS      = 15_000;
    private static final int MAX_RETRIES     = 2;
    private static final int RETRY_DELAY_MS  = 1_500;
    private static final int MAX_RESULTS     = 10;

    private static final List<String> USER_AGENTS = List.of(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/123.0 Safari/537.36",
            "Mozilla/5.0 (Windows NT 10.0; rv:124.0) Gecko/20100101 Firefox/124.0"
    );

    // -------------------------------------------------------------------------
    // Public API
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
                log.debug("Query '{}' → {} result(s)", query, batch.size());

                if (results.size() >= MAX_RESULTS) break;

            } catch (Exception e) {
                // One failing query should never kill the whole search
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
                log.debug("Attempt {}/{} failed for query '{}': {}", attempt, MAX_RETRIES, query, e.getMessage());

                if (attempt < MAX_RETRIES) {
                    Thread.sleep(RETRY_DELAY_MS);
                }
            }
        }

        throw lastError;
    }

    private List<LinkedInOsintResult> fetchAndParse(String query) throws Exception {
        String url = "https://html.duckduckgo.com/html/?q="
                + URLEncoder.encode(query, StandardCharsets.UTF_8);

        String userAgent = randomUserAgent();

        Document doc = Jsoup.connect(url)
                .userAgent(userAgent)
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("Accept", "text/html,application/xhtml+xml")
                .timeout(TIMEOUT_MS)
                .get();

        return parseResults(doc);
    }

    // -------------------------------------------------------------------------
    // HTML parsing
    // -------------------------------------------------------------------------

    private List<LinkedInOsintResult> parseResults(Document doc) {
        List<LinkedInOsintResult> results = new ArrayList<>();

        for (Element result : doc.select(".result, .web-result")) {
            Element titleEl   = result.selectFirst("a.result__a, .result__title a, h2 a, a[href]");
            Element snippetEl = result.selectFirst(".result__snippet, .result__body, .result__extras");

            if (titleEl == null) continue;

            String title   = titleEl.text().trim();
            String snippet = snippetEl != null ? snippetEl.text().trim() : "No description available.";
            String link    = cleanUrl(titleEl.attr("href"));

            if (isLinkedInProfile(link)) {
                results.add(new LinkedInOsintResult(title, snippet, link));
            }
        }

        return results;
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private boolean isLinkedInProfile(String url) {
        return url.contains("linkedin.com/in/") || url.contains("linkedin.com/pub/");
    }

    private String cleanUrl(String href) {
        if (href == null || href.isBlank()) return "";

        // DuckDuckGo wraps real URLs in a redirect: extract the uddg= parameter
        if (href.contains("uddg=")) {
            String[] parts = href.split("uddg=");
            if (parts.length > 1) {
                String encoded = parts[1].split("&")[0];
                return URLDecoder.decode(encoded, StandardCharsets.UTF_8);
            }
        }

        if (href.startsWith("//")) return "https:" + href;

        return href;
    }

    private LinkedInOsintResult buildFallback(String name) {
        String searchUrl = "https://duckduckgo.com/?q="
                + URLEncoder.encode("\"" + name + "\" site:linkedin.com/in", StandardCharsets.UTF_8);

        return new LinkedInOsintResult(
                "No LinkedIn snippet found for: " + name,
                "DuckDuckGo did not return parseable LinkedIn results. " +
                        "Click 'Open' to search manually, or consider using Google Custom Search API for reliable results.",
                searchUrl
        );
    }

    private List<LinkedInOsintResult> removeDuplicates(List<LinkedInOsintResult> input) {
        List<LinkedInOsintResult> cleaned = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();

        for (LinkedInOsintResult item : input) {
            if (item.url() != null && seen.add(item.url())) {
                cleaned.add(item);
            }
        }

        return cleaned;
    }

    private String randomUserAgent() {
        int index = (int) (Math.random() * USER_AGENTS.size());
        return USER_AGENTS.get(index);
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