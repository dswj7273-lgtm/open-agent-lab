package lab.openagent.learning;

import static lab.openagent.catalog.CatalogStore.missing;
import static lab.openagent.config.Rows.CAMEL;

import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import lab.openagent.catalog.CatalogData.Roadmap;
import lab.openagent.catalog.CatalogStore;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class LearningQueries {
    private static final String KNOWLEDGE_COLUMNS = """
        k.id, k.title, k.summary, k.difficulty, k.minutes, k.tags,
        COALESCE(p.status, 'NEW') AS status, p.updated_at,
        EXISTS (SELECT 1 FROM user_bookmark b WHERE b.knowledge_id=k.id AND b.user_id=:user) AS bookmarked
        """;
    private static final String KNOWLEDGE_JOIN = """
         FROM knowledge k LEFT JOIN user_progress p ON p.knowledge_id=k.id AND p.user_id=:user
        """;

    private final JdbcClient jdbc;
    private final CatalogStore catalog;
    private final Clock clock;

    LearningQueries(JdbcClient jdbc, CatalogStore catalog, Clock clock) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.clock = clock;
    }

    List<Roadmap> roadmaps() {
        return catalog.roadmaps(false);
    }

    String roadmapId(String id) {
        var roadmaps = roadmaps();
        if (id == null && !roadmaps.isEmpty()) {
            return roadmaps.getFirst().id();
        }
        return roadmaps.stream().filter(item -> item.id().equals(id)).findFirst().map(Roadmap::id)
            .orElseThrow(() -> missing("学习路线不存在"));
    }

    Map<String, ?> roadmap(long user, String id) {
        var roadmap = roadmaps().stream().filter(item -> item.id().equals(id)).findFirst()
            .orElseThrow(() -> missing("学习路线不存在"));
        List<Map<String, Object>> stages = jdbc.sql("""
            SELECT id, title, description, position FROM roadmap_stage WHERE roadmap_id=:id ORDER BY position, id
            """).param("id", id).query(CAMEL).list();
        List<Map<String, Object>> chapters = jdbc.sql("""
            SELECT c.id, c.stage_id, c.title FROM chapter c JOIN roadmap_stage s ON s.id=c.stage_id
            WHERE s.roadmap_id=:id ORDER BY c.position, c.id
            """).param("id", id).query(CAMEL).list();
        List<Map<String, Object>> lessons = roadmapLessons(user, id);
        for (var stage : stages) {
            stage.put("chapters", chapters.stream().filter(chapter -> chapter.get("stageId").equals(stage.get("id"))).toList());
        }
        for (var chapter : chapters) {
            chapter.put("lessons", lessons.stream().filter(lesson -> lesson.get("chapterId").equals(chapter.get("id"))).toList());
        }
        return Map.of("roadmap", roadmap, "stages", stages);
    }

    private List<Map<String, Object>> roadmapLessons(long user, String id) {
        return jdbc.sql("SELECT ck.chapter_id, c.title AS chapter_title, s.id AS stage_id, s.title AS stage_title, "
            + KNOWLEDGE_COLUMNS + KNOWLEDGE_JOIN + """
            JOIN chapter_knowledge ck ON ck.knowledge_id=k.id JOIN chapter c ON c.id=ck.chapter_id
            JOIN roadmap_stage s ON s.id=c.stage_id
            WHERE k.published AND s.roadmap_id=:id ORDER BY s.position, c.position, ck.position, k.id
            """).param("id", id).param("user", user).query(CAMEL).list();
    }

    List<Map<String, Object>> lessons(long user, String term) {
        String pattern = "%" + term.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        return jdbc.sql("SELECT " + KNOWLEDGE_COLUMNS + KNOWLEDGE_JOIN + """
            WHERE k.published AND (LOWER(k.title) LIKE :pattern ESCAPE '!' OR LOWER(k.summary) LIKE :pattern ESCAPE '!'
                OR LOWER(array_to_string(k.tags, ' ')) LIKE :pattern ESCAPE '!' OR LOWER(k.markdown) LIKE :pattern ESCAPE '!')
            ORDER BY (LOWER(k.title) LIKE :pattern ESCAPE '!') DESC, k.title, k.id LIMIT 150
            """).param("user", user).param("pattern", pattern).query(CAMEL).list();
    }

    Map<String, Object> lesson(long user, String id) {
        var lesson = jdbc.sql("SELECT k.markdown, n.markdown AS note, " + KNOWLEDGE_COLUMNS + KNOWLEDGE_JOIN + """
            LEFT JOIN user_note n ON n.knowledge_id=k.id AND n.user_id=:user
            WHERE k.id=:id AND k.published
            """).param("user", user).param("id", id).query(CAMEL).optional()
            .orElseThrow(() -> missing("知识点不存在或尚未发布"));
        lesson.put("locations", jdbc.sql("""
            SELECT r.id AS roadmap_id, r.title AS roadmap_title, s.title AS stage_title, c.title AS chapter_title
            FROM chapter_knowledge k JOIN chapter c ON c.id=k.chapter_id JOIN roadmap_stage s ON s.id=c.stage_id
            JOIN roadmap r ON r.id=s.roadmap_id WHERE k.knowledge_id=:id AND r.published
            ORDER BY r.position, s.position, c.position
            """).param("id", id).query(CAMEL).list());
        lesson.put("relations", jdbc.sql("""
            SELECT k.id, k.title, relation.kind FROM knowledge_relation relation JOIN knowledge k ON k.id=relation.related_id
            WHERE relation.knowledge_id=:id AND k.published ORDER BY relation.kind, k.title
            """).param("id", id).query(CAMEL).list());
        return lesson;
    }

    Map<String, ?> schedule(long user, String roadmapId, LocalDate started) {
        LocalDate today = LocalDate.now(clock);
        long elapsed = Math.max(0, ChronoUnit.DAYS.between(started, today));
        var plans = jdbc.sql("""
            SELECT id, title, description, week FROM study_plan WHERE published AND roadmap_id=:id ORDER BY week, id
            """).param("id", roadmapId).query(CAMEL).list();
        var tasks = jdbc.sql("""
            SELECT task.id, task.plan_id, task.day, task.title, task.kind, task.minutes, task.instructions,
                done.completed_at IS NOT NULL AS completed,
                ARRAY(SELECT k.id FROM study_task_knowledge link JOIN knowledge k ON k.id=link.knowledge_id
                      WHERE link.task_id=task.id AND k.published ORDER BY link.position, k.id) AS knowledge_ids
            FROM study_task task JOIN study_plan plan ON task.plan_id=plan.id
            LEFT JOIN user_task_progress done ON done.task_id=task.id AND done.user_id=:user
            WHERE plan.published AND plan.roadmap_id=:id ORDER BY task.day, task.position, task.id
            """).param("user", user).param("id", roadmapId).query(CAMEL).list();
        for (var plan : plans) {
            plan.put("tasks", tasks.stream().filter(task -> task.get("planId").equals(plan.get("id"))).toList());
        }
        return Map.of("today", today, "currentWeek", elapsed / 7 + 1, "currentDay", elapsed % 7 + 1, "plans", plans);
    }

    @SuppressWarnings("unchecked")
    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(long user, String roadmapId, LocalDate started) {
        var lessons = new LinkedHashMap<Object, Map<String, Object>>();
        roadmapLessons(user, roadmapId).forEach(lesson -> lessons.putIfAbsent(lesson.get("id"), lesson));
        var ordered = lessons.values();
        long completed = ordered.stream().filter(lesson -> "COMPLETED".equals(lesson.get("status"))).count();
        var next = ordered.stream().filter(lesson -> "IN_PROGRESS".equals(lesson.get("status")))
            .max(Comparator.comparing(lesson -> (Date) lesson.get("updatedAt")))
            .or(() -> ordered.stream().filter(lesson -> "NEW".equals(lesson.get("status"))).findFirst()).orElse(null);
        var recent = jdbc.sql("SELECT " + KNOWLEDGE_COLUMNS + KNOWLEDGE_JOIN + """
            WHERE k.published AND p.updated_at IS NOT NULL ORDER BY p.updated_at DESC, k.id LIMIT 4
            """).param("user", user).query(CAMEL).list();
        var schedule = schedule(user, roadmapId, started);
        long week = ((Number) schedule.get("currentWeek")).longValue();
        long day = ((Number) schedule.get("currentDay")).longValue();
        var plans = (List<Map<String, Object>>) schedule.get("plans");
        var todayTasks = plans.stream().filter(plan -> ((Number) plan.get("week")).longValue() == week)
            .flatMap(plan -> ((List<Map<String, Object>>) plan.get("tasks")).stream())
            .filter(task -> ((Number) task.get("day")).longValue() == day).toList();
        var stats = stats(user);
        Map<String, Object> dashboard = new LinkedHashMap<>(stats);
        dashboard.put("completed", completed);
        dashboard.put("total", ordered.size());
        dashboard.put("next", next);
        dashboard.put("recent", recent);
        dashboard.put("todayTasks", todayTasks);
        dashboard.put("currentWeek", week);
        dashboard.put("currentDay", day);
        dashboard.put("project", projects(roadmapId).stream().findFirst().orElse(null));
        dashboard.put("dueReview", questions(user, true).size());
        return dashboard;
    }

    Map<String, Object> stats(long user) {
        LocalDate today = LocalDate.now(clock);
        var activity = jdbc.sql("""
            SELECT study_day AS day, minutes FROM user_study_record WHERE user_id=:user AND study_day>=:since
            ORDER BY study_day
            """).param("user", user).param("since", today.minusDays(111)).query(CAMEL).list();
        long total = jdbc.sql("SELECT COALESCE(SUM(minutes),0) FROM user_study_record WHERE user_id=:user")
            .param("user", user).query(Long.class).single();
        var days = new HashSet<>(jdbc.sql("SELECT study_day FROM user_study_record WHERE user_id=:user")
            .param("user", user).query(LocalDate.class).list());
        LocalDate day = days.contains(today) ? today : today.minusDays(1);
        int streak = 0;
        while (days.contains(day)) {
            streak++;
            day = day.minusDays(1);
        }
        return Map.of("today", today, "activity", activity, "totalMinutes", total, "streak", streak);
    }

    List<Map<String, Object>> personal(long user, boolean notes) {
        String sql = notes
            ? " JOIN user_note personal ON personal.knowledge_id=k.id AND personal.user_id=:user"
            : " JOIN user_bookmark personal ON personal.knowledge_id=k.id AND personal.user_id=:user";
        String content = notes ? ", personal.markdown AS note" : "";
        return jdbc.sql("SELECT " + KNOWLEDGE_COLUMNS + content + KNOWLEDGE_JOIN + sql
            + " WHERE k.published ORDER BY k.title, k.id").param("user", user).query(CAMEL).list();
    }

    List<Map<String, Object>> projects(String roadmapId) {
        return jdbc.sql("""
            SELECT p.id, p.title, p.summary, p.difficulty FROM practice_project p JOIN roadmap r ON r.id=p.roadmap_id
            WHERE r.published AND r.id=:id ORDER BY p.position, p.id
            """).param("id", roadmapId).query(CAMEL).list();
    }

    Map<String, Object> project(String id) {
        return jdbc.sql("""
            SELECT p.id, p.title, p.summary, p.difficulty, p.markdown FROM practice_project p
            JOIN roadmap r ON r.id=p.roadmap_id WHERE r.published AND p.id=:id
            """).param("id", id).query(CAMEL).optional().orElseThrow(() -> missing("实战项目不存在"));
    }

    List<Map<String, Object>> questions(long user, boolean due) {
        return jdbc.sql("""
            SELECT q.id, q.title, q.category, q.difficulty, qrec.mastery, qrec.review_on FROM interview_question q
            LEFT JOIN user_question_record qrec ON qrec.question_id=q.id AND qrec.user_id=:user
            WHERE NOT :due OR qrec.review_on<=:today ORDER BY q.category, q.id
            """).param("user", user).param("due", due).param("today", LocalDate.now(clock)).query(CAMEL).list();
    }

    Map<String, Object> answer(String id) {
        return jdbc.sql("""
            SELECT q.answer, q.short_answer, ARRAY(SELECT k.id FROM question_knowledge link
                JOIN knowledge k ON k.id=link.knowledge_id WHERE link.question_id=q.id AND k.published
                ORDER BY k.id) AS knowledge_ids
            FROM interview_question q WHERE q.id=:id
            """).param("id", id).query(CAMEL).optional().orElseThrow(() -> missing("面试题不存在"));
    }
}
