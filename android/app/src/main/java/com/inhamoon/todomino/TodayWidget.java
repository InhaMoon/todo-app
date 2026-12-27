package com.inhamoon.todomino;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class TodayWidget extends AppWidgetProvider {
    private static final String REFRESH = "com.inhamoon.todomino.REFRESH";
    private static final String WEEK = "SMTWTFS";
    private static final String WEEK_KO = "일월화수목금토";
    private static final int MAX_ROWS = 100;

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (REFRESH.equals(intent.getAction())) refresh(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    static void refresh(Context context) {
        renderAll(context);
        SyncJob.request(context);
    }

    static boolean installed(Context context) {
        return ids(context).length > 0;
    }

    private static int[] ids(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, TodayWidget.class));
    }

    static void renderAll(Context context) {
        Store store = new Store(context);
        if (!store.signedIn() || Mood.of(store, LocalTime.now()).attended) Remind.clear(context);
        int[] ids = ids(context);
        if (ids.length == 0) return;
        AppWidgetManager.getInstance(context).updateAppWidget(ids, build(context));
        // 날짜가 바뀌면 새 하루의 목록으로, 시간대가 바뀌면 새 대사로 바꾼다
        ZonedDateTime now = ZonedDateTime.now();
        long at = Today.nextDay(System.currentTimeMillis(), store.startHour(), now.getZone());
        for (int h : Mood.TURNS) {
            ZonedDateTime turn = now.with(LocalTime.of(h, 0));
            if (turn.isAfter(now)) at = Math.min(at, turn.toInstant().toEpochMilli());
        }
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at + 1000, refreshIntent(context));
    }

    static RemoteViews build(Context context) {
        return new RemoteViews(Map.of(
                new SizeF(120, 100), view(context, false, false),
                new SizeF(120, 200), view(context, false, true),
                new SizeF(240, 100), view(context, true, false),
                new SizeF(240, 200), view(context, true, true)));
    }

    private static PendingIntent refreshIntent(Context context) {
        Intent i = new Intent(context, TodayWidget.class).setAction(REFRESH);
        return PendingIntent.getBroadcast(context, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 폭이 좁으면 마스코트와 요일을, 높이가 낮으면 날짜 줄을 뺀다 */
    static RemoteViews view(Context context, boolean wide, boolean tall) {
        Store store = new Store(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget);
        LocalDate today = store.today();
        Set<String> checkins = store.checkins();
        Mood mood = Mood.of(store, LocalTime.now());
        if (mood.attended) checkins.add(today.toString());
        int flame = mood.attended ? R.color.flame : R.color.sub;
        v.setTextViewText(R.id.streak, String.valueOf(mood.streak));
        v.setColor(R.id.streak, "setTextColor", flame);
        v.setColor(R.id.unit, "setTextColor", flame);
        v.setColorStateList(R.id.flame, "setImageTintList", flame);
        v.setContentDescription(R.id.streak, "연속 출석 " + mood.streak + "일, " + (mood.attended ? "오늘 출석함" : "오늘 출석 전"));
        v.setTextViewText(R.id.line, mood.line);
        v.setViewVisibility(R.id.line, store.loaded() ? View.VISIBLE : View.GONE);
        v.setImageViewResource(R.id.mino, mood.face);
        v.setViewVisibility(R.id.mino, wide ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.title, tall ? View.VISIBLE : View.GONE);
        if (!tall) v.setViewLayoutHeight(R.id.mino, 52, TypedValue.COMPLEX_UNIT_DIP);

        v.setViewVisibility(R.id.week, wide ? View.VISIBLE : View.GONE);
        v.removeAllViews(R.id.week);
        LocalDate sunday = today.minusDays(today.getDayOfWeek().getValue() % 7);
        for (int i = 0; wide && i < 7; i++) {
            LocalDate d = sunday.plusDays(i);
            RemoteViews day = new RemoteViews(context.getPackageName(), R.layout.day);
            day.setTextViewText(R.id.letter, WEEK.substring(i, i + 1));
            if (d.equals(today)) day.setColor(R.id.letter, "setTextColor", R.color.accent);
            day.setImageViewResource(R.id.dot, checkins.contains(d.toString()) ? R.drawable.dot_on
                    : d.equals(today) ? R.drawable.dot_today
                    : d.isAfter(today) ? R.drawable.dot_next : R.drawable.dot_off);
            v.addView(R.id.week, day);
        }

        List<Today.Task> tasks = store.tasks();
        List<Today.Row> rows = Today.sections(tasks);
        long done = tasks.stream().filter(t -> t.done).count();
        Today.Picks picks = new Today.Picks(tasks);
        int stars = picks.ids.size();
        long starsDone = tasks.stream().filter(t -> t.done && picks.ids.contains(t.id)).count();
        int dow = today.getDayOfWeek().getValue() % 7;
        v.setTextViewText(R.id.date, "오늘 " + today.getMonthValue() + "/" + today.getDayOfMonth() + (wide ? " " + WEEK_KO.charAt(dow) + "요일" : ""));
        v.setTextViewText(R.id.count, tasks.isEmpty() ? "" : (stars > 0 ? "★ " + starsDone + "/" + stars + "  ·  " : "") + done + "/" + tasks.size());

        RemoteViews.RemoteCollectionItems.Builder items = new RemoteViews.RemoteCollectionItems.Builder()
                .setHasStableIds(true).setViewTypeCount(2);
        for (Today.Row r : rows.subList(0, Math.min(MAX_ROWS, rows.size()))) items.addItem(r.task == null ? 0 : r.task.id.hashCode(), row(context, r, r.task != null && picks.ids.contains(r.task.id)));
        v.setRemoteAdapter(R.id.list, items.build());

        String empty = !store.signedIn() ? "눌러서 로그인하면 할 일이 표시됩니다"
                : !store.loaded() ? "불러오는 중" : rows.isEmpty() ? "오늘 할 일이 없습니다" : null;
        boolean show = empty != null && (rows.isEmpty() || !store.signedIn());
        v.setTextViewText(R.id.empty, empty == null ? "" : empty);
        v.setViewVisibility(R.id.empty, show ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.list, show ? View.GONE : View.VISIBLE);

        PendingIntent open = PendingIntent.getActivity(context, 1, new Intent(context, ClickActivity.class), PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(android.R.id.background, open);
        v.setOnClickPendingIntent(R.id.empty, open);
        v.setOnClickPendingIntent(R.id.refresh, refreshIntent(context));
        // 목록은 하나의 틀을 같이 쓰고, 행마다 할 일 id 만 채운다
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(context, 2,
                new Intent(context, ClickActivity.class).setAction("row"), PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    private static RemoteViews row(Context context, Today.Row r, boolean picked) {
        if (r.task == null) return new RemoteViews(context.getPackageName(), R.layout.divider);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.row);
        boolean done = r.task.done;
        v.setTextViewText(R.id.text, r.task.title);
        v.setColor(R.id.text, "setTextColor", done ? R.color.sub : R.color.ink);
        v.setInt(R.id.text, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
        v.setTextViewTextSize(R.id.text, TypedValue.COMPLEX_UNIT_SP, picked ? 18 : 15);
        v.setViewVisibility(R.id.star, r.task.star ? View.VISIBLE : View.GONE);
        v.setInt(R.id.row, "setBackgroundResource", done ? R.drawable.bg_row_done : r.task.star ? R.drawable.bg_row_star : R.drawable.bg_row);
        v.setImageViewResource(R.id.check, done ? R.drawable.ic_check_on : R.drawable.ic_check_off);
        v.setContentDescription(R.id.check, r.task.title + (done ? " 완료 취소" : " 완료"));
        v.setViewLayoutMargin(R.id.row, RemoteViews.MARGIN_START, 18 * Math.min(r.depth, 4), TypedValue.COMPLEX_UNIT_DIP);
        v.setOnClickFillInIntent(R.id.check, new Intent().putExtra(ClickActivity.TASK, r.task.id).putExtra(ClickActivity.DONE, !done));
        v.setOnClickFillInIntent(R.id.row, new Intent());
        return v;
    }
}
