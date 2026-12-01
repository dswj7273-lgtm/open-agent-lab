package lab.openagent.pack;

import static lab.openagent.catalog.CatalogData.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.type.CollectionType;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.util.function.Function;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;
import lab.openagent.catalog.CatalogStore;
import lab.openagent.catalog.ImageAssets;
import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class PackageFormat {
    private static final int MAX_ENTRIES = 1500;
    static final int MAX_ZIP_BYTES = 16 * 1024 * 1024;
    private static final int MAX_EXPANDED_BYTES = 48 * 1024 * 1024;
    private static final int MAX_ENTRY_BYTES = ImageAssets.MAX_BYTES;
    static final String VERSION = "(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})";
    private static final Set<String> INDICES = Set.of(
        "manifest.json", "roadmaps/roadmaps.json", "roadmaps/stages.json", "chapters/chapters.json",
        "knowledge/knowledge.json", "study-plans/plans.json", "study-plans/tasks.json",
        "projects/projects.json", "interview-questions/questions.json"
    );

    record Manifest(@NotNull @Pattern(regexp = ID) String packageId, @NotBlank @Size(max = 120) String name,
                    @NotNull @Pattern(regexp = VERSION) String version,
                    @NotNull @Pattern(regexp = "starter|full|custom") String edition,
                    @NotBlank @Size(max = 16) String language, int schemaVersion,
                    @NotBlank @Size(max = 120) String author, @NotNull @Size(max = 4000) String description) {}

    record Payload(Manifest manifest, List<Roadmap> roadmaps, List<Stage> stages, List<Chapter> chapters,
                   List<Article> articles, List<Plan> plans, List<Task> tasks, List<ProjectArticle> projects,
                   List<Question> questions, List<CatalogStore.Asset> assets) {}

    private final ObjectMapper json;
    private final Validator validator;
    private final ResourcePatternResolver resources;

    PackageFormat(ObjectMapper json, Validator validator, ResourcePatternResolver resources) {
        this.json = json;
        this.validator = validator;
        this.resources = resources;
    }

    Map<String, byte[]> readZip(InputStream input) throws IOException {
        Path temporary = Files.createTempFile("open-agent-lab-package-", ".zip");
        try {
            byte[] zipBytes = input.readNBytes(MAX_ZIP_BYTES + 1);
            if (zipBytes.length > MAX_ZIP_BYTES) {
                throw invalid("ZIP 文件超过 16 MB");
            }
            Files.write(temporary, zipBytes);
            Map<String, byte[]> files = new TreeMap<>();
            int size = 0;
            try (ZipFile zip = new ZipFile(temporary.toFile(), StandardCharsets.UTF_8)) {
                if (zip.size() > MAX_ENTRIES) {
                    throw invalid("资源包文件数量超过限制");
                }
                var entries = zip.entries();
                while (entries.hasMoreElements()) {
                    ZipEntry entry = entries.nextElement();
                    String name = entry.getName();
                    checkPath(name);
                    if (entry.isDirectory()) {
                        continue;
                    }
                    try (InputStream member = zip.getInputStream(entry)) {
                        byte[] bytes = member.readNBytes(MAX_ENTRY_BYTES + 1);
                        if (bytes.length > MAX_ENTRY_BYTES || (size += bytes.length) > MAX_EXPANDED_BYTES) {
                            throw invalid("资源包解压体积超过限制");
                        }
                        var checksum = new java.util.zip.CRC32();
                        checksum.update(bytes);
                        if (checksum.getValue() != entry.getCrc() || entry.getSize() != bytes.length) {
                            throw invalid("资源包文件校验失败：" + name);
                        }
                        if (files.putIfAbsent(name, bytes) != null) {
                            throw invalid("资源包包含重复文件：" + name);
                        }
                    }
                }
            }
            return files;
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    Map<String, byte[]> bundledFiles(String directory) throws IOException {
        Map<String, byte[]> files = new TreeMap<>();
        String root = "/" + directory + "/";
        for (var resource : resources.getResources("classpath*:" + directory + "/**/*")) {
            if (!resource.isReadable()) {
                continue;
            }
            String url = resource.getURL().getPath();
            String path = url.substring(url.lastIndexOf(root) + root.length());
            if (path.isEmpty() || path.endsWith("/")) {
                continue;
            }
            try (InputStream input = resource.getInputStream()) {
                files.put(path, input.readAllBytes());
            }
        }
        return files;
    }

    Manifest manifest(Map<String, byte[]> files) throws IOException {
        Manifest manifest = json.readValue(required(files, "manifest.json"), Manifest.class);
        validate(manifest, "manifest.json");
        if (manifest.schemaVersion() != 1) {
            throw invalid("仅支持 schemaVersion 1");
        }
        return manifest;
    }

    Payload decode(Map<String, byte[]> files, Manifest manifest) throws IOException {
        var knowledge = index(files, "knowledge/knowledge.json", Knowledge.class, Knowledge::id);
        var projects = index(files, "projects/projects.json", Project.class, Project::id);
        Set<String> expected = new HashSet<>(INDICES);
        List<Article> articles = new ArrayList<>();
        List<ProjectArticle> projectArticles = new ArrayList<>();
        List<CatalogStore.Asset> assets = new ArrayList<>();
        for (Knowledge item : knowledge) {
            String path = "knowledge/" + item.id() + ".md";
            expected.add(path);
            articles.add(validate(new Article(item, markdown(files, path)), path));
        }
        for (Project item : projects) {
            String path = "projects/" + item.id() + ".md";
            expected.add(path);
            projectArticles.add(validate(new ProjectArticle(item, markdown(files, path)), path));
        }
        for (var entry : files.entrySet()) {
            String name = entry.getKey();
            if (name.startsWith("assets/")) {
                assets.add(ImageAssets.validated(name.substring("assets/".length()), entry.getValue()));
            } else if (!expected.contains(name)) {
                throw invalid("资源包包含未声明的文件：" + name);
            }
        }
        var payload = new Payload(manifest,
            index(files, "roadmaps/roadmaps.json", Roadmap.class, Roadmap::id),
            index(files, "roadmaps/stages.json", Stage.class, Stage::id),
            index(files, "chapters/chapters.json", Chapter.class, Chapter::id), articles,
            index(files, "study-plans/plans.json", Plan.class, Plan::id),
            index(files, "study-plans/tasks.json", Task.class, Task::id), projectArticles,
            index(files, "interview-questions/questions.json", Question.class, Question::id), assets);
        if (files.size() == 1) {
            throw invalid("资源包没有学习内容");
        }
        return payload;
    }

    byte[] encode(Payload payload) throws IOException {
        Map<String, byte[]> files = new TreeMap<>();
        validate(payload.manifest(), "manifest.json");
        putJson(files, "manifest.json", payload.manifest());
        putJson(files, "roadmaps/roadmaps.json", payload.roadmaps());
        putJson(files, "roadmaps/stages.json", payload.stages());
        putJson(files, "chapters/chapters.json", payload.chapters());
        putJson(files, "knowledge/knowledge.json", payload.articles().stream().map(Article::metadata).toList());
        putJson(files, "study-plans/plans.json", payload.plans());
        putJson(files, "study-plans/tasks.json", payload.tasks());
        putJson(files, "projects/projects.json", payload.projects().stream().map(ProjectArticle::metadata).toList());
        putJson(files, "interview-questions/questions.json", payload.questions());
        payload.articles().forEach(article -> files.put("knowledge/" + article.metadata().id() + ".md",
            article.markdown().getBytes(StandardCharsets.UTF_8)));
        payload.projects().forEach(article -> files.put("projects/" + article.metadata().id() + ".md",
            article.markdown().getBytes(StandardCharsets.UTF_8)));
        payload.assets().forEach(asset -> files.put("assets/" + asset.name(), asset.content()));
        if (files.size() > MAX_ENTRIES || files.values().stream().mapToLong(bytes -> bytes.length).sum() > MAX_EXPANDED_BYTES
            || files.values().stream().anyMatch(bytes -> bytes.length > MAX_ENTRY_BYTES)) {
            throw invalid("当前内容超过单个资源包的导出上限");
        }
        var output = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(output, StandardCharsets.UTF_8)) {
            for (var entry : files.entrySet()) {
                var member = new ZipEntry(entry.getKey());
                member.setTime(0);
                zip.putNextEntry(member);
                zip.write(entry.getValue());
                zip.closeEntry();
            }
        }
        if (output.size() > MAX_ZIP_BYTES) {
            throw invalid("导出的 ZIP 超过 16 MB");
        }
        return output.toByteArray();
    }

    private void putJson(Map<String, byte[]> files, String name, Object value) throws IOException {
        files.put(name, json.writerWithDefaultPrettyPrinter().writeValueAsBytes(value));
    }

    private <T> List<T> index(Map<String, byte[]> files, String path, Class<T> type, Function<T, String> key)
        throws IOException {
        if (!files.containsKey(path)) {
            return List.of();
        }
        CollectionType listType = json.getTypeFactory().constructCollectionType(List.class, type);
        List<T> result = json.readValue(files.get(path), listType);
        Set<String> ids = new HashSet<>();
        for (T item : validateList(result, path)) {
            validate(item, path);
            if (!ids.add(key.apply(item))) {
                throw invalid("资源 ID 重复：" + key.apply(item));
            }
        }
        return result;
    }

    private static <T> List<T> validateList(List<T> list, String path) {
        if (list == null || list.size() > 1500) {
            throw invalid("索引格式或数量不正确：" + path);
        }
        return list;
    }

    private <T> T validate(T value, String path) {
        if (value == null) {
            throw invalid("缺少有效内容：" + path);
        }
        var violations = validator.validate(value);
        if (!violations.isEmpty()) {
            var issue = violations.iterator().next();
            throw invalid(path + " · " + issue.getPropertyPath() + " " + issue.getMessage());
        }
        return value;
    }

    private static String markdown(Map<String, byte[]> files, String path) throws IOException {
        return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(required(files, path))).toString();
    }

    private static byte[] required(Map<String, byte[]> files, String path) {
        byte[] data = files.get(path);
        if (data == null) {
            throw invalid("资源包缺少文件：" + path);
        }
        return data;
    }

    private static void checkPath(String name) {
        if (name.length() > 240 || !name.matches("[a-zA-Z0-9._/-]+")) {
            throw invalid("压缩包文件路径无效");
        }
        String[] segments = name.split("/", -1);
        for (int index = 0; index < segments.length; index++) {
            String segment = segments[index];
            if (segment.equals(".") || segment.equals("..") || (segment.isEmpty() && index < segments.length - 1)) {
                throw invalid("压缩包文件路径无效");
            }
        }
    }

    static String digest(Map<String, byte[]> files) {
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            files.forEach((name, bytes) -> {
                digest.update(name.getBytes(StandardCharsets.UTF_8));
                digest.update((byte) 0);
                digest.update(ByteBuffer.allocate(4).putInt(bytes.length).array());
                digest.update(bytes);
            });
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static int compareVersions(String first, String second) {
        String[] left = first.split("\\.");
        String[] right = second.split("\\.");
        for (int index = 0; index < 3; index++) {
            int order = Integer.compare(Integer.parseInt(left[index]), Integer.parseInt(right[index]));
            if (order != 0) {
                return order;
            }
        }
        return 0;
    }

    static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
