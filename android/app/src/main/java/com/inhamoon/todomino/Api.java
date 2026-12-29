package com.inhamoon.todomino;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Supabase REST 호출. 본인 데이터만 읽고 쓰도록 서버의 행 단위 권한이 막는다 */
final class Api {
    static final class HttpError extends IOException {
        final int status;

        HttpError(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    static final class SignedOut extends IOException {}

    static String base = BuildConfig.SUPABASE_URL;

    private final Store store;

    Api(Store store) {
        this.store = store;
    }

    void signIn(String email, String password) throws IOException, JSONException {
        JSONObject body = new JSONObject().put("email", email).put("password", password);
        store.saveSession(new JSONObject(call("POST", "/auth/v1/token?grant_type=password", null, body)));
    }

    /** 가입하고 바로 로그인한다. 메일 확인이 켜져 있어 아직 로그인되지 않았으면 false */
    boolean signUp(String email, String password) throws IOException, JSONException {
        JSONObject body = new JSONObject().put("email", email).put("password", password);
        JSONObject session = new JSONObject(call("POST", "/auth/v1/signup", null, body));
        if (!session.has("access_token")) return false;
        store.saveSession(session);
        return true;
    }

    void signOut() {
        try {
            String push = store.pushSaved();
            if (push != null) rpc("unregister_push", new JSONObject().put("p_token", push));
            call("POST", "/auth/v1/logout?scope=local", token(), new JSONObject());
        } catch (IOException | JSONException ignored) {
            // 서버에 닿지 않아도 이 기기에서는 로그아웃한다
        }
        store.clear();
    }

    JSONArray get(String path) throws IOException, JSONException {
        return new JSONArray(call("GET", "/rest/v1/" + path, token(), null));
    }

    void patch(String path, JSONObject body) throws IOException, JSONException {
        call("PATCH", "/rest/v1/" + path, token(), body);
    }

    void rpc(String name, JSONObject args) throws IOException, JSONException {
        call("POST", "/rest/v1/rpc/" + name, token(), args);
    }

    private String token() throws IOException, JSONException {
        String refresh = store.refreshToken();
        if (refresh == null) throw new SignedOut();
        if (store.expiresAt() - 60 > System.currentTimeMillis() / 1000) return store.accessToken();
        try {
            JSONObject body = new JSONObject().put("refresh_token", refresh);
            store.saveSession(new JSONObject(call("POST", "/auth/v1/token?grant_type=refresh_token", null, body)));
        } catch (HttpError e) {
            if (e.status < 400 || e.status >= 500 || e.status == 429) throw e;
            store.endSession();
            throw new SignedOut();
        }
        return store.accessToken();
    }

    private String call(String method, String path, String token, JSONObject body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            c.setRequestMethod(method);
            c.setConnectTimeout(10_000);
            c.setReadTimeout(15_000);
            c.setRequestProperty("apikey", BuildConfig.SUPABASE_KEY);
            if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.getOutputStream().write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = c.getResponseCode();
            String text = read(status < 400 ? c.getInputStream() : c.getErrorStream());
            if (status >= 400) throw new HttpError(status, text);
            return text;
        } finally {
            c.disconnect();
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            in.transferTo(out);
            return out.toString(StandardCharsets.UTF_8);
        }
    }
}
