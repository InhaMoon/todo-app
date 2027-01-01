package com.inhamoon.todomino;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** 웹의 날짜·출석·정렬 규칙(dates.ts, column.ts)과 같은 결과를 낸다 */
final class Today {
    static final class Task {
        String id, title, parent, after, created;
        boolean done;
        /** Top 3로 고름 */
        boolean star;
        double sort;
    }

    static final class Row {
        final Task task;
        final int depth;

        /** task 가 없으면 고른 3개와 나머지를 나누는 줄 */
        Row(Task task, int depth) {
            this.task = task;
            this.depth = depth;
        }
    }

    private Today() {}

    /** 하루 시작 시각 기준의 오늘 */
    static LocalDate date(long now, int startHour, ZoneId zone) {
        return Instant.ofEpochMilli(now - startHour * 3600_000L).atZone(zone).toLocalDate();
    }

    /** 다음 날로 넘어가는 시각 */
    static long nextDay(long now, int startHour, ZoneId zone) {
        return date(now, startHour, zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli() + startHour * 3600_000L;
    }

    /** 연속 일수. 오늘 미출석이면 어제까지의 값. 빠진 날은 보호권(처음에 2개, 7일마다 1개, 최대 2개)이 있으면 하나를 써서 넘긴다 */
    static int streak(Set<String> dates, LocalDate today) {
        int streak = 0;
        int shields = 2;
        String first = dates.stream().min(Comparator.naturalOrder()).orElse(today.toString());
        for (LocalDate d = LocalDate.parse(first); !d.isAfter(today); d = d.plusDays(1)) {
            if (dates.contains(d.toString())) {
                if (++streak % 7 == 0) shields = Math.min(2, shields + 1);
            } else if (d.equals(today)) break;
            else if (shields > 0) shields--;
            else streak = 0;
        }
        return streak;
    }

    /** 고른 할 일. 별이 붙은 것은 상위든 하위든 하나씩 센다 (웹의 star.ts, db/012 와 같은 기준) */
    static final class Picks {
        /** 별이 붙은 할 일의 수. 상위에 붙인 별이 하위까지 내려가면 3개를 넘을 수 있다 */
        final int count;
        /** 그중 끝낸 수. 3개면 다 한 것이다 */
        final int done;
        /** 별이 붙은 상위가 없는 것. 크게 보여 준다 */
        final Set<String> heads = new HashSet<>();
        /** 고른 할 일과 그 하위 전부 */
        final Set<String> family = new HashSet<>();
        /** 3개를 골랐거나, 할 일이 그보다 적어 전부 골랐는지. 출석 조건이다 */
        final boolean decided;

        Picks(List<Task> tasks) {
            for (Task t : tasks) if (t.star) family.add(t.id);
            Set<String> under = new HashSet<>();
            for (boolean more = true; more; ) {
                more = false;
                for (Task t : tasks) {
                    if (!family.contains(t.parent)) continue;
                    more |= under.add(t.id);
                    more |= family.add(t.id);
                }
            }
            for (Task t : tasks) if (t.star && !under.contains(t.id)) heads.add(t.id);
            count = (int) tasks.stream().filter(t -> t.star).count();
            done = (int) Math.min(3, tasks.stream().filter(t -> t.star && t.done).count());
            decided = !tasks.isEmpty() && (count >= 3 || tasks.stream().allMatch(t -> family.contains(t.id)));
        }
    }

    /** 고른 할 일과 그 하위를 맨 위에, 나머지는 나누는 줄 아래에 */
    static List<Row> sections(List<Task> tasks) {
        Set<String> lifted = new Picks(tasks).family;
        if (lifted.isEmpty()) return rows(tasks);
        List<Task> top = new ArrayList<>();
        List<Task> rest = new ArrayList<>();
        for (Task t : tasks) (lifted.contains(t.id) ? top : rest).add(t);
        List<Row> out = rows(top);
        if (!rest.isEmpty()) {
            out.add(new Row(null, 0));
            out.addAll(rows(rest));
        }
        return out;
    }

    /** 전부 끝난 묶음은 아래로. 하위는 상위 바로 밑에 놓은 순서대로, 연속 계획은 전부 끝나야 함께 내려간다 */
    static List<Row> rows(List<Task> tasks) {
        Map<String, Task> byId = new LinkedHashMap<>();
        for (Task t : tasks) byId.put(t.id, t);
        Map<String, String> parent = new HashMap<>();
        Map<String, List<Task>> kids = new HashMap<>();
        for (Task t : byId.values()) {
            String p = byId.containsKey(t.parent) && !t.id.equals(t.parent) ? t.parent : null;
            Set<String> seen = new HashSet<>();
            seen.add(t.id);
            for (String c = p; c != null; c = parent.get(c)) {
                if (!seen.add(c)) {
                    p = null;
                    break;
                }
            }
            parent.put(t.id, p);
            kids.computeIfAbsent(p, k -> new ArrayList<>()).add(t);
        }
        Map<String, Boolean> open = new HashMap<>();
        for (Task t : byId.values()) isOpen(t, kids, open);
        // 연속으로 이어진 것 가운데 하나라도 남아 있으면 모두 제자리에 둔다
        List<Task> top = kids.getOrDefault(null, List.of());
        for (boolean more = true; more; ) {
            more = false;
            for (Task t : top) {
                Task p = byId.get(t.after);
                if (p == null || parent.get(p.id) != null || !linked(p, t) || open.get(p.id).equals(open.get(t.id))) continue;
                open.put(p.id, true);
                open.put(t.id, true);
                more = true;
            }
        }
        Comparator<Task> placed = Comparator.comparingDouble((Task t) -> t.sort).thenComparing(t -> t.created);
        for (Map.Entry<String, List<Task>> e : kids.entrySet()) {
            e.getValue().sort(e.getKey() == null ? Comparator.comparing((Task t) -> !open.get(t.id)).thenComparing(placed) : placed);
        }
        List<Row> out = new ArrayList<>();
        walk(null, 0, kids, out);
        return out;
    }

    private static boolean isOpen(Task t, Map<String, List<Task>> kids, Map<String, Boolean> open) {
        Boolean known = open.get(t.id);
        if (known != null) return known;
        boolean v = !t.done;
        for (Task k : kids.getOrDefault(t.id, List.of())) v |= isOpen(k, kids, open);
        open.put(t.id, v);
        return v;
    }

    private static boolean linked(Task p, Task t) {
        return p != t && Objects.equals(p.parent, t.parent);
    }

    private static void walk(String pid, int depth, Map<String, List<Task>> kids, List<Row> out) {
        List<Task> level = kids.getOrDefault(pid, List.of());
        Map<String, Task> here = new HashMap<>();
        for (Task t : level) here.put(t.id, t);
        Map<String, List<Task>> next = new HashMap<>();
        List<Task> heads = new ArrayList<>();
        for (Task t : level) {
            Task p = here.get(t.after);
            if (p != null && linked(p, t)) next.computeIfAbsent(p.id, k -> new ArrayList<>()).add(t);
            else heads.add(t);
        }
        Set<String> seen = new HashSet<>();
        List<Task> order = new ArrayList<>();
        for (Task t : heads) chain(t, next, seen, order);
        for (Task t : level) chain(t, next, seen, order);
        for (Task t : order) {
            out.add(new Row(t, depth));
            walk(t.id, depth + 1, kids, out);
        }
    }

    private static void chain(Task t, Map<String, List<Task>> next, Set<String> seen, List<Task> out) {
        if (!seen.add(t.id)) return;
        out.add(t);
        for (Task n : next.getOrDefault(t.id, List.of())) chain(n, next, seen, out);
    }
}
