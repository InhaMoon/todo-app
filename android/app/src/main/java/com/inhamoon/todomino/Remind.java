package com.inhamoon.todomino;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import java.io.IOException;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONException;

/** 아침, 점심, 저녁, 밤에 아직 출석하지 않았으면 알림을 띄운다 */
public class Remind extends BroadcastReceiver {
    static final LocalTime[] TIMES = {LocalTime.of(8, 0), LocalTime.of(12, 30), LocalTime.of(18, 30), LocalTime.of(22, 0)};
    static final String FIRE = "com.inhamoon.todomino.REMIND";
    private static final String CHANNEL = "attend";
    private static final int ID = 1;

    @Override
    public void onReceive(Context context, Intent intent) {
        schedule(context);
        if (!FIRE.equals(intent.getAction())) {
            TodayWidget.refresh(context);
            return;
        }
        if (!new Store(context).signedIn()) return;
        PendingResult result = goAsync();
        new Thread(() -> {
            Thread sync = new Thread(() -> {
                try {
                    SyncJob.sync(context);
                } catch (IOException | JSONException e) {
                    // 오프라인이면 마지막으로 받은 내용으로 판단한다
                }
            });
            sync.start();
            try {
                // 방송 처리 시간이 정해져 있어 느린 연결을 끝까지 기다리지 않는다
                sync.join(20_000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            TodayWidget.renderAll(context);
            notify(context, LocalTime.now());
            if (result != null) result.finish();
        }).start();
    }

    /** 다음 알림 시각 하나만 예약한다. 울릴 때마다 그다음 것을 예약한다 */
    static void schedule(Context context) {
        Intent i = new Intent(context, Remind.class).setAction(FIRE);
        PendingIntent p = PendingIntent.getBroadcast(context, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        context.getSystemService(AlarmManager.class)
                .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next(ZonedDateTime.now(ZoneId.systemDefault())), p);
    }

    static long next(ZonedDateTime now) {
        for (LocalTime t : TIMES) if (now.with(t).isAfter(now)) return now.with(t).toInstant().toEpochMilli();
        return now.plusDays(1).with(TIMES[0]).toInstant().toEpochMilli();
    }

    static boolean allowed(Context context) {
        return Build.VERSION.SDK_INT < 33
                || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    /** 설정 화면에서 끄고 켤 수 있도록 미리 만들어 둔다 */
    static void prepare(Context context) {
        NotificationChannel c = new NotificationChannel(CHANNEL, "출석 알림", NotificationManager.IMPORTANCE_DEFAULT);
        c.setDescription("아직 출석하지 않은 날 아침, 점심, 저녁, 밤에 한 번씩");
        context.getSystemService(NotificationManager.class).createNotificationChannel(c);
    }

    static void notify(Context context, LocalTime now) {
        Store store = new Store(context);
        if (!store.signedIn() || !store.loaded() || !allowed(context)) return;
        Mood mood = Mood.of(store, now);
        if (mood.attended) return;
        prepare(context);
        PendingIntent open = PendingIntent.getActivity(context, 3, new Intent(context, ClickActivity.class), PendingIntent.FLAG_IMMUTABLE);
        context.getSystemService(NotificationManager.class).notify(ID, new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setLargeIcon(Icon.createWithResource(context, mood.face))
                .setColor(context.getColor(R.color.accent))
                .setContentTitle(mood.streak > 0 ? "🔥 " + mood.streak + "일 연속 출석을 이어 가요" : "오늘 첫 출석을 해 볼까요?")
                .setContentText(mood.line)
                .setContentIntent(open)
                .setAutoCancel(true)
                .build());
    }

    /** 출석하면 남아 있던 알림을 치운다 */
    static void clear(Context context) {
        context.getSystemService(NotificationManager.class).cancel(ID);
    }
}
