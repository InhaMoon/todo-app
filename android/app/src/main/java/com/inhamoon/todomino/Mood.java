package com.inhamoon.todomino;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;

/** 오늘의 출석 상태와 그에 맞는 표정, 대사 */
final class Mood {
    /** 하루를 나누는 시각. 이때마다 표정과 대사가 바뀐다 */
    static final int[] TURNS = {5, 11, 17, 21};

    private static final String[] MORNING = {
        "좋은 아침! 첫 도미노를 넘겨 볼까요?",
        "가장 작은 것 하나부터 시작해요",
        "오늘의 첫 칸이 기다리고 있어요",
        "하나만 끝내면 오늘도 출석!",
        "일어났군요! 하나만 톡 넘겨요",
    };
    private static final String[] NOON = {
        "점심 먹고 하나만 넘겨 볼까요?",
        "아직 오후가 통째로 남았어요",
        "5분이면 끝날 일 하나, 있죠?",
        "저 슬슬 기울고 있어요…",
        "지금 하나 하면 저녁이 가벼워져요",
    };
    private static final String[] EVENING = {
        "저 넘어지기 직전이에요. 하나만요!",
        "오늘이 가기 전에 하나만 톡",
        "제일 쉬운 것 하나면 충분해요",
        "하루의 끝을 뿌듯하게 만들어 봐요",
        "지금이 딱 좋은 때예요",
    };
    private static final String[] NIGHT = {
        "으아아 넘어간다! 하나만 해 주세요",
        "아직 늦지 않았어요. 딱 하나만!",
        "자기 전 마지막 기회예요",
        "불꽃이 꺼지려고 해요!",
        "1분짜리 일 하나로 오늘을 지켜요",
    };
    private static final String[] CLEAN = {
        "지난 할 일 %d개만 정리하고 시작해요",
        "어제 것 %d개가 자리를 찾고 있어요",
        "%d개를 옮기거나 놓아주면 오늘이 시작돼요",
    };
    private static final String[] PLAN = {
        "오늘 할 일을 하나만 적어 볼까요?",
        "아주 작은 것도 좋아요. 하나 적어요",
        "오늘 나를 위해 할 일 하나는?",
    };
    private static final String[] PICK = {
        "별을 눌러 Top 3를 골라 볼까요?",
        "오늘 꼭 넘길 도미노 셋은?",
        "Top 3만 정하면 반은 온 거예요",
    };
    private static final String[] DONE = {
        "출석 완료! 역시 믿고 있었어요",
        "오늘도 해냈어요. 멋져요!",
        "첫 도미노가 넘어갔어요. 이 기세로!",
        "불꽃이 활활! 하나 더 가 볼까요?",
        "꾸준함이 쌓이고 있어요",
        "오늘의 나, 칭찬해요",
    };
    private static final String[] ALL = {
        "전부 끝! 이제 푹 쉬어도 돼요",
        "완벽한 하루예요!",
        "남은 게 없어요. 정말 대단해요!",
        "도미노가 하나도 안 남았어요",
        "오늘은 내가 이겼어요",
    };

    final boolean attended;
    final int streak;
    final int face;
    final String line;

    private Mood(boolean attended, int streak, int face, String line) {
        this.attended = attended;
        this.streak = streak;
        this.face = face;
        this.line = line;
    }

    /** 0 아침, 1 낮, 2 저녁, 3 밤 (다음 날 새벽 포함) */
    static int slot(LocalTime t) {
        int h = t.getHour();
        return h < TURNS[0] ? 3 : h < TURNS[1] ? 0 : h < TURNS[2] ? 1 : h < TURNS[3] ? 2 : 3;
    }

    /** 지난 할 일이 없고, Top 3를 골랐고, 하나를 끝냈는지. db/011 의 attend 와 같은 기준 */
    static boolean earned(List<Today.Task> tasks, int overdue) {
        return overdue == 0 && tasks.stream().anyMatch(t -> t.done) && new Today.Picks(tasks).decided;
    }

    static Mood of(Store store, LocalTime now) {
        LocalDate today = store.today();
        Set<String> dates = store.checkins();
        List<Today.Task> tasks = store.tasks();
        long done = tasks.stream().filter(t -> t.done).count();
        int overdue = store.overdue();
        boolean decided = new Today.Picks(tasks).decided;
        // 서버 응답을 기다리지 않고 같은 기준으로 바로 인정한다
        boolean attended = dates.contains(today.toString()) || earned(tasks, overdue);
        if (attended) dates.add(today.toString());
        int streak = Today.streak(dates, today);
        int slot = slot(now);
        int face = attended ? R.drawable.mino_happy
                : new int[] {R.drawable.mino_calm, R.drawable.mino_hope, R.drawable.mino_worry, R.drawable.mino_panic}[slot];
        String[] lines = attended ? DONE : new String[][] {MORNING, NOON, EVENING, NIGHT}[slot];
        if (attended && done == tasks.size() && done > 1) {
            face = R.drawable.mino_proud;
            lines = ALL;
        } else if (!attended && overdue > 0) lines = CLEAN;
        else if (!attended && tasks.isEmpty()) lines = PLAN;
        else if (!attended && !decided) lines = PICK;
        // 같은 시간대에는 같은 대사, 날과 시간대가 바뀌면 다음 대사
        int pick = Math.floorMod(today.toEpochDay() * 3 + slot, lines.length);
        return new Mood(attended, streak, face, lines[pick].contains("%d") ? String.format(lines[pick], overdue) : lines[pick]);
    }
}
