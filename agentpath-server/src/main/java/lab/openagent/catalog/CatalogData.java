package lab.openagent.catalog;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public final class CatalogData {
    public static final String ID = "[a-z0-9][a-z0-9-]{0,99}";
    public static final String ASSET = "[a-zA-Z0-9][a-zA-Z0-9._-]{0,174}\\.(png|jpg|jpeg|gif|webp)";
    public static final int MARKDOWN_LIMIT = 400_000;

    private CatalogData() {}

    public enum Difficulty { BASIC, INTERMEDIATE, ADVANCED }
    public enum TaskKind { READ, CODE, REVIEW }
    public enum RelationKind { PREREQUISITE, RELATED }

    public record Roadmap(@NotNull @Pattern(regexp = ID) String id, @NotBlank @Size(max = 120) String title,
                          @NotNull @Size(max = 4000) String description, @NotBlank @Size(max = 80) String audience,
                          @Min(0) int position, boolean published) {}
    public record Stage(@NotNull @Pattern(regexp = ID) String id, @NotNull @Pattern(regexp = ID) String roadmapId,
                        @NotBlank @Size(max = 120) String title, @NotNull @Size(max = 4000) String description,
                        @Min(0) int position) {}
    public record Chapter(@NotNull @Pattern(regexp = ID) String id, @NotNull @Pattern(regexp = ID) String stageId,
                          @NotBlank @Size(max = 120) String title, @Min(0) int position) {}
    public record Placement(@NotNull @Pattern(regexp = ID) String chapterId, @Min(0) int position) {}
    public record Relation(@NotNull @Pattern(regexp = ID) String relatedId, @NotNull RelationKind kind) {}
    public record Knowledge(
        @NotNull @Pattern(regexp = ID) String id, @NotBlank @Size(max = 120) String title,
        @NotNull @Size(max = 4000) String summary, @NotNull Difficulty difficulty,
        @Min(1) @Max(1440) int minutes, @NotNull @Size(max = 24) List<@NotBlank @Size(max = 40) String> tags,
        @NotNull @Size(max = 100) List<@NotNull @Valid Placement> placements,
        @NotNull @Size(max = 100) List<@NotNull @Valid Relation> relations,
        boolean published
    ) {}
    public record Article(@NotNull @Valid Knowledge metadata, @NotBlank @Size(max = MARKDOWN_LIMIT) String markdown) {}
    public record Plan(@NotNull @Pattern(regexp = ID) String id, @NotNull @Pattern(regexp = ID) String roadmapId,
                       @NotBlank @Size(max = 120) String title, @NotNull @Size(max = 4000) String description,
                       @Min(1) @Max(260) int week, boolean published) {}
    public record Task(
        @NotNull @Pattern(regexp = ID) String id, @NotNull @Pattern(regexp = ID) String planId,
        @Min(1) @Max(7) int day, @NotBlank @Size(max = 120) String title,
        @NotNull TaskKind kind, @Min(1) @Max(1440) int minutes,
        @NotBlank @Size(max = 30000) String instructions, @Min(0) int position,
        @NotNull @Size(max = 100) List<@NotNull @Pattern(regexp = ID) String> knowledgeIds
    ) {}
    public record Project(@NotNull @Pattern(regexp = ID) String id, @NotNull @Pattern(regexp = ID) String roadmapId,
                          @NotBlank @Size(max = 120) String title, @NotNull @Size(max = 4000) String summary,
                          @NotNull Difficulty difficulty, @Min(0) int position) {}
    public record ProjectArticle(@NotNull @Valid Project metadata, @NotBlank @Size(max = MARKDOWN_LIMIT) String markdown) {}
    public record Question(
        @NotNull @Pattern(regexp = ID) String id, @NotBlank @Size(max = 120) String title,
        @NotBlank @Size(max = 80) String category, @NotNull Difficulty difficulty,
        @NotBlank @Size(max = 30000) String answer, @NotBlank @Size(max = 8000) String shortAnswer,
        @NotNull @Size(max = 100) List<@NotNull @Pattern(regexp = ID) String> knowledgeIds
    ) {}
}
