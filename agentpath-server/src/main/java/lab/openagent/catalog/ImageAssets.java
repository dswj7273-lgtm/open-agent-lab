package lab.openagent.catalog;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class ImageAssets {
    public static final int MAX_BYTES = 3 * 1024 * 1024;

    private ImageAssets() {}

    public static CatalogStore.Asset validated(String name, byte[] content) {
        if (name == null || !name.matches(CatalogData.ASSET) || content.length < 12 || content.length > MAX_BYTES) {
            throw invalid();
        }
        String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        boolean matches = switch (extension) {
            case "png" -> Arrays.equals(content, 0, 8, new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10}, 0, 8);
            case "jpg", "jpeg" -> content[0] == (byte) 255 && content[1] == (byte) 216 && content[2] == (byte) 255;
            case "gif" -> ascii(content, 0, "GIF87a") || ascii(content, 0, "GIF89a");
            case "webp" -> ascii(content, 0, "RIFF") && ascii(content, 8, "WEBP");
            default -> false;
        };
        if (!matches) {
            throw invalid();
        }
        return new CatalogStore.Asset(name, "image/" + (extension.equals("jpg") ? "jpeg" : extension), content);
    }

    private static boolean ascii(byte[] bytes, int start, String value) {
        byte[] signature = value.getBytes(StandardCharsets.US_ASCII);
        return Arrays.equals(bytes, start, start + signature.length, signature, 0, signature.length);
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "图片名称或格式不正确，支持 3 MB 以内的 PNG、JPEG、GIF、WebP");
    }
}
