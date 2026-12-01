package lab.openagent.pack;

import static lab.openagent.config.Rows.CAMEL;
import static lab.openagent.pack.PackageFormat.*;

import java.util.List;
import java.util.Map;
import lab.openagent.catalog.CatalogStore;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class PackageTransactions {
    record Result(String packageId, String version, String status, String message) {}

    private final CatalogStore catalog;
    private final JdbcClient jdbc;

    PackageTransactions(CatalogStore catalog, JdbcClient jdbc) {
        this.catalog = catalog;
        this.jdbc = jdbc;
    }

    @Transactional
    public Result install(Payload payload, String digest, boolean bootstrap) {
        Manifest manifest = payload.manifest();
        catalog.lock();
        var existing = jdbc.sql("SELECT version, digest FROM resource_package WHERE id = :id")
            .param("id", manifest.packageId()).query(CAMEL).optional();
        if (existing.isPresent()) {
            var current = existing.get();
            int order = compareVersions(manifest.version(), (String) current.get("version"));
            if ((bootstrap && order <= 0) || (order == 0 && digest.equals(current.get("digest")))) {
                return log(manifest, "SKIPPED", "该版本已安装");
            }
            if (order <= 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    order == 0 ? "同一版本的内容不同，请提升版本号" : "已安装更新的版本");
            }
        }

        payload.roadmaps().forEach(catalog::save);
        payload.stages().forEach(catalog::save);
        payload.chapters().forEach(catalog::save);
        payload.articles().forEach(catalog::saveArticle);
        payload.articles().forEach(article -> catalog.saveArticleLinks(article.metadata()));
        if (!payload.articles().isEmpty()) {
            catalog.checkPrerequisites();
        }
        payload.plans().forEach(catalog::save);
        payload.tasks().forEach(catalog::save);
        payload.projects().forEach(catalog::save);
        payload.questions().forEach(catalog::save);
        payload.assets().forEach(catalog::save);
        jdbc.sql("""
            INSERT INTO resource_package (id, name, version, edition, description, digest)
            VALUES (:id, :name, :version, :edition, :description, :digest)
            ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, version=EXCLUDED.version,
                edition=EXCLUDED.edition, description=EXCLUDED.description, digest=EXCLUDED.digest, installed_at=now()
            """).param("id", manifest.packageId()).param("name", manifest.name()).param("version", manifest.version())
            .param("edition", manifest.edition()).param("description", manifest.description()).param("digest", digest).update();
        return log(manifest, "IMPORTED", "资源包已安装");
    }

    void failed(Manifest manifest, String message) {
        log(manifest, "FAILED", message);
    }

    boolean needsBootstrap(String packageId, String version) {
        return jdbc.sql("SELECT version FROM resource_package WHERE id = :id")
            .param("id", packageId).query(String.class).optional()
            .map(installed -> compareVersions(version, installed) > 0)
            .orElse(true);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Payload snapshot(Manifest manifest) {
        return new Payload(manifest, catalog.roadmaps(true), catalog.stages(), catalog.chapters(), catalog.articles(),
            catalog.plans(), catalog.tasks(), catalog.projects(), catalog.questions(), catalog.assets());
    }

    List<Map<String, Object>> installed() {
        return jdbc.sql("SELECT id, name, version, edition, description, installed_at FROM resource_package ORDER BY id")
            .query(CAMEL).list();
    }

    List<Map<String, Object>> history() {
        return jdbc.sql("""
            SELECT id, package_id, version, status, message, created_at FROM resource_import_log ORDER BY id DESC LIMIT 50
            """).query(CAMEL).list();
    }

    private Result log(Manifest manifest, String status, String message) {
        String id = manifest == null ? null : manifest.packageId();
        String version = manifest == null ? null : manifest.version();
        jdbc.sql("INSERT INTO resource_import_log (package_id, version, status, message) VALUES (:id, :version, :status, :message)")
            .param("id", id).param("version", version).param("status", status).param("message", message).update();
        return new Result(id, version, status, message);
    }
}
