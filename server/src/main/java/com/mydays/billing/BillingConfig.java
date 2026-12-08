package com.mydays.billing;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({BillingProperties.class, PlayProperties.class})
class BillingConfig { }
