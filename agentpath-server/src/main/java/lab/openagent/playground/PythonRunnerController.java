package lab.openagent.playground;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/playground/python")
class PythonRunnerController {
    private static final int TIMEOUT_SECONDS = 5;
    private static final int MAX_STREAM_BYTES = 65_536;
    private static final int MAX_CODE_CHARS = 32_000;
    private static final Pattern SAFE_FILENAME = Pattern.compile("^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,63}$");

    private final Semaphore permits = new Semaphore(4);
    private volatile String cachedVersion;

    record RunRequest(
        @NotBlank @Size(max = MAX_CODE_CHARS) String code,
        @Size(max = 8) Map<String, String> files
    ) {}

    record RunResult(
        int exitCode,
        String stdout,
        String stderr,
        long durationMs,
        boolean timedOut,
        boolean truncated,
        String pythonVersion
    ) {}

    record Status(boolean available, String version, int timeoutSeconds) {}

    @GetMapping("/status")
    Status status() {
        String version = pythonVersion();
        return new Status(version != null, version == null ? "" : version, TIMEOUT_SECONDS);
    }

    @PostMapping
    RunResult run(@Valid @RequestBody RunRequest request) {
        Map<String, String> helpers = request.files() == null ? Map.of() : request.files();
        for (var entry : helpers.entrySet()) {
            String name = entry.getKey();
            String content = entry.getValue();
            if (name == null || "main.py".equals(name) || !SAFE_FILENAME.matcher(name).matches()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "辅助文件名不合法：" + name);
            }
            if (content == null || content.length() > MAX_CODE_CHARS) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "辅助文件内容过长或为空：" + name);
            }
        }
        if (!permits.tryAcquire()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "当前运行任务较多，请稍后再试");
        }
        Path tempDir = null;
        try {
            tempDir = Files.createTempDirectory("oal-py-");
            Files.writeString(tempDir.resolve("main.py"), request.code(), StandardCharsets.UTF_8);
            for (var entry : helpers.entrySet()) {
                Path target = tempDir.resolve(entry.getKey()).normalize();
                if (!target.startsWith(tempDir)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "辅助文件路径无效");
                }
                Files.writeString(target, entry.getValue(), StandardCharsets.UTF_8);
            }

            ProcessBuilder builder = new ProcessBuilder("python3", "-E", "-s", "-B", "main.py");
            builder.directory(tempDir.toFile());
            var env = builder.environment();
            env.clear();
            env.put("PATH", "/usr/local/bin:/usr/bin:/bin");
            env.put("LANG", "C.UTF-8");
            env.put("LC_ALL", "C.UTF-8");
            env.put("PYTHONIOENCODING", "utf-8");
            env.put("PYTHONDONTWRITEBYTECODE", "1");
            env.put("HOME", tempDir.toString());
            env.put("TMPDIR", tempDir.toString());

            long started = System.nanoTime();
            Process process;
            try {
                process = builder.start();
            } catch (IOException ex) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "服务端未安装 Python 3 运行环境");
            }

            var truncated = new AtomicBoolean(false);
            var stdoutBuf = new ByteArrayOutputStream();
            var stderrBuf = new ByteArrayOutputStream();
            Thread outReader = Thread.startVirtualThread(() -> drain(process.getInputStream(), stdoutBuf, truncated));
            Thread errReader = Thread.startVirtualThread(() -> drain(process.getErrorStream(), stderrBuf, truncated));

            boolean finished = process.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            boolean timedOut = !finished;
            if (timedOut) {
                process.destroyForcibly();
                process.waitFor(1, TimeUnit.SECONDS);
            }
            outReader.join(1000);
            errReader.join(1000);

            long durationMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
            int exitCode = timedOut ? 124 : process.exitValue();
            return new RunResult(
                exitCode,
                stdoutBuf.toString(StandardCharsets.UTF_8),
                stderrBuf.toString(StandardCharsets.UTF_8),
                durationMs,
                timedOut,
                truncated.get(),
                pythonVersion()
            );
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "执行被中断");
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "准备临时运行目录失败");
        } finally {
            permits.release();
            deleteQuietly(tempDir);
        }
    }

    private String pythonVersion() {
        String version = cachedVersion;
        if (version != null) {
            return version;
        }
        try {
            Process p = new ProcessBuilder("python3", "--version").redirectErrorStream(true).start();
            byte[] out = p.getInputStream().readNBytes(128);
            if (p.waitFor(2, TimeUnit.SECONDS) && p.exitValue() == 0) {
                version = new String(out, StandardCharsets.UTF_8).trim();
                cachedVersion = version;
                return version;
            }
        } catch (Exception ignored) {
            // Unavailable runtime is reported cleanly via /status and 503 on run.
        }
        return null;
    }

    private static void drain(InputStream input, ByteArrayOutputStream buffer, AtomicBoolean truncated) {
        byte[] chunk = new byte[4096];
        try {
            int read;
            while ((read = input.read(chunk)) != -1) {
                int remaining = MAX_STREAM_BYTES - buffer.size();
                if (remaining > 0) {
                    buffer.write(chunk, 0, Math.min(read, remaining));
                }
                if (read > remaining) {
                    truncated.set(true);
                }
            }
        } catch (IOException ignored) {
            // Stream closed on process termination.
        }
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null || !Files.exists(dir)) {
            return;
        }
        try (var stream = Files.walk(dir)) {
            stream.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException ignored) {
                    // Best-effort cleanup of temp dir.
                }
            });
        } catch (IOException ignored) {
            // Best-effort cleanup of temp dir.
        }
    }
}
