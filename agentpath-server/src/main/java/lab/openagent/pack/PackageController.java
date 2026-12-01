package lab.openagent.pack;

import static lab.openagent.pack.PackageFormat.*;

import jakarta.validation.Valid;
import java.io.IOException;
import java.util.Map;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/packages")
class PackageController implements ApplicationRunner {
    private final PackageFormat format;
    private final PackageTransactions transactions;

    PackageController(PackageFormat format, PackageTransactions transactions) {
        this.format = format;
        this.transactions = transactions;
    }

    @Override
    public void run(ApplicationArguments arguments) throws IOException {
        installBundled("starter");
        installBundled("starter-python");
    }

    private void installBundled(String directory) throws IOException {
        var files = format.bundledFiles(directory);
        var manifest = format.manifest(files);
        if (!transactions.isInstalled(manifest.packageId())) {
            transactions.install(format.decode(files, manifest), digest(files), true);
        }
    }

    @GetMapping
    Map<String, ?> index() {
        return Map.of("installed", transactions.installed(), "history", transactions.history());
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    PackageTransactions.Result upload(@RequestParam MultipartFile file) {
        Manifest manifest = null;
        try (var input = file.getInputStream()) {
            if (file.isEmpty() || file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(java.util.Locale.ROOT).endsWith(".zip")) {
                throw invalid("请选择 ZIP 学习资源包");
            }
            var files = format.readZip(input);
            manifest = format.manifest(files);
            return transactions.install(format.decode(files, manifest), digest(files), false);
        } catch (ResponseStatusException ex) {
            transactions.failed(manifest, ex.getReason());
            throw ex;
        } catch (DataIntegrityViolationException ex) {
            transactions.failed(manifest, "资源引用不存在或与现有内容冲突，导入已回滚");
            throw invalid("资源引用不存在或与现有内容冲突，导入已回滚");
        } catch (IOException | IllegalArgumentException ex) {
            transactions.failed(manifest, "ZIP、JSON 或 Markdown 格式无效，导入已回滚");
            throw invalid("ZIP、JSON 或 Markdown 格式无效");
        }
    }

    @PostMapping(value = "/export", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<byte[]> download(@Valid @RequestBody Manifest manifest) throws IOException {
        byte[] bytes = format.encode(transactions.snapshot(manifest));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip"))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(manifest.packageId() + "-" + manifest.version() + ".zip").build().toString())
            .body(bytes);
    }
}
