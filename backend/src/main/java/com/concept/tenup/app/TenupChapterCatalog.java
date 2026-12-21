package com.concept.tenup.app;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * TenUp's Maths chapters (resources/tenup/chapters.json, generated from TenUp's content) and which
 * ACADIA syllabus topic is which chapter.
 */
@Component
public class TenupChapterCatalog {

    /** ACADIA subject codes that are Maths. */
    static final Set<String> MATHS_CODES = Set.of("MATH", "MATHS", "MATHEMATICS");
    private static final Pattern CODE = Pattern.compile("^MATHS_(STD|[6-9])-\\d{2}$");

    public record Chapter(String code, int grade, String name) {}

    private final List<Chapter> chapters;

    public TenupChapterCatalog() {
        this(load());
    }

    TenupChapterCatalog(List<Chapter> chapters) {
        this.chapters = List.copyOf(chapters);
    }

    private static List<Chapter> load() {
        try (InputStream in = new ClassPathResource("tenup/chapters.json").getInputStream()) {
            JsonNode root = new ObjectMapper().readTree(in);
            List<Chapter> list = new ArrayList<>();
            for (JsonNode c : root.path("chapters")) {
                list.add(new Chapter(c.path("code").asText(), c.path("grade").asInt(), c.path("name").asText()));
            }
            return list;
        } catch (IOException e) {
            throw new IllegalStateException("tenup/chapters.json could not be read", e);
        }
    }

    public List<Chapter> chapters() {
        return Collections.unmodifiableList(chapters);
    }

    public Optional<Chapter> byCode(String code) {
        return chapters.stream().filter(c -> c.code().equals(code)).findFirst();
    }

    /**
     * The TenUp chapter for an ACADIA topic: the one the school set, if TenUp has it for that class;
     * otherwise a Maths topic whose name matches a chapter of the same class.
     */
    public Optional<Chapter> match(String subjectCode, Integer standard, String topicName, String setChapter) {
        if (standard == null) return Optional.empty();
        if (setChapter != null && !setChapter.isBlank()) {
            return byCode(setChapter.trim()).filter(c -> c.grade() == standard);
        }
        if (subjectCode == null || !MATHS_CODES.contains(subjectCode.trim().toUpperCase(Locale.ROOT))) return Optional.empty();
        String wanted = normalise(topicName);
        if (wanted.isEmpty()) return Optional.empty();
        return chapters.stream().filter(c -> c.grade() == standard && normalise(c.name()).equals(wanted)).findFirst();
    }

    /** Lower case, letters and digits only, without a leading "chapter 3" or "ch 3". */
    static String normalise(String name) {
        if (name == null) return "";
        String s = name.toLowerCase(Locale.ROOT)
                .replace('&', ' ')
                .replaceAll("[^a-z0-9 ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        s = s.replaceFirst("^(chapter|ch)\\s*\\d+\\s*", "");
        s = s.replaceAll("\\band\\b", " ").replaceAll("\\s+", " ").trim();
        return s;
    }

    /** A chapter code TenUp would accept from ACADIA. */
    public static boolean validCode(String code) {
        return code != null && CODE.matcher(code).matches();
    }
}
