package com.ecommerce.ecommerce.DTO;

import java.math.BigDecimal;
import java.util.List;

/** Everything the admin analytics dashboard shows, in one response. */
public record AnalyticsDTO(
        int days,
        String from,
        String to,
        Kpis kpis,
        Kpis previous,
        List<DayPoint> daily,
        List<MonthPoint> monthly,
        List<StatusCount> statuses,
        List<MerchantRow> merchants,
        MerchantMonthly merchantMonthly,
        List<ProductRow> topProducts,
        List<CategoryRow> categories) {

    /** Headline numbers. Revenue leaves out cancelled orders and cancelled seller parts. */
    public record Kpis(
            BigDecimal revenue,
            long orders,
            BigDecimal avgOrderValue,
            long itemsSold,
            long customers,
            long cancelledOrders,
            long activeMerchants) {}

    public record DayPoint(String date, long orders, BigDecimal revenue) {}

    public record MonthPoint(String month, long orders, BigDecimal revenue) {}

    public record StatusCount(String status, long count) {}

    public record MerchantRow(Long id, String name, long orders, long items, BigDecimal revenue, long cancelled) {}

    /** One line per top merchant (plus "Other"): orders in each of the listed months. */
    public record MerchantMonthly(List<String> months, List<Series> series) {}

    public record Series(String name, List<Long> values) {}

    public record ProductRow(Long id, String name, long units, BigDecimal revenue) {}

    public record CategoryRow(String category, long units, BigDecimal revenue) {}
}
