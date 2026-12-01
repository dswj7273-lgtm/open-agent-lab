package lab.openagent.catalog;

import static lab.openagent.catalog.CatalogData.*;
import static lab.openagent.config.Rows.CAMEL;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/content")
class ContentAdminController {
    private final CatalogStore store;
    private final JdbcClient jdbc;

    ContentAdminController(CatalogStore store, JdbcClient jdbc) {
        this.store = store;
        this.jdbc = jdbc;
    }

    @GetMapping
    Map<String, ?> index() {
        return Map.of("roadmaps", store.roadmaps(true), "stages", store.stages(), "chapters", store.chapters(),
            "plans", store.plans(), "tasks", store.tasks(), "knowledge", jdbc.sql("""
                SELECT id, title, summary, difficulty, minutes, tags, published, updated_at FROM knowledge ORDER BY title, id
                """).query(CAMEL).list());
    }

    @GetMapping("/knowledge/{id}")
    Article article(@PathVariable String id) {
        return store.article(id);
    }

    @GetMapping("/knowledge/{id}/revisions")
    List<Map<String, Object>> revisions(@PathVariable String id) {
        return jdbc.sql("""
            SELECT id, title, markdown, created_at FROM knowledge_revision
            WHERE knowledge_id=:id ORDER BY id DESC LIMIT 25
            """).param("id", id).query(CAMEL).list();
    }

    @PutMapping("/knowledge")
    @Transactional
    public Article saveArticle(@Valid @RequestBody Article item) {
        store.lock();
        store.saveArticle(item);
        store.saveArticleLinks(item.metadata());
        store.checkPrerequisites();
        return store.article(item.metadata().id());
    }

    @PostMapping("/markdown")
    @Transactional(rollbackFor = IOException.class)
    public Map<String, ?> importMarkdown(@RequestParam List<MultipartFile> files,
                                         @RequestParam(required = false) String chapterId) throws IOException {
        if (files.isEmpty() || files.size() > 30) {
            throw invalid("每次可导入 1 至 30 篇 Markdown");
        }
        if (chapterId != null && !chapterId.matches(ID)) {
            throw invalid("章节 ID 无效");
        }
        store.lock();
        if (chapterId != null && !jdbc.sql("SELECT EXISTS (SELECT 1 FROM chapter WHERE id=:id)")
            .param("id", chapterId).query(Boolean.class).single()) {
            throw invalid("选定的章节不存在");
        }

        Set<String> ids = new LinkedHashSet<>();
        var registry = jdbc.sql("SELECT id FROM knowledge").query(String.class).set();
        for (MultipartFile file : files) {
            String name = file.getOriginalFilename();
            if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".md") || name.contains("/")
                || name.contains("\\") || file.getSize() > 1_600_000) {
                throw invalid("仅支持 UTF-8 编码的 .md 文件，且每篇不超过 40 万字符");
            }
            String basename = Normalizer.normalize(name.substring(0, name.length() - 3), Normalizer.Form.NFC);
            String slug = basename.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
            String hash = UUID.nameUUIDFromBytes(basename.getBytes(StandardCharsets.UTF_8)).toString().replace("-", "");
            String id = (slug.isEmpty() || !basename.equalsIgnoreCase(slug) || slug.length() > 100)
                ? "markdown-" + hash : slug;
            String markdown;
            try {
                markdown = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(file.getBytes())).toString()
                    .replaceFirst("^\\uFEFF", "");
            } catch (java.nio.charset.CharacterCodingException ex) {
                throw invalid("Markdown 文件不是有效的 UTF-8：" + name);
            }
            if (markdown.isBlank() || markdown.length() > MARKDOWN_LIMIT || !ids.add(id)) {
                throw invalid("Markdown 内容为空、超出长度限制或资源 ID 重复：" + name);
            }
            if (registry.contains(id)) {
                var previous = store.article(id).metadata();
                store.saveArticle(new Article(previous, markdown));
            } else {
                String title = markdown.lines().filter(line -> line.startsWith("# ")).findFirst()
                    .map(line -> line.substring(2).strip()).filter(value -> !value.isBlank()).orElse(basename.strip());
                if (title.isBlank()) {
                    title = id;
                }
                List<Placement> placements = chapterId == null ? List.of() : List.of(new Placement(chapterId,
                    jdbc.sql("SELECT COALESCE(MAX(position) + 1, 0) FROM chapter_knowledge WHERE chapter_id=:id")
                        .param("id", chapterId).query(Integer.class).single()));
                var metadata = new Knowledge(id, title.substring(0, Math.min(title.length(), 120)), "",
                    Difficulty.BASIC, 30, List.of(), placements, List.of(), false);
                store.saveArticle(new Article(metadata, markdown));
                store.saveArticleLinks(metadata);
            }
        }
        return Map.of("ids", ids, "count", ids.size());
    }

    @PostMapping("/assets")
    @Transactional
    public Map<String, String> uploadImage(@RequestParam MultipartFile file) throws IOException {
        if (file.getSize() > ImageAssets.MAX_BYTES) {
            throw invalid("单张图片不能超过 3 MB");
        }
        var asset = ImageAssets.validated(file.getOriginalFilename(), file.getBytes());
        store.lock();
        store.save(asset);
        return Map.of("name", asset.name(), "url", "/api/assets/" + asset.name());
    }

    @PutMapping("/roadmaps")
    @Transactional
    public void roadmap(@Valid @RequestBody Roadmap roadmap) {
        store.lock();
        store.save(roadmap);
    }

    @PutMapping("/stages")
    @Transactional
    public void stage(@Valid @RequestBody Stage stage) {
        store.lock();
        store.save(stage);
    }

    @PutMapping("/chapters")
    @Transactional
    public void chapter(@Valid @RequestBody Chapter chapter) {
        store.lock();
        store.save(chapter);
    }

    @PutMapping("/plans")
    @Transactional
    public void plan(@Valid @RequestBody Plan plan) {
        store.lock();
        store.save(plan);
    }

    @PutMapping("/tasks")
    @Transactional
    public void task(@Valid @RequestBody Task task) {
        store.lock();
        store.save(task);
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
