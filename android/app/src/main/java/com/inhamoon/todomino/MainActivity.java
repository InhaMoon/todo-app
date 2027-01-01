package com.inhamoon.todomino;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.widget.EditText;
import android.widget.TextView;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import java.io.IOException;
import org.json.JSONException;

/** 로그인과 위젯 추가 화면. 준비가 끝난 뒤에는 바로 ToDomino 웹을 전체 화면으로 연다 */
public class MainActivity extends Activity {
    private static final String SETUP = "com.inhamoon.todomino.SETUP";
    private static final String LAUNCHED = "launched";
    private static final String JOINING = "joining";
    private static final int PASSWORD_MIN = 6;
    private static final int ASK = 1;
    /** 브라우저 연결을 기다리는 시간과, 띄운 뒤 웹이 보이기를 기다리는 시간 */
    static final long CONNECT_MS = 4_000;
    static final long LAUNCH_MS = 8_000;
    private static final Uri SITE = Uri.parse(BuildConfig.SITE);

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable stuck = this::onStuck;
    private CustomTabsServiceConnection connection;
    private CustomTabsSession session;
    private boolean visible;
    private int tries;
    /** 웹을 이미 띄웠는지. 돌아왔을 때 이 화면을 닫기 위해 기억한다 */
    private boolean launched;
    /** 로그인 대신 가입하는 중인지 */
    private boolean joining;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        launched = state != null && state.getBoolean(LAUNCHED);
        joining = state != null && state.getBoolean(JOINING);
        if (launched) {
            // 웹을 띄운 뒤 이 화면이 다시 만들어졌다. 웹을 닫고 돌아온 것이면 함께 닫고, 앱이 꺼졌던 것이면 웹을 다시 연다
            TodayWidget.refresh(this);
            if (getLastNonConfigurationInstance() != null) finish();
            else openSite();
            return;
        }
        boolean setup = SETUP.equals(getIntent().getAction());
        Remind.prepare(this);
        Remind.schedule(this);
        if (setup || !new Store(this).signedIn() || !TodayWidget.installed(this)) showForm();
        else if (!askNotify()) openSite();
    }

    /** 알림 허락을 처음 한 번만 묻는다. 물었으면 true */
    private boolean askNotify() {
        Store store = new Store(this);
        if (Remind.allowed(this) || store.askedNotify()) return false;
        store.setAskedNotify();
        requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK);
        return true;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        // 로그인과 위젯이 준비된 상태에서 물었으면 이어서 웹을 연다
        if (code == ASK && findViewById(R.id.root) == null && connection == null) openSite();
    }

    private void showForm() {
        setContentView(R.layout.main);
        View root = findViewById(R.id.root);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;
        });
        findViewById(R.id.login).setOnClickListener(v -> submit());
        findViewById(R.id.join).setOnClickListener(v -> {
            joining = !joining;
            showState(null);
        });
        findViewById(R.id.add).setOnClickListener(v -> addWidget());
        findViewById(R.id.open).setOnClickListener(v -> openSite());
        findViewById(R.id.notify).setOnClickListener(v -> startActivity(
                new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
        findViewById(R.id.logout).setOnClickListener(v -> signOut());
        showState(null);
    }

    private void showState(String message) {
        boolean in = new Store(this).signedIn();
        findViewById(R.id.login_box).setVisibility(in ? View.GONE : View.VISIBLE);
        findViewById(R.id.setup_box).setVisibility(in ? View.VISIBLE : View.GONE);
        TextView text = findViewById(R.id.message);
        text.setText(message != null ? message : in ? "로그인됨" : getString(joining ? R.string.join_hint : R.string.login_hint));
        ((TextView) findViewById(R.id.login)).setText(joining ? R.string.join : R.string.login);
        ((TextView) findViewById(R.id.join)).setText(joining ? R.string.to_login : R.string.to_join);
    }

    private void submit() {
        String email = ((EditText) findViewById(R.id.email)).getText().toString().trim();
        EditText password = findViewById(R.id.password);
        String secret = password.getText().toString();
        if (email.isEmpty() || secret.isEmpty()) {
            showState("이메일과 비밀번호를 입력하세요.");
            return;
        }
        boolean join = joining;
        if (join && secret.length() < PASSWORD_MIN) {
            showState("비밀번호는 6자 이상이어야 합니다.");
            return;
        }
        View button = findViewById(R.id.login);
        View other = findViewById(R.id.join);
        button.setEnabled(false);
        other.setEnabled(false);
        new Thread(() -> {
            String error = null;
            try {
                Api api = new Api(new Store(this));
                if (!join) api.signIn(email, secret);
                else if (!api.signUp(email, secret)) error = "가입했습니다. 메일의 링크를 누른 뒤 로그인하세요.";
            } catch (Api.HttpError e) {
                error = join ? joinError(e) : e.status == 400 ? "이메일 또는 비밀번호가 맞지 않습니다." : "로그인하지 못했습니다. (" + e.status + ")";
            } catch (IOException | JSONException e) {
                error = "서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.";
            }
            String result = error;
            runOnUiThread(() -> {
                button.setEnabled(true);
                other.setEnabled(true);
                if (result == null) {
                    password.setText("");
                    TodayWidget.refresh(this);
                    askNotify();
                    joining = false;
                }
                showState(result == null && join ? getString(R.string.joined) : result);
            });
        }).start();
    }

    private static String joinError(Api.HttpError e) {
        String body = String.valueOf(e.getMessage());
        if (body.contains("already")) return "이미 가입된 이메일입니다. 로그인하세요.";
        if (body.contains("weak_password")) return "더 어려운 비밀번호를 쓰세요.";
        if (body.contains("email_address_invalid") || body.contains("validate email")) return "이메일 주소를 확인하세요.";
        return "가입하지 못했습니다. (" + e.status + ")";
    }

    /** 못 보낸 변경을 보내고 나가므로 느린 연결에서는 시간이 걸린다 */
    private void signOut() {
        View button = findViewById(R.id.logout);
        button.setEnabled(false);
        showState("로그아웃하는 중…");
        new Thread(() -> {
            new Api(new Store(this)).signOut();
            TodayWidget.renderAll(this);
            runOnUiThread(() -> {
                button.setEnabled(true);
                // 기다리는 사이 웹을 열었으면 이 화면의 내용이 바뀌어 있다
                if (findViewById(R.id.root) != null) showState(null);
            });
        }).start();
    }

    private void addWidget() {
        AppWidgetManager manager = getSystemService(AppWidgetManager.class);
        boolean asked = manager.isRequestPinAppWidgetSupported()
                && manager.requestPinAppWidget(new ComponentName(this, TodayWidget.class), null, null);
        if (!asked) showState("홈 화면을 길게 눌러 위젯 목록에서 ToDomino를 추가하세요.");
    }

    /** 웹을 연다. 브라우저가 답하지 않으면 한 번 더 시도하고, 그래도 안 되면 일반 브라우저로 연다 */
    private void openSite() {
        tries = 0;
        showWaiting();
        connect();
    }

    private void showWaiting() {
        setContentView(R.layout.waiting);
        findViewById(R.id.again).setOnClickListener(v -> openSite());
    }

    private void connect() {
        disconnect();
        launched = false;
        session = null;
        String browser = CustomTabsClient.getPackageName(this, null);
        connection = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                if (connection != this || launched) return;
                client.warmup(0);
                session = client.newSession(new CustomTabsCallback() {
                    @Override
                    public void onNavigationEvent(int event, Bundle extras) {
                        // 웹 화면을 벗어나면 그동안 바꾼 내용을 위젯에 반영한다
                        if (event == TAB_HIDDEN) TodayWidget.refresh(MainActivity.this);
                    }
                });
                if (session == null) openInBrowser();
                else launch();
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {}
        };
        if (browser == null || !CustomTabsClient.bindCustomTabsService(this, browser, connection)) openInBrowser();
        else watch();
    }

    /** 화면이 보일 때만 띄운다. 가려진 동안 띄우면 안드로이드가 막아 빈 화면이 남는다 */
    private void launch() {
        if (!visible || launched || session == null) return;
        try {
            new TrustedWebActivityIntentBuilder(SITE).build(session).launchTrustedWebActivity(this);
            launched = true;
            watch();
        } catch (ActivityNotFoundException | SecurityException e) {
            openInBrowser();
        }
    }

    private void watch() {
        handler.removeCallbacks(stuck);
        if (visible) handler.postDelayed(stuck, launched ? LAUNCH_MS : CONNECT_MS);
    }

    /** 기다려도 이 화면이 그대로 보이면 웹이 뜨지 않은 것이다 */
    private void onStuck() {
        if (!visible || connection == null) return;
        if (launched) findViewById(R.id.again).setVisibility(View.VISIBLE);
        else if (tries++ == 0) connect();
        else openInBrowser();
    }

    private void disconnect() {
        handler.removeCallbacks(stuck);
        if (connection == null) return;
        try {
            unbindService(connection);
        } catch (IllegalArgumentException ignored) {
            // 연결되지 않은 상태
        }
        connection = null;
    }

    private void openInBrowser() {
        disconnect();
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, SITE));
            finish();
        } catch (ActivityNotFoundException e) {
            showForm();
            showState("인터넷 브라우저가 없습니다.");
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        if (connection == null || launched) return;
        if (session != null) launch();
        else watch();
    }

    @Override
    protected void onStop() {
        visible = false;
        handler.removeCallbacks(stuck);
        super.onStop();
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (!launched) return;
        TodayWidget.refresh(this);
        finish();
    }

    /** 화면 회전이나 어두운 모드 전환으로 다시 만들어지는 것을 앱이 꺼졌다 켜진 것과 구별한다 */
    @Override
    public Object onRetainNonConfigurationInstance() {
        return Boolean.TRUE;
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean(LAUNCHED, launched);
        out.putBoolean(JOINING, joining);
    }

    @Override
    protected void onDestroy() {
        disconnect();
        super.onDestroy();
    }
}
