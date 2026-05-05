package com.osint.backend.controller;

import com.osint.backend.dto.LinkedInOsintResult;
import com.osint.backend.service.DuckDuckGoOsintService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class LinkedInOsintController {

    private final DuckDuckGoOsintService service;

    public LinkedInOsintController(DuckDuckGoOsintService service) {
        this.service = service;
    }

    @GetMapping("/api/osint/linkedin")
    public List<LinkedInOsintResult> searchLinkedIn(@RequestParam String name) throws Exception {
        return service.searchLinkedInProfiles(name);
    }
}