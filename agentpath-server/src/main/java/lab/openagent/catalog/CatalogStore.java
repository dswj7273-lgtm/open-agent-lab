package lab.openagent.catalog;

import static lab.openagent.catalog.CatalogData.*;
import static lab.openagent.config.Rows.CAMEL;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
public class CatalogStore {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    CatalogStore(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void lock() {
        jdbc.sql("SELECT id FROM app_installation WHERE id = 1 FOR UPDATE").query(Integer.class).single();
    }

    public void save(Roadmap roadmap) {
        jdbc.sql("""
            INSERT INTO roadmap (id, title, description, audience, position, published)
            VALUES (:id, :title, :description, :audience, :position, :published)
            ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
                audience=EXCLUDED.audience, position=EXCLUDED.position, published=EXCLUDED.published,
                updated_at=CURRENT_TIMESTAMP
            """).paramSource(roadmap).update();
    }

    public void save(Stage stage) {
        jdbc.sql("""
            INSERT INTO roadmap_stage (id, roadmap_id, title, description, position)
            VALUES (:id, :roadmapId, :title, :description, :position)
            ON CONFLICT (id) DO UPDATE SET roadmap_id=EXCLUDED.roadmap_id, title=EXCLUDED.title,
                description=EXCLUDED.description, position=EXCLUDED.position, updated_at=CURRENT_TIMESTAMP
            """).paramSource(stage).update();
    }

    public void save(Chapter chapter) {
        jdbc.sql("""
            INSERT INTO chapter (id, stage_id, title, position)
            VALUES (:id, :stageId, :title, :position)
            ON CONFLICT (id) DO UPDATE SET stage_id=EXCLUDED.stage_id, title=EXCLUDED.title,
                position=EXCLUDED.position, updated_at=CURRENT_TIMESTAMP
            """).paramSource(chapter).update();
    }

    public void saveArticle(Article article) {
        Knowledge knowledge = article.metadata();
        jdbc.sql("""
            INSERT INTO knowledge (id, title, summary, difficulty, minutes, tags, markdown, published)
            VALUES (:id, :title, :summary, :difficultyValue, :minutes,
                ARRAY(SELECT jsonb_array_elements_text(CAST(:tagsJson AS jsonb))), :markdown, :published)
            ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, summary=EXCLUDED.summary,
                difficulty=EXCLUDED.difficulty, minutes=EXCLUDED.minutes, tags=EXCLUDED.tags,
                markdown=EXCLUDED.markdown, published=EXCLUDED.published, updated_at=now()
            WHERE (knowledge.title, knowledge.summary, knowledge.difficulty, knowledge.minutes, knowledge.tags,
                   knowledge.markdown, knowledge.published) IS DISTINCT FROM
                  (EXCLUDED.title, EXCLUDED.summary, EXCLUDED.difficulty, EXCLUDED.minutes, EXCLUDED.tags,
                   EXCLUDED.markdown, EXCLUDED.published)
            """).param("id", knowledge.id()).param("title", knowledge.title()).param("summary", knowledge.summary())
            .param("minutes", knowledge.minutes()).param("published", knowledge.published())
            .param("difficultyValue", knowledge.difficulty().name())
            .param("tagsJson", json(knowledge.tags())).param("markdown", article.markdown()).update();
        jdbc.sql("""
            INSERT INTO knowledge_revision (knowledge_id, title, markdown)
            SELECT :id, :title, :markdown
            WHERE NOT EXISTS (
                SELECT 1 FROM (SELECT title, markdown FROM knowledge_revision
                    WHERE knowledge_id = :id ORDER BY id DESC LIMIT 1) latest
                WHERE latest.title = :title AND latest.markdown = :markdown
            )
            """).param("id", knowledge.id()).param("title", knowledge.title()).param("markdown", article.markdown())
            .update();
    }

    public void saveArticleLinks(Knowledge knowledge) {
        jdbc.sql("DELETE FROM chapter_knowledge WHERE knowledge_id = :id").param("id", knowledge.id()).update();
        for (var placement : knowledge.placements()) {
            jdbc.sql("INSERT INTO chapter_knowledge (chapter_id, knowledge_id, position) VALUES (:chapter, :id, :position)")
                .param("chapter", placement.chapterId()).param("id", knowledge.id())
                .param("position", placement.position()).update();
        }
        jdbc.sql("DELETE FROM knowledge_relation WHERE knowledge_id = :id").param("id", knowledge.id()).update();
        for (var relation : knowledge.relations()) {
            jdbc.sql("INSERT INTO knowledge_relation (knowledge_id, related_id, kind) VALUES (:id, :related, :kind)")
                .param("id", knowledge.id()).param("related", relation.relatedId())
                .param("kind", relation.kind().name()).update();
        }
    }

    public void checkPrerequisites() {
        boolean cycle = jdbc.sql("""
            WITH RECURSIVE dependencies(origin, destination) AS (
                SELECT knowledge_id, related_id FROM knowledge_relation WHERE kind = 'PREREQUISITE'
                UNION
                SELECT d.origin, r.related_id FROM dependencies d JOIN knowledge_relation r
                    ON r.knowledge_id = d.destination WHERE r.kind = 'PREREQUISITE'
            )
            SELECT EXISTS (SELECT 1 FROM dependencies WHERE origin = destination)
            """).query(Boolean.class).single();
        if (cycle) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "前置知识不能形成循环依赖");
        }
    }

    public void save(Plan plan) {
        jdbc.sql("""
            INSERT INTO study_plan (id, roadmap_id, title, description, week, published)
            VALUES (:id, :roadmapId, :title, :description, :week, :published)
            ON CONFLICT (id) DO UPDATE SET roadmap_id=EXCLUDED.roadmap_id, title=EXCLUDED.title,
                description=EXCLUDED.description, week=EXCLUDED.week, published=EXCLUDED.published,
                updated_at=CURRENT_TIMESTAMP
            """).paramSource(plan).update();
    }

    public void save(Task task) {
        jdbc.sql("""
            INSERT INTO study_task (id, plan_id, day, title, kind, minutes, instructions, position)
            VALUES (:id, :planId, :day, :title, :kindValue, :minutes, :instructions, :position)
            ON CONFLICT (id) DO UPDATE SET plan_id=EXCLUDED.plan_id, day=EXCLUDED.day, title=EXCLUDED.title,
                kind=EXCLUDED.kind, minutes=EXCLUDED.minutes, instructions=EXCLUDED.instructions,
                position=EXCLUDED.position, updated_at=CURRENT_TIMESTAMP
            """).param("id", task.id()).param("planId", task.planId()).param("day", task.day()).param("title", task.title())
            .param("minutes", task.minutes()).param("instructions", task.instructions()).param("position", task.position())
            .param("kindValue", task.kind().name()).update();
        jdbc.sql("DELETE FROM study_task_knowledge WHERE task_id = :id").param("id", task.id()).update();
        for (int position = 0; position < task.knowledgeIds().size(); position++) {
            jdbc.sql("INSERT INTO study_task_knowledge (task_id, knowledge_id, position) VALUES (:id, :knowledge, :position)")
                .param("id", task.id()).param("knowledge", task.knowledgeIds().get(position))
                .param("position", position).update();
        }
    }

    public void save(ProjectArticle article) {
        Project project = article.metadata();
        jdbc.sql("""
            INSERT INTO practice_project (id, roadmap_id, title, summary, difficulty, position, markdown)
            VALUES (:id, :roadmapId, :title, :summary, :difficultyValue, :position, :markdown)
            ON CONFLICT (id) DO UPDATE SET roadmap_id=EXCLUDED.roadmap_id, title=EXCLUDED.title,
                summary=EXCLUDED.summary, difficulty=EXCLUDED.difficulty, position=EXCLUDED.position,
                markdown=EXCLUDED.markdown, updated_at=CURRENT_TIMESTAMP
            """).param("id", project.id()).param("roadmapId", project.roadmapId()).param("title", project.title())
            .param("summary", project.summary()).param("position", project.position())
            .param("difficultyValue", project.difficulty().name())
            .param("markdown", article.markdown()).update();
    }

    public void save(Question question) {
        jdbc.sql("""
            INSERT INTO interview_question (id, title, category, difficulty, answer, short_answer)
            VALUES (:id, :title, :category, :difficultyValue, :answer, :shortAnswer)
            ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, category=EXCLUDED.category,
                difficulty=EXCLUDED.difficulty, answer=EXCLUDED.answer, short_answer=EXCLUDED.short_answer,
                updated_at=CURRENT_TIMESTAMP
            """).param("id", question.id()).param("title", question.title()).param("category", question.category())
            .param("answer", question.answer()).param("shortAnswer", question.shortAnswer())
            .param("difficultyValue", question.difficulty().name()).update();
        jdbc.sql("DELETE FROM question_knowledge WHERE question_id = :id").param("id", question.id()).update();
        for (String knowledgeId : question.knowledgeIds()) {
            jdbc.sql("INSERT INTO question_knowledge (question_id, knowledge_id) VALUES (:id, :knowledge)")
                .param("id", question.id()).param("knowledge", knowledgeId).update();
        }
    }

    public record Asset(String name, String mediaType, byte[] content) {}

    public void save(Asset asset) {
        jdbc.sql("""
            INSERT INTO asset (name, media_type, content) VALUES (:name, :mediaType, :content)
            ON CONFLICT (name) DO UPDATE SET media_type=EXCLUDED.media_type, content=EXCLUDED.content,
                updated_at=CURRENT_TIMESTAMP
            """).paramSource(asset).update();
    }

    public Asset asset(String name) {
        return jdbc.sql("SELECT name, media_type, content FROM asset WHERE name = :name").param("name", name)
            .query(Asset.class).optional().orElseThrow(() -> missing("图片不存在"));
    }

    public List<Asset> assets() {
        return jdbc.sql("SELECT name, media_type, content FROM asset ORDER BY name").query(Asset.class).list();
    }

    public List<Roadmap> roadmaps(boolean admin) {
        return jdbc.sql("""
            SELECT id, title, description, audience, position, published FROM roadmap
            WHERE :admin OR published ORDER BY position, id
            """).param("admin", admin).query(Roadmap.class).list();
    }

    public List<Stage> stages() {
        return jdbc.sql("SELECT id, roadmap_id, title, description, position FROM roadmap_stage ORDER BY position, id")
            .query(Stage.class).list();
    }

    public List<Chapter> chapters() {
        return jdbc.sql("SELECT id, stage_id, title, position FROM chapter ORDER BY position, id")
            .query(Chapter.class).list();
    }

    public List<Plan> plans() {
        return jdbc.sql("SELECT id, roadmap_id, title, description, week, published FROM study_plan ORDER BY week, id")
            .query(Plan.class).list();
    }

    public List<Task> tasks() {
        return jdbc.sql("""
            SELECT t.id, t.plan_id, t.day, t.title, t.kind, t.minutes, t.instructions, t.position,
                ARRAY(SELECT knowledge_id FROM study_task_knowledge WHERE task_id = t.id
                ORDER BY position, knowledge_id) AS knowledge_ids
            FROM study_task t ORDER BY t.plan_id, t.day, t.position, t.id
            """).query(CAMEL).list().stream().map(row -> json.convertValue(row, Task.class)).toList();
    }

    public List<Article> articles() {
        var rows = jdbc.sql("""
            SELECT id, title, summary, difficulty, minutes, tags, markdown, published
            FROM knowledge ORDER BY id
            """).query(CAMEL).list();
        return articles(rows);
    }

    public Article article(String id) {
        var row = jdbc.sql("""
            SELECT id, title, summary, difficulty, minutes, tags, markdown, published FROM knowledge WHERE id = :id
            """).param("id", id).query(CAMEL).optional().orElseThrow(() -> missing("知识点不存在"));
        return articles(List.of(row)).getFirst();
    }

    private List<Article> articles(List<Map<String, Object>> rows) {
        var placements = jdbc.sql("""
            SELECT knowledge_id, chapter_id, position FROM chapter_knowledge ORDER BY position, chapter_id
            """).query((rs, n) -> Map.entry(rs.getString(1), new Placement(rs.getString(2), rs.getInt(3)))).list();
        var relations = jdbc.sql("""
            SELECT knowledge_id, related_id, kind FROM knowledge_relation ORDER BY kind, related_id
            """).query((rs, n) -> Map.entry(rs.getString(1),
                new Relation(rs.getString(2), RelationKind.valueOf(rs.getString(3))))).list();
        Map<String, List<Placement>> byChapter = group(placements);
        Map<String, List<Relation>> byRelation = group(relations);
        return rows.stream().map(row -> {
            String id = (String) row.get("id");
            String markdown = (String) row.remove("markdown");
            row.put("placements", byChapter.getOrDefault(id, List.of()));
            row.put("relations", byRelation.getOrDefault(id, List.of()));
            return new Article(json.convertValue(row, Knowledge.class), markdown);
        }).toList();
    }

    public List<ProjectArticle> projects() {
        return jdbc.sql("""
            SELECT id, roadmap_id, title, summary, difficulty, position, markdown FROM practice_project ORDER BY position, id
            """).query(CAMEL).list().stream().map(row -> {
                String markdown = (String) row.remove("markdown");
                return new ProjectArticle(json.convertValue(row, Project.class), markdown);
            }).toList();
    }

    public List<Question> questions() {
        return jdbc.sql("""
            SELECT q.id, q.title, q.category, q.difficulty, q.answer, q.short_answer,
                ARRAY(SELECT knowledge_id FROM question_knowledge WHERE question_id=q.id
                ORDER BY knowledge_id) AS knowledge_ids FROM interview_question q ORDER BY q.id
            """).query(CAMEL).list().stream().map(row -> json.convertValue(row, Question.class)).toList();
    }

    private static <T> Map<String, List<T>> group(List<Map.Entry<String, T>> list) {
        Map<String, List<T>> grouped = new java.util.HashMap<>();
        list.forEach(entry -> grouped.computeIfAbsent(entry.getKey(), key -> new ArrayList<>()).add(entry.getValue()));
        return grouped;
    }

    private String json(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("无法编码学习内容", e);
        }
    }

    public static ResponseStatusException missing(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }
}
