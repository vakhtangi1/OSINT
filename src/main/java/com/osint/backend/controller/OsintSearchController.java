package com.osint.backend.controller;

import com.osint.backend.service.FreeOsintSearchService;
import org.springframework.web.bind.annotation.*;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/osint")
@CrossOrigin(origins = "http://localhost:5173")
public class OsintSearchController {

    private final FreeOsintSearchService freeOsintSearchService;

    public OsintSearchController(FreeOsintSearchService freeOsintSearchService) {
        this.freeOsintSearchService = freeOsintSearchService;
    }

    // Existing endpoint for building search links
    @GetMapping("/links")
    public Map<String, String> buildSearchLinks(@RequestParam String query) {
        String q = query == null ? "" : query.trim();
        String encoded = URLEncoder.encode(q, StandardCharsets.UTF_8);

        Map<String, String> links = new LinkedHashMap<>();

        links.put("Google General", "https://www.google.com/search?q=" + encoded);
        links.put("Google Exact Name", "https://www.google.com/search?q=%22" + encoded + "%22");
        links.put("LinkedIn", "https://www.google.com/search?q=site%3Alinkedin.com%2Fin+%22" + encoded + "%22");
        links.put("GitHub", "https://www.google.com/search?q=site%3Agithub.com+%22" + encoded + "%22");
        links.put("PDF Documents", "https://www.google.com/search?q=%22" + encoded + "%22+filetype%3Apdf");
        links.put("DOCX Documents", "https://www.google.com/search?q=%22" + encoded + "%22+filetype%3Adocx");
        links.put("Email Exposure", "https://www.google.com/search?q=%22" + encoded + "%22+email");
        links.put("Phone Exposure", "https://www.google.com/search?q=%22" + encoded + "%22+phone");
        links.put("DuckDuckGo", "https://duckduckgo.com/?q=" + encoded);

        return links;
    }

    // NEW: Search and save person to case (completely free, no API keys)
    @PostMapping("/search-and-save")
    public List<Map<String, Object>> searchAndSave(
            @RequestParam String name,
            @RequestParam Long caseId,
            @RequestAttribute("username") String username) {

        return freeOsintSearchService.searchAndSavePerson(name, caseId, username);
    }
}