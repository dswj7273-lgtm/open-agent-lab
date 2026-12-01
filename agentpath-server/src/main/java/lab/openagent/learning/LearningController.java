package lab.openagent.learning;

import static lab.openagent.account.AccountController.userId;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import lab.openagent.catalog.CatalogData;
import lab.openagent.catalog.CatalogStore;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class LearningController {
    record ProgressInput(@NotNull LearningProgress.Status status) {}
    record TaskInput(@NotNull Boolean completed) {}
    record NoteInput(@NotNull @Size(max = 30000) String markdown) {}
    record BookmarkInput(@NotNull Boolean bookmarked) {}
    record MasteryInput(@NotNull LearningProgress.Mastery mastery) {}
    record MinutesInput(@Min(1) @Max(720) int minutes) {}

    private final LearningQueries queries;
    private final LearningProgress progress;
    private final CatalogStore catalog;

    LearningController(LearningQueries queries, LearningProgress progress, CatalogStore catalog) {
        this.queries = queries;
        this.progress = progress;
        this.catalog = catalog;
    }

    @GetMapping("/roadmaps")
    List<CatalogData.Roadmap> roadmaps() {
        return queries.roadmaps();
    }

    @GetMapping("/roadmaps/{id}")
    Map<String, ?> roadmap(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return queries.roadmap(userId(jwt), id);
    }

    @GetMapping("/dashboard")
    Map<String, ?> dashboard(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String roadmap) {
        return queries.dashboard(userId(jwt), queries.roadmapId(roadmap), startDate(jwt));
    }

    @GetMapping("/study")
    Map<String, ?> study(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String roadmap) {
        return queries.schedule(userId(jwt), queries.roadmapId(roadmap), startDate(jwt));
    }

    @GetMapping("/knowledge")
    List<Map<String, Object>> knowledge(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "") @Size(max = 120) String q) {
        return queries.lessons(userId(jwt), q);
    }

    @GetMapping("/knowledge/{id}")
    Map<String, ?> lesson(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return queries.lesson(userId(jwt), id);
    }

    @GetMapping("/assets/{name}")
    ResponseEntity<byte[]> asset(@PathVariable String name) {
        var asset = catalog.asset(name);
        return ResponseEntity.ok().cacheControl(CacheControl.noCache().cachePrivate())
            .contentType(MediaType.parseMediaType(asset.mediaType())).body(asset.content());
    }

    @GetMapping("/projects")
    List<Map<String, Object>> projects(@RequestParam(required = false) String roadmap) {
        return queries.projects(queries.roadmapId(roadmap));
    }

    @GetMapping("/projects/{id}")
    Map<String, ?> project(@PathVariable String id) {
        return queries.project(id);
    }

    @GetMapping("/questions")
    List<Map<String, Object>> questions(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "false") boolean due) {
        return queries.questions(userId(jwt), due);
    }

    @GetMapping("/questions/{id}/answer")
    Map<String, ?> answer(@PathVariable String id) {
        return queries.answer(id);
    }

    @GetMapping("/me/stats")
    Map<String, ?> stats(@AuthenticationPrincipal Jwt jwt) {
        return queries.stats(userId(jwt));
    }

    @GetMapping("/me/notes")
    List<Map<String, Object>> notes(@AuthenticationPrincipal Jwt jwt) {
        return queries.personal(userId(jwt), true);
    }

    @GetMapping("/me/bookmarks")
    List<Map<String, Object>> bookmarks(@AuthenticationPrincipal Jwt jwt) {
        return queries.personal(userId(jwt), false);
    }

    @PutMapping("/me/knowledge/{id}/progress")
    void saveProgress(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody ProgressInput input) {
        progress.lesson(userId(jwt), id, input.status());
    }

    @PutMapping("/me/knowledge/{id}/note")
    void note(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody NoteInput input) {
        progress.note(userId(jwt), id, input.markdown());
    }

    @PutMapping("/me/knowledge/{id}/bookmark")
    void bookmark(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody BookmarkInput input) {
        progress.bookmark(userId(jwt), id, input.bookmarked());
    }

    @PutMapping("/me/tasks/{id}")
    void task(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody TaskInput input) {
        progress.task(userId(jwt), id, input.completed());
    }

    @PutMapping("/me/questions/{id}")
    void mastery(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody MasteryInput input) {
        progress.mastery(userId(jwt), id, input.mastery());
    }

    @PostMapping("/me/study-time")
    void minutes(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody MinutesInput input) {
        progress.record(userId(jwt), input.minutes());
    }

    private static LocalDate startDate(Jwt jwt) {
        return LocalDate.parse(jwt.getClaimAsString("createdOn"));
    }
}
