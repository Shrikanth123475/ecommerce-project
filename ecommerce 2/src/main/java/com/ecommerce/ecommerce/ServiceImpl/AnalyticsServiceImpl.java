package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.AnalyticsDTO;
import com.ecommerce.ecommerce.DTO.AnalyticsDTO.*;
import com.ecommerce.ecommerce.Entity.Order;
import com.ecommerce.ecommerce.Entity.OrderItem;
import com.ecommerce.ecommerce.Entity.Product;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Admin analytics. Orders are read once and summed in memory, which is fine at this size;
 * for a large store this would move to GROUP BY queries or a reporting table.
 */
@Service
@RequiredArgsConstructor
public class AnalyticsServiceImpl {

    private static final int TOP_MERCHANTS = 5;
    private static final int MERCHANT_MONTHS = 6;
    private static final int MONTHS = 12;

    private final OrderRepository orderRepository;

    @Transactional(readOnly = true)
    public AnalyticsDTO build(int requestedDays) {
        int days = Math.max(7, Math.min(requestedDays, 365));
        LocalDate today = LocalDate.now();
        LocalDate from = today.minusDays(days - 1L);
        LocalDate prevFrom = from.minusDays(days);

        List<Order> all = orderRepository.findAll().stream().filter(o -> o.getOrderDate() != null).toList();
        List<Order> inRange = within(all, from, today);
        List<Order> inPrev = within(all, prevFrom, from.minusDays(1));

        // Daily series, every day present so the chart has no gaps.
        Map<LocalDate, List<Order>> byDay = inRange.stream().collect(Collectors.groupingBy(o -> o.getOrderDate().toLocalDate()));
        List<DayPoint> daily = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
            List<Order> os = byDay.getOrDefault(d, List.of());
            daily.add(new DayPoint(d.toString(), os.size(), revenueOf(os)));
        }

        // Last 12 months, oldest first.
        Map<YearMonth, List<Order>> byMonth = all.stream().collect(Collectors.groupingBy(o -> YearMonth.from(o.getOrderDate())));
        List<MonthPoint> monthly = new ArrayList<>();
        YearMonth thisMonth = YearMonth.from(today);
        for (int i = MONTHS - 1; i >= 0; i--) {
            YearMonth m = thisMonth.minusMonths(i);
            List<Order> os = byMonth.getOrDefault(m, List.of());
            monthly.add(new MonthPoint(m.toString(), os.size(), revenueOf(os)));
        }

        Map<String, Long> statusCounts = inRange.stream()
                .collect(Collectors.groupingBy(o -> o.getStatus() == null ? "UNKNOWN" : o.getStatus(), TreeMap::new, Collectors.counting()));
        List<StatusCount> statuses = statusCounts.entrySet().stream().map(e -> new StatusCount(e.getKey(), e.getValue())).toList();

        return new AnalyticsDTO(
                days, from.toString(), today.toString(),
                kpis(inRange), kpis(inPrev),
                daily, monthly, statuses,
                merchants(inRange),
                merchantMonthly(all, thisMonth),
                topProducts(inRange),
                categories(inRange));
    }

    // ---- headline numbers ----

    private Kpis kpis(List<Order> orders) {
        BigDecimal revenue = revenueOf(orders);
        long live = orders.stream().filter(o -> !cancelled(o)).count();
        BigDecimal aov = live == 0 ? BigDecimal.ZERO : revenue.divide(BigDecimal.valueOf(live), 2, RoundingMode.HALF_UP);
        long items = orders.stream().flatMap(o -> liveItems(o).stream()).mapToLong(i -> qty(i)).sum();
        long customers = orders.stream().map(o -> o.getUser() == null ? null : o.getUser().getId()).filter(Objects::nonNull).distinct().count();
        long cancelledOrders = orders.stream().filter(this::cancelled).count();
        long merchants = orders.stream().flatMap(o -> liveItems(o).stream()).map(this::seller).filter(Objects::nonNull)
                .map(User::getId).distinct().count();
        return new Kpis(revenue, orders.size(), aov, items, customers, cancelledOrders, merchants);
    }

    // ---- merchants ----

    private List<MerchantRow> merchants(List<Order> orders) {
        Map<Long, Acc> by = new LinkedHashMap<>();
        for (Order o : orders) {
            Set<Long> seenInOrder = new HashSet<>();
            for (OrderItem i : safe(o.getOrderItems())) {
                User s = seller(i);
                if (s == null) continue;
                Acc a = by.computeIfAbsent(s.getId(), k -> new Acc(s.getId(), label(s)));
                if (seenInOrder.add(s.getId())) a.orders++;
                if (itemCancelled(o, i)) {
                    a.cancelled++;
                } else {
                    a.items += qty(i);
                    a.revenue = a.revenue.add(lineTotal(i));
                }
            }
        }
        return by.values().stream()
                .sorted(Comparator.comparing((Acc a) -> a.revenue).reversed())
                .map(a -> new MerchantRow(a.id, a.name, a.orders, a.items, a.revenue, a.cancelled))
                .toList();
    }

    /** Orders per month for the biggest merchants over the last months; the rest are folded into "Other". */
    private MerchantMonthly merchantMonthly(List<Order> all, YearMonth thisMonth) {
        List<YearMonth> months = new ArrayList<>();
        for (int i = MERCHANT_MONTHS - 1; i >= 0; i--) months.add(thisMonth.minusMonths(i));
        // merchant id -> month index -> distinct order count
        Map<Long, long[]> counts = new LinkedHashMap<>();
        Map<Long, String> names = new HashMap<>();
        for (Order o : all) {
            int idx = months.indexOf(YearMonth.from(o.getOrderDate()));
            if (idx < 0) continue;
            Set<Long> seen = new HashSet<>();
            for (OrderItem i : safe(o.getOrderItems())) {
                User s = seller(i);
                if (s == null || !seen.add(s.getId())) continue;
                names.putIfAbsent(s.getId(), label(s));
                counts.computeIfAbsent(s.getId(), k -> new long[MERCHANT_MONTHS])[idx]++;
            }
        }
        List<Long> ranked = counts.entrySet().stream()
                .sorted((a, b) -> Long.compare(Arrays.stream(b.getValue()).sum(), Arrays.stream(a.getValue()).sum()))
                .map(Map.Entry::getKey).toList();
        List<Series> series = new ArrayList<>();
        long[] other = new long[MERCHANT_MONTHS];
        for (int r = 0; r < ranked.size(); r++) {
            long[] v = counts.get(ranked.get(r));
            if (r < TOP_MERCHANTS) {
                series.add(new Series(names.get(ranked.get(r)), Arrays.stream(v).boxed().toList()));
            } else {
                for (int k = 0; k < MERCHANT_MONTHS; k++) other[k] += v[k];
            }
        }
        if (ranked.size() > TOP_MERCHANTS) series.add(new Series("Other", Arrays.stream(other).boxed().toList()));
        return new MerchantMonthly(months.stream().map(YearMonth::toString).toList(), series);
    }

    // ---- products ----

    private List<ProductRow> topProducts(List<Order> orders) {
        Map<Long, Object[]> by = new LinkedHashMap<>();   // id -> {name, units, revenue}
        for (Order o : orders) {
            for (OrderItem i : liveItems(o)) {
                Product p = i.getProduct();
                if (p == null) continue;
                Object[] a = by.computeIfAbsent(p.getId(), k -> new Object[]{p.getName(), 0L, BigDecimal.ZERO});
                a[1] = (Long) a[1] + qty(i);
                a[2] = ((BigDecimal) a[2]).add(lineTotal(i));
            }
        }
        return by.entrySet().stream()
                .map(e -> new ProductRow(e.getKey(), (String) e.getValue()[0], (Long) e.getValue()[1], (BigDecimal) e.getValue()[2]))
                .sorted(Comparator.comparing(ProductRow::revenue).reversed())
                .limit(5).toList();
    }

    private List<CategoryRow> categories(List<Order> orders) {
        Map<String, Object[]> by = new LinkedHashMap<>();
        for (Order o : orders) {
            for (OrderItem i : liveItems(o)) {
                Product p = i.getProduct();
                String c = p == null || p.getCategory() == null || p.getCategory().isBlank() ? "Other" : p.getCategory();
                Object[] a = by.computeIfAbsent(c, k -> new Object[]{0L, BigDecimal.ZERO});
                a[0] = (Long) a[0] + qty(i);
                a[1] = ((BigDecimal) a[1]).add(lineTotal(i));
            }
        }
        return by.entrySet().stream()
                .map(e -> new CategoryRow(e.getKey(), (Long) e.getValue()[0], (BigDecimal) e.getValue()[1]))
                .sorted(Comparator.comparing(CategoryRow::revenue).reversed())
                .limit(6).toList();
    }

    // ---- helpers ----

    private static List<Order> within(List<Order> all, LocalDate from, LocalDate to) {
        return all.stream().filter(o -> {
            LocalDate d = o.getOrderDate().toLocalDate();
            return !d.isBefore(from) && !d.isAfter(to);
        }).toList();
    }

    private static <T> List<T> safe(List<T> l) { return l == null ? List.of() : l; }

    private boolean cancelled(Order o) { return "CANCELLED".equals(o.getStatus()); }

    private boolean itemCancelled(Order o, OrderItem i) {
        return cancelled(o) || (i.getShipment() != null && "CANCELLED".equals(i.getShipment().getStatus()));
    }

    private List<OrderItem> liveItems(Order o) {
        return safe(o.getOrderItems()).stream().filter(i -> !itemCancelled(o, i)).toList();
    }

    private BigDecimal revenueOf(List<Order> orders) {
        return orders.stream().flatMap(o -> liveItems(o).stream()).map(this::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private long qty(OrderItem i) { return i.getQuantity() == null ? 0 : i.getQuantity(); }

    private BigDecimal lineTotal(OrderItem i) {
        return i.getPrice() == null ? BigDecimal.ZERO : i.getPrice().multiply(BigDecimal.valueOf(qty(i)));
    }

    private User seller(OrderItem i) {
        if (i.getShipment() != null && i.getShipment().getSeller() != null) return i.getShipment().getSeller();
        return i.getProduct() == null ? null : i.getProduct().getOwner();
    }

    private String label(User s) {
        return s.getStoreName() != null && !s.getStoreName().isBlank() ? s.getStoreName() : s.getName();
    }

    private static class Acc {
        final Long id; final String name;
        long orders, items, cancelled; BigDecimal revenue = BigDecimal.ZERO;
        Acc(Long id, String name) { this.id = id; this.name = name; }
    }
}
