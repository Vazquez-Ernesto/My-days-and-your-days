package com.mydays.usage;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Pública y sin token: POST /api/usage { "event": "active", "channel": "web" } → 204. Nunca dice si contó o no. */
@RestController
@RequestMapping("/api/usage")
public class UsageController {
    private final UsageService usage;

    public UsageController(UsageService usage) {
        this.usage = usage;
    }

    public record UsageEvent(@NotBlank @Size(max = 32) String event, @NotBlank @Size(max = 8) String channel) { }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void count(@Valid @RequestBody UsageEvent body, HttpServletRequest request) {
        usage.count(body.event(), body.channel(), clientIp(request));
    }

    /** En Render la app llega a través de un proxy: la IP real es la primera de X-Forwarded-For. */
    static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) return forwarded.split(",")[0].trim();
        return request.getRemoteAddr();
    }
}
