package com.osint.backend.ai;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;

@Component
public class LocalMistralClient {

    @Value("${mistral.endpoint}")
    private String endpoint;

    @Value("${mistral.model}")
    private String model;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    public String generate(String prompt) {
        try {
            String requestBody = """
                    {
                      "model": "%s",
                      "messages": [
                        {
                          "role": "system",
                          "content": "You are an ethical OSINT training assistant. Analyze only public information and do not infer sensitive personal attributes."
                        },
                        {
                          "role": "user",
                          "content": "%s"
                        }
                      ],
                      "temperature": 0.3,
                      "max_tokens": 700
                    }
                    """.formatted(
                    escapeJson(model),
                    escapeJson(prompt)
            );

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString()
            );

            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return "Mistral server error: HTTP " + response.statusCode() + "\n" + response.body();
            }

            return extractContent(response.body());

        } catch (Exception e) {
            return "Error calling local Mistral server: " + e.getMessage();
        }
    }

    private String extractContent(String json) {
        String marker = "\"content\":\"";
        int start = json.indexOf(marker);

        if (start >= 0) {
            start += marker.length();
            int end = findJsonStringEnd(json, start);
            if (end > start) {
                return unescapeJson(json.substring(start, end)).trim();
            }
        }

        String textMarker = "\"text\":\"";
        start = json.indexOf(textMarker);

        if (start >= 0) {
            start += textMarker.length();
            int end = findJsonStringEnd(json, start);
            if (end > start) {
                return unescapeJson(json.substring(start, end)).trim();
            }
        }

        return json;
    }

    private int findJsonStringEnd(String text, int start) {
        boolean escaped = false;

        for (int i = start; i < text.length(); i++) {
            char c = text.charAt(i);

            if (escaped) {
                escaped = false;
            } else if (c == '\\') {
                escaped = true;
            } else if (c == '"') {
                return i;
            }
        }

        return -1;
    }

    private String escapeJson(String value) {
        if (value == null) return "";

        return value
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\r", "\\r")
                .replace("\n", "\\n")
                .replace("\t", "\\t");
    }

    private String unescapeJson(String value) {
        return value
                .replace("\\n", "\n")
                .replace("\\r", "\r")
                .replace("\\t", "\t")
                .replace("\\\"", "\"")
                .replace("\\\\", "\\");
    }
}