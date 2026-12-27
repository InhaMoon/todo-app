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
    private boolean down;
    private int enrolled;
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
            String out = "[]";
            try {
                if (path.startsWith("/auth/v1/token")) {
                    status = tokenStatus;
                    out = new JSONObject().put("access_token", "A" + log.size()).put("refresh_token", "R" + log.size()).put("expires_in", 3600).toString();
                } else if (!down && x.getMethod().equals("PATCH")) {
                    for (int i = 0; i < tasks.length(); i++) {
                        JSONObject t = tasks.getJSONObject(i);
                        if (path.contains("id=eq." + t.getString("id") + "&status=eq." + t.getString("status"))) t.put("status", new JSONObject(body).getString("status"));
                    }
                    out = "";
                } else if (path.contains("user_settings")) out = "[{\"day_start_hour\":2}]";
                else if (path.contains("checkins")) {
                    JSONArray a = new JSONArray();
                    for (int i = 0; i < 3; i++) a.put(new JSONObject().put("date", today.minusDays(i).toString()));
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

    private View draw(String name, boolean wide, int w, int h) throws Exception {
        float d = context.getResources().getDisplayMetrics().density;
        FrameLayout parent = new AppWidgetHostView(context);
        View v = TodayWidget.view(context, wide).apply(context, parent);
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
        draw("signed-out", true, 340, 200);
        signInAndSync();
        View v = draw("wide", true, 340, 290);
        assertEquals("3일", ((TextView) v.findViewById(R.id.streak)).getText().toString());
        assertEquals("1/5", ((TextView) v.findViewById(R.id.count)).getText().toString());
        assertEquals(5, ((ListView) v.findViewById(R.id.list)).getAdapter().getCount());
        draw("narrow", false, 160, 200);
    }

    @Test
    @Config(qualifiers = "ko-w411dp-h891dp-night-xhdpi")
    public void drawsDark() throws Exception {
        signInAndSync();
        draw("dark", true, 340, 290);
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
}
