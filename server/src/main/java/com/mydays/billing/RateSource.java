package com.mydays.billing;

import java.math.BigDecimal;
import java.util.Optional;

/** De dónde sale la cotización del dólar. Es una interfaz para poder usar una falsa en los tests. */
public interface RateSource {
    /** Pesos por dólar (venta), o vacío si no está configurada. */
    Optional<BigDecimal> fetch();
}
