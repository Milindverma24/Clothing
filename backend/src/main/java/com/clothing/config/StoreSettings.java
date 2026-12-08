package com.clothing.config;

import com.clothing.service.OrderStatusPolicy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Store settings that the knowledge base documents refer to with placeholders such as
 * [FREE_SHIPPING_THRESHOLD]. The documents say these values are "governed by active store
 * settings", so they are filled in here from the rules the backend actually enforces.
 *
 * <p>Values the backend does not define (support contact details, cash on delivery,
 * international shipping) come only from configuration. While they are blank, any sentence that
 * needs them is never shown to customers.
 */
@Component
public class StoreSettings {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\[([A-Z][A-Z0-9_]{2,})\\]");

    /** Same values CustomerOrderService and CartService charge with. */
    public static final int FREE_SHIPPING_THRESHOLD = 1499;
    public static final int SHIPPING_CHARGE = 99;

    @Value("${store.name:Nova}")
    private String storeName;

    @Value("${store.support-email:}")
    private String supportEmail;

    @Value("${store.support-phone:}")
    private String supportPhone;

    @Value("${store.support-hours:}")
    private String supportHours;

    @Value("${store.email-response-hours:}")
    private String emailResponseHours;

    @Value("${store.cod-available:}")
    private String codAvailable;

    public Map<String, String> values() {
        Map<String, String> v = new LinkedHashMap<>();
        v.put("STORE_NAME", storeName);
        v.put("FREE_SHIPPING_THRESHOLD", "₹" + String.format("%,d", FREE_SHIPPING_THRESHOLD));
        v.put("SHIPPING_CHARGE", "₹" + SHIPPING_CHARGE);
        v.put("STORE_RETURN_WINDOW_DAYS", String.valueOf(OrderStatusPolicy.RETURN_WINDOW_DAYS));
        v.put("SUPPORT_EMAIL", supportEmail);
        v.put("SUPPORT_PHONE", supportPhone);
        v.put("SUPPORT_HOURS", supportHours);
        v.put("EMAIL_RESPONSE_HOURS", emailResponseHours);
        v.put("COD_AVAILABLE", codAvailable);
        return v;
    }

    /** Replaces known placeholders; unknown or unset ones are left as they are. */
    public String resolve(String text) {
        if (text == null || text.indexOf('[') < 0) return text;
        Map<String, String> values = values();
        Matcher m = PLACEHOLDER.matcher(text);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String value = values.get(m.group(1));
            m.appendReplacement(out, Matcher.quoteReplacement(
                    value != null && !value.isBlank() ? value : m.group(0)));
        }
        m.appendTail(out);
        return out.toString();
    }
}
