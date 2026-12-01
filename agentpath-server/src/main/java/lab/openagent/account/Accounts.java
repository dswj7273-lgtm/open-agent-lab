package lab.openagent.account;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class Accounts {
    private final AccountMapper mapper;
    private final JdbcClient jdbc;
    private final PasswordEncoder passwords;
    private final Clock clock;
    private final String setupToken;
    private final String dummyHash;

    Accounts(AccountMapper mapper, JdbcClient jdbc, PasswordEncoder passwords, Clock clock,
             @Value("${app.setup-token}") String setupToken) {
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.clock = clock;
        this.setupToken = setupToken;
        this.dummyHash = passwords.encode(java.util.UUID.randomUUID().toString());
    }

    boolean initialized() {
        return mapper.initialized();
    }

    boolean tokenRequired() {
        return !setupToken.isEmpty();
    }

    @Transactional
    public AccountMapper.Account setup(AccountController.Setup input) {
        if (tokenRequired() && !MessageDigest.isEqual(setupToken.getBytes(StandardCharsets.UTF_8),
            input.setupToken() == null ? new byte[0] : input.setupToken().getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "初始化令牌不正确");
        }
        jdbc.sql("SELECT id FROM app_installation WHERE id = 1 FOR UPDATE").query(Integer.class).single();
        if (initialized()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "平台已完成初始化");
        }
        if (input.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "密码的 UTF-8 编码不能超过 72 字节");
        }
        mapper.insert(input.username(), input.displayName().strip(), passwords.encode(input.password()), LocalDate.now(clock));
        return mapper.findByUsername(input.username());
    }

    AccountMapper.Account login(AccountController.Login input) {
        var user = mapper.findByUsername(input.username());
        boolean matches = input.password().getBytes(StandardCharsets.UTF_8).length <= 72
            && passwords.matches(input.password(), user == null ? dummyHash : user.credentialHash());
        if (user == null || !matches) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "用户名或密码不正确");
        }
        return user;
    }
}
