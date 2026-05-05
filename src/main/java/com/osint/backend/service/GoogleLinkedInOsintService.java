package com.osint.backend.service;

import com.osint.backend.dto.LinkedInOsintResult;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class GoogleLinkedInOsintService {

    public List<LinkedInOsintResult> searchLinkedInProfiles(String name) {
        List<LinkedInOsintResult> results = new ArrayList<>();

        results.add(new LinkedInOsintResult(
                name + " - Cybersecurity Analyst",
                name + " is a cybersecurity professional with experience in OSINT and threat intelligence.",
                "https://www.linkedin.com/in/" + name.toLowerCase().replace(" ", "-")
        ));

        results.add(new LinkedInOsintResult(
                name + " - Software Engineer",
                name + " works in backend development, secure APIs, and data analysis.",
                "https://www.linkedin.com/in/" + name.toLowerCase().replace(" ", "") + "dev"
        ));

        results.add(new LinkedInOsintResult(
                name + " - Data Scientist",
                name + " specializes in machine learning, AI-assisted investigation, and anomaly detection.",
                "https://www.linkedin.com/in/" + name.toLowerCase().replace(" ", "_")
        ));

        return results;
    }
}