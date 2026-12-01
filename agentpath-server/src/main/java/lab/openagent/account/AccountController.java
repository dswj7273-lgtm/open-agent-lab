package lab.openagent.account;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AccountController {
    private static final Duration SESSION_LENGTH = Duration.ofHours(12);
    public static final String COOKIE_NAME = "oal_session";

    public record Setup(
        @NotBlank @Pattern(regexp = "[a-z0-9][a-z0-9_-]{2,39}") String username,
        @NotBlank @Size(max = 60) String displayName,
        @NotBlank @Size(min = 10, max = 72) String password,
        @Size(max = 256) String setupToken
    ) {}
    public record Login(@NotBlank @Size(max = 40) String username, @NotBlank @Size(max = 72) String password) {}
    public record Profile(long id, String username, String displayName, String role, LocalDate createdOn) {}

    private final Accounts accounts;
    private final JwtEncoder encoder;
    private final Clock clock;
    private final boolean secureCookie;

    AccountController(Accounts accounts, JwtEncoder encoder, Clock clock,
                      @Value("${app.secure-cookie}") boolean secureCookie) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.clock = clock;
        this.secureCookie = secureCookie;
    }

    @GetMapping("/status")
    Map<String, Boolean> status() {
        return Map.of("initialized", accounts.initialized(), "setupTokenRequired", accounts.tokenRequired());
    }

    @PostMapping("/setup")
    ResponseEntity<Profile> setup(@Valid @RequestBody Setup input) {
        return session(accounts.setup(input));
    }

    @PostMapping("/login")
    ResponseEntity<Profile> login(@Valid @RequestBody Login input) {
        return session(accounts.login(input));
    }

    @GetMapping("/me")
    Profile me(@AuthenticationPrincipal Jwt jwt) {
        return new Profile(userId(jwt), jwt.getClaimAsString("username"), jwt.getClaimAsString("displayName"),
            jwt.getClaimAsString("role"), LocalDate.parse(jwt.getClaimAsString("createdOn")));
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout() {
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
    }

    public static long userId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }

    private ResponseEntity<Profile> session(AccountMapper.Account user) {
        var now = clock.instant();
        var claims = JwtClaimsSet.builder().issuer("open-agent-lab").subject(Long.toString(user.id()))
            .issuedAt(now).expiresAt(now.plus(SESSION_LENGTH))
            .claim("username", user.username()).claim("displayName", user.displayName())
            .claim("role", user.role()).claim("createdOn", user.createdOn().toString()).build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
            .getTokenValue();
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(token, SESSION_LENGTH).toString())
            .body(new Profile(user.id(), user.username(), user.displayName(), user.role(), user.createdOn()));
    }

    private ResponseCookie cookie(String value, Duration age) {
        return ResponseCookie.from(COOKIE_NAME, value).httpOnly(true).secure(secureCookie).sameSite("Strict")
            .path("/api").maxAge(age).build();
    }
}
