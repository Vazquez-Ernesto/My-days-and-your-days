package com.mydays.billing;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Optional;

/**
 * Códigos para recuperar Premium en otro teléfono: 20 caracteres al azar (~98 bits), en grupos de 4
 * para que se puedan copiar a mano. Sin 0/O, 1/I/L ni U, que se confunden al leerlos.
 */
final class RecoveryCodes {
    static final String ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
    static final int LENGTH = 20;
    private static final SecureRandom RANDOM = new SecureRandom();

    private RecoveryCodes() { }

    /** Un código nuevo, por ejemplo "K7QM-2XWD-PH4T-9RNC-B6YE". */
    static String generate() {
        return groups(LENGTH);
    }

    /** {@code length} caracteres al azar del alfabeto, en grupos de 4 separados por guiones. */
    static String groups(int length) {
        StringBuilder sb = new StringBuilder(length + length / 4);
        for (int i = 0; i < length; i++) {
            if (i > 0 && i % 4 == 0) sb.append('-');
            sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    /** Lo que escribió la persona, sin guiones ni espacios y en mayúsculas; vacío si no puede ser un código. */
    static Optional<String> normalize(String input) {
        if (input == null) return Optional.empty();
        String s = input.toUpperCase(Locale.ROOT).replaceAll("[\\s-]", "");
        if (s.length() != LENGTH) return Optional.empty();
        for (char c : s.toCharArray()) if (ALPHABET.indexOf(c) < 0) return Optional.empty();
        return Optional.of(s);
    }
}
