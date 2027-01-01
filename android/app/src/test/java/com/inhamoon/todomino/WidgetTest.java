package com.inhamoon.todomino;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import android.appwidget.AppWidgetHostView;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.View.MeasureSpec;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ListView;
import android.widget.TextView;
import okhttp3.mockwebserver.Dispatcher;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
public class WidgetTest {
    private Context context;
    private Store store;
    private MockWebServer server;
    private final List<String> log = new ArrayList<>();
    private JSONArray tasks;
    private int tokenStatus = 200;
    private int joinStatus = 200;
    private String joinBody = "{\"access_token\":\"A\",\"refresh_token\":\"R\",\"expires_in\":3600}";
    private boolean down;
    private int enrolled;
    private boolean attended = true;
    private int checkinStatus = 201;
    /** 0보다 크면 오늘부터 거꾸로 이만큼 이어진 출석을 돌려준다 */
    private int many;
    private volatile java.util.concurrent.CountDownLatch hold;
    private final java.util.concurrent.CountDownLatch held = new java.util.concurrent.CountDownLatch(1);
    private int late;
    private LocalDate today;

    private JSONObject task(String id, String title, String status, LocalDate day, String parent, String after, int sort) throws Exception {
        return new JSONObject().put("id", id).put("title", title).put("status", status).put("scheduled_date", day.toString())
                .put("parent_id", parent == null ? JSONObject.NULL : parent).put("after_id", after == null ? JSONObject.NULL : after)
                .put("sort_order", sort).put("created_at", "2026-12-27T00:00:0" + sort);
    }

    @Before
    public void setUp() throws Exception {
        context = RuntimeEnvironment.getApplication();
        // 안드로이드와 달리 PC 의 자바는 PATCH 를 막으므로 허용 목록에 넣는다
        java.lang.reflect.Field methods = java.net.HttpURLConnection.class.getDeclaredField("methods");
        methods.setAccessible(true);
        ((String[]) methods.get(null))[6] = "PATCH";
        store = new Store(context);
        store.clear();
        store.savePushAddress(null);
        Push.enroll = () -> enrolled++;
        today = store.today();
        tasks = new JSONArray()
                .put(task("d", "아침 운동", "done", today, null, null, 0))
                .put(task("a", "보고서 초안 작성", "todo", today, null, null, 1))
                .put(task("b", "자료 조사", "todo", today, "a", null, 2))
                .put(task("c", "표와 그림을 정리해서 본문에 넣고 맞춤법까지 다시 확인하기", "todo", today, "a", "b", 3))
                .put(task("e", "장보기", "todo", today, null, null, 4))
                .put(task("f", "내일 할 일", "todo", today.plusDays(1), null, null, 5));
        server = new MockWebServer();
        server.setDispatcher(new Dispatcher() {
            @Override
            public MockResponse dispatch(RecordedRequest x) {
            String body = x.getBody().readUtf8();
            String path = x.getPath();
            log.add(x.getMethod() + " " + path + " " + body);
            int status = down ? 503 : 200;
            if (hold != null && path.contains("user_settings")) {
                held.countDown();
                try {
                    hold.await();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            String out = "[]";
            try {
                if (path.startsWith("/auth/v1/signup")) {
                    status = joinStatus;
                    out = joinBody;
                } else if (path.startsWith("/auth/v1/token")) {
                    status = tokenStatus;
                    out = new JSONObject().put("access_token", "A" + log.size()).put("refresh_token", "R" + log.size()).put("expires_in", 3600).toString();
                } else if (!down && x.getMethod().equals("PATCH")) {
                    for (int i = 0; i < tasks.length(); i++) {
                        JSONObject t = tasks.getJSONObject(i);
                        if (path.contains("id=eq." + t.getString("id") + "&status=eq." + t.getString("status"))) t.put("status", new JSONObject(body).getString("status"));
                    }
                    out = "";
                } else if (path.contains("user_settings")) out = "[{\"day_start_hour\":2}]";
                else if (path.contains("checkins") && x.getMethod().equals("POST")) {
                    if (!down) status = checkinStatus;
                    out = "";
                } else if (path.contains("checkins") && many > 0) {
                    JSONArray a = new JSONArray();
                    int from = path.contains("offset=") ? Integer.parseInt(path.replaceAll(".*offset=", "")) : 0;
                    for (int i = from; i < Math.min(many, from + 1000); i++) a.put(new JSONObject().put("date", today.minusDays(i).toString()));
                    out = a.toString();
                } else if (path.contains("checkins")) {
                    JSONArray a = new JSONArray();
                    for (int i = attended ? 0 : 1; i < 3; i++) a.put(new JSONObject().put("date", today.minusDays(i).toString()));
                    out = a.toString();
                } else if (path.contains("lt.")) {
                    JSONArray a = new JSONArray();
                    for (int i = 0; i < late; i++) a.put(new JSONObject().put("id", "late" + i));
                    out = a.toString();
                } else if (path.contains("/tasks")) out = tasks.toString();
            } catch (Exception e) {
                status = 500;
            }
            return new MockResponse().setResponseCode(status).setBody(out);
            }
        });
        server.start();
        Api.base = "http://127.0.0.1:" + server.getPort();
    }

    @After
    public void tearDown() throws Exception {
        server.shutdown();
    }

    private String order() {
        return Today.rows(store.tasks()).stream().map(r -> r.task.id + r.depth + (r.task.done ? "+" : "")).collect(Collectors.joining(" "));
    }

    private View draw(String name, boolean wide, boolean tall, int w, int h) throws Exception {
        float d = context.getResources().getDisplayMetrics().density;
        FrameLayout parent = new AppWidgetHostView(context);
        View v = TodayWidget.view(context, wide, tall).apply(context, parent);
        parent.addView(v, new ViewGroup.LayoutParams(-1, -1));
        parent.measure(MeasureSpec.makeMeasureSpec((int) (w * d), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec((int) (h * d), MeasureSpec.EXACTLY));
        parent.layout(0, 0, parent.getMeasuredWidth(), parent.getMeasuredHeight());
        Robolectric.flushForegroundThreadScheduler();
        Bitmap b = Bitmap.createBitmap(parent.getWidth(), parent.getHeight(), Bitmap.Config.ARGB_8888);
        parent.draw(new Canvas(b));
        File dir = new File("build/shots");
        dir.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        return v;
    }

    private void signInAndSync() throws Exception {
        new Api(store).signIn("a@b.c", "pw");
        SyncJob.sync(context);
    }

    @Test
    public void completesAndUndoes() throws Exception {
        signInAndSync();
        assertEquals("a0 b1 c1 e0 d0+", order());

        Intent tap = new Intent().putExtra(ClickActivity.TASK, "e").putExtra(ClickActivity.DONE, true);
        assertTrue(Robolectric.buildActivity(ClickActivity.class, tap).create().get().isFinishing());
        assertEquals("서버 응답 전에도 바로 표시", "a0 b1 c1 d0+ e0+", order());
        SyncJob.sync(context);
        assertEquals("done", tasks.getJSONObject(4).getString("status"));
        assertEquals(0, store.pending().length());
        assertEquals("a0 b1 c1 d0+ e0+", order());

        store.setDone("e", false);
        SyncJob.sync(context);
        assertEquals("todo", tasks.getJSONObject(4).getString("status"));
        assertTrue(log.stream().anyMatch(l -> l.startsWith("PATCH") && l.contains("\"completed_at\":null")));
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-xhdpi")
    public void showsPickedThreeFirst() throws Exception {
        tasks.getJSONObject(1).put("star_on", today.toString());
        tasks.getJSONObject(4).put("star_on", today.toString());
        tasks.getJSONObject(0).put("star_on", today.minusDays(1).toString());
        tasks.put(task("g", "빨래", "todo", today, null, null, 6)).put(task("h", "책 읽기", "todo", today, null, null, 7));
        signInAndSync();
        assertTrue(log.stream().anyMatch(l -> l.contains("created_at,star_on")));
        java.util.function.Supplier<String> now = () -> Today.sections(store.tasks()).stream()
                .map(r -> r.task == null ? "|" : r.task.id + (r.task.star ? "*" : "")).collect(Collectors.joining(" "));
        assertEquals("하위는 함께, 어제 고른 별은 무효", "a* b c e* | g h d", now.get());
        store.setDone("e", true);
        View v = draw("three", true, true, 340, 420);
        assertEquals("★ 1/2  ·  2/7", ((TextView) v.findViewById(R.id.count)).getText().toString());
        assertEquals(8, ((ListView) v.findViewById(R.id.list)).getAdapter().getCount());
        for (int i : new int[] {2, 3}) tasks.getJSONObject(i).put("star_on", today.toString());
        SyncJob.sync(context);
        assertEquals("하위에 붙은 별도 센다", 4, new Today.Picks(store.tasks()).count);
        assertEquals("크게 보이는 것은 맨 위에 고른 것뿐", java.util.Set.of("a", "e"), new Today.Picks(store.tasks()).heads);
        for (String id : new String[] {"b", "c"}) store.setDone(id, true);
        assertEquals("별이 4개여도 3개를 끝내면 다 한 것", 3, new Today.Picks(store.tasks()).done);
        draw("three-narrow", false, true, 160, 260);
    }

    @Test
    public void chainStaysUntilAllDone() throws Exception {
        tasks.put(task("x1", "하나", "done", today, null, null, 1)).put(task("x2", "둘", "todo", today, null, "x1", 2)).put(task("x3", "셋", "todo", today, null, null, 9));
        signInAndSync();
        java.util.function.Supplier<String> now = () -> Today.rows(store.tasks()).stream().map(r -> r.task.id).filter(i -> i.startsWith("x")).collect(Collectors.joining(" "));
        assertEquals("앞의 것을 끝내도 제자리", "x1 x2 x3", now.get());
        store.setDone("x2", true);
        assertEquals("다 끝나면 아래로", "x3 x1 x2", now.get());
    }

    @Test
    public void registersPushOnceAndUnregistersOnSignOut() throws Exception {
        signInAndSync();
        assertEquals("주소가 없으면 먼저 요청", 1, enrolled);
        assertFalse(log.stream().anyMatch(l -> l.contains("rpc/")));

        Robolectric.setupService(Push.class).onRegistered("phone-address-0123456789");
        SyncJob.sync(context);
        SyncJob.sync(context);
        assertEquals(1, log.stream().filter(l -> l.contains("rpc/register_push") && l.contains("phone-address")).count());

        new Api(store).signOut();
        assertTrue(log.stream().anyMatch(l -> l.contains("rpc/unregister_push")));
        signInAndSync();
        assertEquals("다시 로그인하면 다시 등록", 2, log.stream().filter(l -> l.contains("rpc/register_push")).count());

        Push.enroll = () -> { throw new IllegalStateException(); };
        store.savePushAddress(null);
        SyncJob.sync(context);
        assertEquals("푸시를 못 써도 동기화는 된다", "a0 b1 c1 e0 d0+", order());
    }

    @Test
    public void pushMessageSyncsAtOnce() throws Exception {
        signInAndSync();
        tasks.getJSONObject(4).put("status", "done");
        Robolectric.setupService(Push.class).onMessageReceived(new com.google.firebase.messaging.RemoteMessage(new android.os.Bundle()));
        assertEquals("a0 b1 c1 d0+ e0+", order());
    }

    private Mood mood(int hour) {
        return Mood.of(store, LocalTime.of(hour, 0));
    }

    private void tap(String id, boolean done) {
        Robolectric.buildActivity(ClickActivity.class, new Intent().putExtra(ClickActivity.TASK, id).putExtra(ClickActivity.DONE, done)).create();
    }

    private long posts() {
        return log.stream().filter(l -> l.startsWith("POST /rest/v1/checkins") && l.contains("\"date\":\"" + today + "\"") && l.contains("\"kind\":\"done\"")).count();
    }

    @Test
    public void keepsAttendanceOfTheTappedDay() throws Exception {
        attended = false;
        tasks.getJSONObject(0).put("status", "todo");
        for (int i : new int[] {0, 1}) tasks.getJSONObject(i).put("star_on", today.toString());
        signInAndSync();
        tap("e", true);
        assertEquals("Top 3를 고르기 전에는 적지 않는다", 0, store.attends().size());
        tap("e", false);
        tasks.getJSONObject(4).put("star_on", today.toString());
        SyncJob.sync(context);

        down = true;
        tap("d", true);
        assertEquals(java.util.Set.of(today.toString()), store.attends());
        assertThrows(Api.HttpError.class, () -> SyncJob.sync(context));
        assertEquals("못 보내면 남는다", 1, store.attends().size());
        tap("d", false);
        assertTrue("취소해도 출석은 남는다", mood(9).attended);
        long before = posts();
        down = false;
        SyncJob.sync(context);
        assertEquals(before + 1, posts());
        assertEquals(0, store.attends().size());
        SyncJob.sync(context);
        assertEquals("한 번만 보낸다", before + 1, posts());

        checkinStatus = 409;
        tap("d", true);
        SyncJob.sync(context);
        assertEquals("이미 있으면 그대로 둔다", 0, store.attends().size());
        assertEquals("todo 로 막히지 않는다", 0, store.pending().length());
    }

    @Test
    public void readsMoreThanThousandAttendances() throws Exception {
        many = 2345;
        signInAndSync();
        assertEquals(2345, store.checkins().size());
        assertEquals(2345, mood(9).streak);
        assertEquals(3, log.stream().filter(l -> l.startsWith("GET /rest/v1/checkins")).count());
    }

    @Test
    public void signOutSendsPendingAndStaysSignedOut() throws Exception {
        signInAndSync();
        store.setDone("e", true);
        hold = new java.util.concurrent.CountDownLatch(1);
        Thread sync = new Thread(() -> {
            try {
                SyncJob.sync(context);
            } catch (Exception ignored) {
                // 로그아웃 뒤에는 실패해도 된다
            }
        });
        sync.start();
        assertTrue(held.await(5, java.util.concurrent.TimeUnit.SECONDS));
        store.setDone("b", true);
        Thread out = new Thread(() -> new Api(store).signOut());
        out.start();
        Thread.sleep(200);
        assertTrue("진행 중인 동기화를 기다린다", out.isAlive());
        hold.countDown();
        sync.join(5_000);
        out.join(5_000);
        assertEquals("못 보낸 완료도 보낸다", "done", tasks.getJSONObject(2).getString("status"));
        assertFalse(store.signedIn());
        assertFalse(store.loaded());
        hold = null;
        assertThrows(Api.SignedOut.class, () -> SyncJob.sync(context));
        assertFalse(store.loaded());

        signInAndSync();
        store.setDone("e", false);
        down = true;
        new Api(store).signOut();
        assertFalse("서버가 안 되어도 로그아웃된다", store.signedIn());
        assertEquals(0, store.pending().length());
    }

    @Test
    public void otherAccountDoesNotInheritAttendance() throws Exception {
        JSONObject a = new JSONObject(joinBody).put("user", new JSONObject().put("id", "A"));
        store.startSession(a);
        store.addAttend(today.minusDays(9));
        store.endSession();
        store.startSession(a);
        assertEquals("같은 계정이면 남는다", 1, store.attends().size());
        store.endSession();
        store.startSession(new JSONObject(joinBody).put("user", new JSONObject().put("id", "B")));
        assertEquals(0, store.attends().size());
    }

    @Test
    public void countsShields() {
        LocalDate t = LocalDate.of(2026, 12, 27);
        java.util.function.Function<String, Integer> run = s -> {
            java.util.Set<String> d = new java.util.HashSet<>();
            for (int i = 0; i < s.length(); i++) if (s.charAt(i) == 'x') d.add(t.minusDays(s.length() - 1 - i).toString());
            return Today.streak(d, t);
        };
        assertEquals(0, (int) run.apply("."));
        assertEquals(3, (int) run.apply("xxx."));
        assertEquals("처음 2개로 이틀까지 막는다", 5, (int) run.apply("xxxxx.."));
        assertEquals(6, (int) run.apply("xxxxx..x"));
        assertEquals("다 쓰면 끊긴다", 1, (int) run.apply("xxxxx...x"));
        assertEquals("7일이면 하나가 다시 찬다", 9, (int) run.apply("xxxxx..xx.xx"));
        assertEquals(1, (int) run.apply("xxxxx..xx..x"));
        assertEquals("최대 2개", 1, (int) run.apply("xxxxxxxxxxxxxxxxxxxxx...x"));
        assertEquals(22, (int) run.apply("xxxxxxxxxxxxxxxxxxxxx..x"));
    }

    @Test
    public void moodFollowsAttendance() throws Exception {
        attended = false;
        late = 2;
        signInAndSync();
        assertFalse("지난 할 일이 남으면 출석 전", mood(9).attended);
        assertEquals(2, mood(9).streak);
        assertTrue(mood(9).line, mood(9).line.contains("2개"));
        late = 0;
        SyncJob.sync(context);
        assertFalse("Top 3를 고르기 전", mood(9).attended);
        assertTrue(mood(9).line, mood(9).line.contains("Top 3") || mood(9).line.contains("셋"));
        for (int i : new int[] {0, 1}) tasks.getJSONObject(i).put("star_on", today.toString());
        SyncJob.sync(context);
        assertFalse("둘만 고름", mood(9).attended);
        tasks.getJSONObject(4).put("star_on", today.toString());
        SyncJob.sync(context);
        assertTrue("오늘 하나를 끝냈고, 골랐고, 지난 것이 없다", mood(9).attended);
        assertEquals(3, mood(9).streak);
        store.setDone("d", false);
        assertFalse(mood(9).attended);
        assertEquals(R.drawable.mino_calm, mood(9).face);
        assertEquals(R.drawable.mino_panic, mood(23).face);
        assertEquals(R.drawable.mino_panic, mood(1).face);
        for (String id : new String[] {"a", "b", "c", "d", "e"}) store.setDone(id, true);
        assertEquals(R.drawable.mino_proud, mood(23).face);
    }

    @Test
    public void remindsOnlyBeforeAttendance() throws Exception {
        org.robolectric.shadows.ShadowNotificationManager m = org.robolectric.Shadows.shadowOf(context.getSystemService(android.app.NotificationManager.class));
        attended = false;
        late = 1;
        signInAndSync();
        Remind.notify(context, LocalTime.of(8, 0));
        assertEquals("허락 전에는 띄우지 않는다", 0, m.size());
        org.robolectric.Shadows.shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS);
        Remind.notify(context, LocalTime.of(8, 0));
        assertEquals(1, m.size());
        assertTrue(m.getAllNotifications().get(0).extras.getString("android.title").contains("2일 연속"));
        late = 0;
        for (int i : new int[] {0, 1, 4}) tasks.getJSONObject(i).put("star_on", today.toString());
        SyncJob.sync(context);
        TodayWidget.renderAll(context);
        assertEquals("출석하면 치운다", 0, m.size());
        Remind.notify(context, LocalTime.of(12, 30));
        assertEquals(0, m.size());

        java.time.ZonedDateTime d = java.time.ZonedDateTime.of(2026, 12, 31, 7, 0, 0, 0, java.time.ZoneId.of("Asia/Seoul"));
        assertEquals(d.withHour(8).toInstant().toEpochMilli(), Remind.next(d));
        assertEquals(d.withHour(12).withMinute(30).toInstant().toEpochMilli(), Remind.next(d.withHour(8)));
        assertEquals(d.plusDays(1).withHour(8).toInstant().toEpochMilli(), Remind.next(d.withHour(22)));
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-xhdpi")
    public void drawsMoods() throws Exception {
        attended = false;
        signInAndSync();
        store.setDone("d", false);
        java.time.LocalTime now = LocalTime.now();
        draw("mood-now-" + Mood.slot(now), true, true, 340, 290);
        int[] faces = {R.drawable.mino_calm, R.drawable.mino_hope, R.drawable.mino_worry, R.drawable.mino_panic, R.drawable.mino_happy, R.drawable.mino_proud};
        Bitmap b = Bitmap.createBitmap(faces.length * 200, 230, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.drawColor(0xFFF6F8FC);
        for (int i = 0; i < faces.length; i++) {
            android.graphics.drawable.Drawable x = context.getDrawable(faces[i]);
            x.setBounds(i * 200, 0, i * 200 + 198, 228);
            x.draw(c);
        }
        try (FileOutputStream out = new FileOutputStream("build/shots/faces.png")) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    @Test
    public void keepsTapWhileServerIsDown() throws Exception {
        signInAndSync();
        down = true;
        store.setDone("b", true);
        assertThrows(Api.HttpError.class, () -> SyncJob.sync(context));
        assertEquals("a0 b1+ c1 e0 d0+", order());
        down = false;
        SyncJob.sync(context);
        assertEquals("done", tasks.getJSONObject(2).getString("status"));
    }

    @Test
    public void doesNotOverwriteDroppedTask() throws Exception {
        signInAndSync();
        store.setDone("e", true);
        tasks.getJSONObject(4).put("status", "dropped");
        SyncJob.sync(context);
        assertEquals("dropped", tasks.getJSONObject(4).getString("status"));
    }

    @Test
    public void refreshesExpiredTokenAndSignsOutWhenRejected() throws Exception {
        signInAndSync();
        JSONObject old = new JSONObject().put("access_token", "x").put("refresh_token", "old").put("expires_at", 1);
        store.saveSession(old);
        SyncJob.sync(context);
        assertTrue(log.stream().anyMatch(l -> l.contains("grant_type=refresh_token") && l.contains("\"old\"")));
        store.saveSession(old);
        tokenStatus = 503;
        assertThrows(Api.HttpError.class, () -> SyncJob.sync(context));
        assertTrue(store.signedIn());
        tokenStatus = 400;
        assertThrows(Api.SignedOut.class, () -> SyncJob.sync(context));
        assertFalse(store.signedIn());
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-xhdpi")
    public void drawsLight() throws Exception {
        draw("signed-out", true, true, 340, 200);
        signInAndSync();
        View v = draw("wide", true, true, 340, 290);
        assertEquals("3", ((TextView) v.findViewById(R.id.streak)).getText().toString());
        assertEquals("1/5", ((TextView) v.findViewById(R.id.count)).getText().toString());
        assertEquals(5, ((ListView) v.findViewById(R.id.list)).getAdapter().getCount());
        draw("narrow", false, true, 160, 220);
        draw("short", true, false, 340, 130);
        draw("tiny", false, false, 150, 110);
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-night-xhdpi")
    public void drawsDark() throws Exception {
        signInAndSync();
        draw("dark", true, true, 340, 290);
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-xhdpi")
    public void drawsLoginScreen() throws Exception {
        MainActivity a = Robolectric.buildActivity(MainActivity.class).setup().get();
        View v = a.getWindow().getDecorView();
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        new File("build/shots").mkdirs();
        try (FileOutputStream out = new FileOutputStream("build/shots/login.png")) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    private static void shot(MainActivity a, String name) throws Exception {
        View v = a.getWindow().getDecorView();
        v.measure(MeasureSpec.makeMeasureSpec(v.getWidth(), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(v.getHeight(), MeasureSpec.EXACTLY));
        v.layout(0, 0, v.getWidth(), v.getHeight());
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        new File("build/shots").mkdirs();
        try (FileOutputStream out = new FileOutputStream("build/shots/" + name + ".png")) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    private static String message(MainActivity a) {
        return ((TextView) a.findViewById(R.id.message)).getText().toString();
    }

    private static void press(MainActivity a) throws Exception {
        View button = a.findViewById(R.id.login);
        button.performClick();
        for (int i = 0; i < 100 && !button.isEnabled(); i++) {
            Thread.sleep(50);
            org.robolectric.shadows.ShadowLooper.idleMainLooper();
        }
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-xhdpi")
    public void joinsFromFirstScreen() throws Exception {
        MainActivity a = Robolectric.buildActivity(MainActivity.class).setup().get();
        TextView email = a.findViewById(R.id.email);
        TextView password = a.findViewById(R.id.password);
        TextView login = a.findViewById(R.id.login);
        assertEquals("로그인", login.getText().toString());
        assertEquals("계정이 없으면 가입", ((TextView) a.findViewById(R.id.join)).getText().toString());
        shot(a, "login");
        a.findViewById(R.id.join).performClick();
        assertEquals("가입하기", login.getText().toString());
        shot(a, "join");

        email.setText("new@b.c");
        password.setText("12345");
        press(a);
        assertEquals("비밀번호는 6자 이상이어야 합니다.", message(a));
        assertTrue("짧은 비밀번호는 보내지 않음", log.isEmpty());

        password.setText("123456");
        String ok = joinBody;
        joinStatus = 422;
        joinBody = "{\"code\":422,\"error_code\":\"user_already_exists\",\"msg\":\"User already registered\"}";
        press(a);
        assertEquals("이미 가입된 이메일입니다. 로그인하세요.", message(a));
        assertFalse(store.signedIn());

        joinStatus = 200;
        joinBody = "{\"id\":\"x\",\"email\":\"new@b.c\"}";
        press(a);
        assertTrue(message(a).contains("메일의 링크"));
        assertFalse(store.signedIn());

        joinBody = ok;
        press(a);
        assertTrue(store.signedIn());
        assertTrue(message(a).startsWith("가입했습니다."));
        assertEquals(View.VISIBLE, a.findViewById(R.id.setup_box).getVisibility());
        assertTrue(log.stream().anyMatch(l -> l.startsWith("POST /auth/v1/signup") && l.contains("new@b.c")));
        shot(a, "joined");
    }
}
