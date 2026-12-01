package lab.openagent.learning;

import static lab.openagent.catalog.CatalogStore.missing;

import java.time.Clock;
import java.time.LocalDate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class LearningProgress {
    enum Status { NEW, IN_PROGRESS, COMPLETED }
    enum Mastery { WRONG, FUZZY, LEARNED, FLUENT }

    private final JdbcClient jdbc;
    private final Clock clock;

    LearningProgress(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional
    public void lesson(long user, String id, Status status) {
        requireLesson(id);
        int changed = status == Status.NEW
            ? jdbc.sql("DELETE FROM user_progress WHERE user_id=:user AND knowledge_id=:id").param("user", user).param("id", id).update()
            : jdbc.sql("""
                INSERT INTO user_progress (user_id, knowledge_id, status) VALUES (:user, :id, :status)
                ON CONFLICT (user_id, knowledge_id) DO UPDATE SET status=EXCLUDED.status, updated_at=now()
                WHERE user_progress.status<>EXCLUDED.status
                """).param("user", user).param("id", id).param("status", status.name()).update();
        if (changed > 0 && status != Status.NEW) {
            record(user, 0);
        }
    }

    @Transactional
    public void task(long user, String id, boolean completed) {
        if (!jdbc.sql("""
            SELECT EXISTS (SELECT 1 FROM study_task t JOIN study_plan p ON p.id=t.plan_id
                JOIN roadmap r ON r.id=p.roadmap_id WHERE t.id=:id AND p.published AND r.published)
            """).param("id", id).query(Boolean.class).single()) {
            throw missing("学习任务不存在");
        }
        if (!completed) {
            jdbc.sql("DELETE FROM user_task_progress WHERE user_id=:user AND task_id=:id").param("user", user).param("id", id).update();
            return;
        }
        if (jdbc.sql("""
            INSERT INTO user_task_progress (user_id, task_id) VALUES (:user, :id) ON CONFLICT DO NOTHING
            """).param("user", user).param("id", id).update() > 0) {
            record(user, 0);
        }
    }

    void note(long user, String id, String markdown) {
        requireLesson(id);
        if (markdown.isBlank()) {
            jdbc.sql("DELETE FROM user_note WHERE user_id=:user AND knowledge_id=:id").param("user", user).param("id", id).update();
            return;
        }
        jdbc.sql("""
            INSERT INTO user_note (user_id, knowledge_id, markdown) VALUES (:user, :id, :markdown)
            ON CONFLICT (user_id, knowledge_id) DO UPDATE SET markdown=EXCLUDED.markdown, updated_at=now()
            """).param("user", user).param("id", id).param("markdown", markdown).update();
    }

    void bookmark(long user, String id, boolean bookmarked) {
        requireLesson(id);
        if (bookmarked) {
            jdbc.sql("INSERT INTO user_bookmark (user_id, knowledge_id) VALUES (:user, :id) ON CONFLICT DO NOTHING")
                .param("user", user).param("id", id).update();
        } else {
            jdbc.sql("DELETE FROM user_bookmark WHERE user_id=:user AND knowledge_id=:id").param("user", user).param("id", id).update();
        }
    }

    @Transactional
    public void mastery(long user, String id, Mastery mastery) {
        if (!jdbc.sql("SELECT EXISTS (SELECT 1 FROM interview_question WHERE id=:id)").param("id", id).query(Boolean.class).single()) {
            throw missing("面试题不存在");
        }
        int interval = switch (mastery) {
            case WRONG -> 0;
            case FUZZY -> 1;
            case LEARNED -> 3;
            case FLUENT -> 7;
        };
        jdbc.sql("""
            INSERT INTO user_question_record (user_id, question_id, mastery, review_on) VALUES (:user, :id, :mastery, :review)
            ON CONFLICT (user_id, question_id) DO UPDATE SET mastery=EXCLUDED.mastery, review_on=EXCLUDED.review_on
            """).param("user", user).param("id", id).param("mastery", mastery.name())
            .param("review", LocalDate.now(clock).plusDays(interval)).update();
        record(user, 0);
    }

    void record(long user, int minutes) {
        int changed = jdbc.sql("""
            INSERT INTO user_study_record (user_id, study_day, minutes) VALUES (:user, :day, :minutes)
            ON CONFLICT (user_id, study_day) DO UPDATE SET minutes=user_study_record.minutes + EXCLUDED.minutes
            WHERE user_study_record.minutes + EXCLUDED.minutes <= 1440
            """).param("user", user).param("day", LocalDate.now(clock)).param("minutes", minutes).update();
        if (changed == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "当天累计学习时长不能超过 24 小时");
        }
    }

    private void requireLesson(String id) {
        if (!jdbc.sql("SELECT EXISTS (SELECT 1 FROM knowledge WHERE id=:id AND published)")
            .param("id", id).query(Boolean.class).single()) {
            throw missing("知识点不存在或尚未发布");
        }
    }
}
