package lab.openagent.config;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import lab.openagent.account.AccountController;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfiguration {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    @DependsOnDatabaseInitialization
    SecretKey jwtKey(JdbcClient jdbc) {
        byte[] secret = jdbc.sql("SELECT jwt_secret FROM app_installation WHERE id = 1").query(byte[].class).single();
        return new SecretKeySpec(secret, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey key) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("open-agent-lab"));
        return decoder;
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http
            .csrf(AbstractHttpConfigurer::disable)
            .addFilterBefore(new MutationHeaderFilter(), CsrfFilter.class)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(headers -> headers.frameOptions(frame -> frame.deny()))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/readiness", "/api/auth/status").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/setup", "/api/auth/login", "/api/auth/logout").permitAll()
                .requestMatchers("/api/admin/**", "/api/openapi", "/api/openapi/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth -> oauth
                .authenticationEntryPoint((req, res, ex) -> error(res, 401, "请先登录"))
                .bearerTokenResolver(SecurityConfiguration::sessionToken)
                .jwt(jwt -> jwt.jwtAuthenticationConverter(token -> new JwtAuthenticationToken(token,
                    List.of(new SimpleGrantedAuthority("ROLE_" + token.getClaimAsString("role")))))))
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((req, res, ex) -> error(res, 401, "请先登录"))
                .accessDeniedHandler((req, res, ex) -> error(res, 403, "当前账号没有操作权限")))
            .build();
    }

    private static String sessionToken(HttpServletRequest request) {
        if (request.getCookies() == null || request.getServletPath().equals("/api/auth/status")
            || request.getServletPath().equals("/api/auth/setup") || request.getServletPath().equals("/api/auth/login")
            || request.getServletPath().equals("/api/auth/logout") || request.getServletPath().startsWith("/actuator/health")) {
            return null;
        }
        return Arrays.stream(request.getCookies()).filter(cookie -> cookie.getName().equals(AccountController.COOKIE_NAME))
            .map(Cookie::getValue).findFirst().orElse(null);
    }

    private static void error(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }

    private static final class MutationHeaderFilter extends OncePerRequestFilter {
        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
            if (!List.of("GET", "HEAD", "OPTIONS").contains(request.getMethod())
                && !"open-agent-lab".equals(request.getHeader("X-OAL-Request"))) {
                error(response, 403, "请求缺少同源校验标记");
                return;
            }
            chain.doFilter(request, response);
        }
    }
}
