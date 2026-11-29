package com.osint.backend.ai;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

@Component
public class LocalMistralClient {

    @Value("${groq.api-key}")
    private String apiKey;

    @Value("${groq.model}")
    private String model;

    private static final String GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(30))
            .build();

    public String generate(String prompt) {
        return generateInternal(prompt, false);
    }

    public String generateWithSearch(String prompt) {
        return generateInternal(prompt, true);
    }

    private String generateInternal(String prompt, boolean webSearch) {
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
                      "max_completion_tokens": 4096
                    %s
                    }
                    """.formatted(
                    escapeJson(model),
                    escapeJson(prompt),
                    webSearch
                            ? """
                              ,
                              "reasoning_effort": "low",
                              "tool_choice": "required",
                              "tools": [
                                {"type": "browser_search"}
                              ]
                              """
                            : ""
            );

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(GROQ_ENDPOINT))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .timeout(Duration.ofSeconds(60))
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString()
            );

            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException(
                        "Groq API error: HTTP " + response.statusCode()
                                + " - " + response.body()
                );
            }

            return extractContent(response.body());

        } catch (Exception e) {
            System.err.println("Error calling Groq API: " + e.getMessage());

            throw new IllegalStateException(
                    "Error calling Groq API: " + e.getMessage(), e
            );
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