package com.mydays.account;

import com.mydays.device.CurrentDevice;
import com.mydays.device.Device;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/devices")
public class AccountController {
    private final AccountService service;

    public AccountController(AccountService service) {
        this.service = service;
    }

    /** DELETE /api/devices/me → 204. Después de esto el token deja de servir. */
    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEverything(@CurrentDevice Device device) {
        service.deleteEverything(device.getId());
    }
}
