package com.inhamoon.todomino;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 로그인 정보, 마지막으로 받은 데이터, 아직 서버에 보내지 못한 완료 표시 */
final class Store {
    private static final Object LOCK = new Object();
    private final SharedPreferences prefs;

    Store(Context context) {
        prefs = context.getApplicationContext().getSharedPreferences("todomino", Context.MODE_PRIVATE);
    }

    void saveSession(JSONObject s) throws JSONException {
        long expires = s.optLong("expires_at", System.currentTimeMillis() / 1000 + s.optLong("expires_in", 3600));
        prefs.edit()
                .putString("access", s.getString("access_token"))
                .putString("refresh", s.getString("refresh_token"))
                .putLong("expires", expires)
                .commit();
    }

    /** 새로 로그인했다. 로그인이 끊긴 뒤 다른 계정으로 들어온 것이면 이전 계정의 내용을 지운다 */
    void startSession(JSONObject s) throws JSONException {
        JSONObject user = s.optJSONObject("user");
        String id = user == null ? null : user.optString("id", null);
        synchronized (LOCK) {
            if (id != null && !id.equals(prefs.getString("user", null))) {
                prefs.edit().remove("data").remove("pending").remove("attends").putString("user", id).commit();
            }
        }
        saveSession(s);
    }

    boolean signedIn() {
        return refreshToken() != null;
    }

    String refreshToken() {
        return prefs.getString("refresh", null);
    }

    String accessToken() {
        return prefs.getString("access", null);
    }

    long expiresAt() {
        return prefs.getLong("expires", 0);
    }

    /** 이 기기의 푸시 주소. 로그아웃해도 그대로다 */
    String pushAddress() {
        return prefs.getString("push_address", null);
    }

    void savePushAddress(String address) {
        prefs.edit().putString("push_address", address).commit();
    }

    /** 지금 로그인한 사용자로 서버에 등록해 둔 주소 */
    String pushSaved() {
        return prefs.getString("push_saved", null);
    }

    void savePushSaved(String address) {
        prefs.edit().putString("push_saved", address).commit();
    }

    void endSession() {
        prefs.edit().remove("access").remove("refresh").remove("expires").remove("push_saved").commit();
    }

    void clear() {
        synchronized (LOCK) {
            String address = pushAddress();
            boolean asked = askedNotify();
            prefs.edit().clear().putString("push_address", address).putBoolean("asked_notify", asked).commit();
        }
    }

    private JSONObject json(String key) {
        try {
            return new JSONObject(prefs.getString(key, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    boolean loaded() {
        return prefs.contains("data");
    }

    int startHour() {
        return json("data").optInt("hour", 2);
    }

    LocalDate today() {
        return Today.date(System.currentTimeMillis(), startHour(), ZoneId.systemDefault());
    }

    /** overdue = 오늘보다 앞선 날에 남은 할 일의 id 목록 */
    void saveData(int hour, JSONArray checkins, JSONArray tasks, JSONArray overdue) throws JSONException {
        JSONObject data = new JSONObject().put("hour", hour).put("checkins", checkins).put("tasks", tasks).put("overdue", overdue);
        prefs.edit().putString("data", data.toString()).commit();
    }

    Set<String> checkins() {
        Set<String> out = new HashSet<>();
        JSONArray a = json("data").optJSONArray("checkins");
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optJSONObject(i).optString("date"));
        out.addAll(attends());
        return out;
    }

    /** 이 기기에서 인정했지만 아직 서버에 보내지 못한 출석 날짜 */
    Set<String> attends() {
        return new HashSet<>(prefs.getStringSet("attends", Set.of()));
    }

    /** 늦게 동기화되어 날짜가 바뀌어도 누른 날의 출석으로 남도록 날짜를 적어 둔다. 완료를 취소해도 지우지 않는다 */
    void addAttend(LocalDate date) {
        synchronized (LOCK) {
            if (checkins().contains(date.toString())) return;
            Set<String> dates = attends();
            dates.add(date.toString());
            prefs.edit().putStringSet("attends", dates).commit();
        }
    }

    /** 서버에 저장된 출석을 받아 둔 데이터로 옮긴다 */
    void settleAttend(String date) throws JSONException {
        synchronized (LOCK) {
            JSONObject data = json("data");
            JSONArray a = data.optJSONArray("checkins");
            if (a == null) data.put("checkins", a = new JSONArray());
            a.put(new JSONObject().put("date", date));
            Set<String> dates = attends();
            dates.remove(date);
            prefs.edit().putString("data", data.toString()).putStringSet("attends", dates).commit();
        }
    }

    /** 정리하지 않은 지난 할 일 수. 받은 뒤 날짜가 바뀌었으면 그날 끝내지 못한 것도 더한다 */
    int overdue() {
        String today = today().toString();
        JSONObject data = json("data");
        JSONObject pending = json("pending");
        JSONArray old = data.optJSONArray("overdue");
        int n = old == null ? 0 : old.length();
        JSONArray a = data.optJSONArray("tasks");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            JSONObject p = pending.optJSONObject(o.optString("id"));
            String status = p != null ? p.optString("status") : o.optString("status");
            if (today.compareTo(o.optString("scheduled_date")) > 0 && "todo".equals(status)) n++;
        }
        return n;
    }

    /** 알림 허락을 한 번 물었는지 */
    boolean askedNotify() {
        return prefs.getBoolean("asked_notify", false);
    }

    void setAskedNotify() {
        prefs.edit().putBoolean("asked_notify", true).commit();
    }

    /** 오늘 할 일. 아직 보내지 못한 완료 표시도 반영한다 */
    List<Today.Task> tasks() {
        String today = today().toString();
        JSONObject pending = json("pending");
        List<Today.Task> out = new ArrayList<>();
        JSONArray a = json("data").optJSONArray("tasks");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (!today.equals(o.optString("scheduled_date"))) continue;
            Today.Task t = new Today.Task();
            t.id = o.optString("id");
            t.title = o.optString("title");
            t.parent = o.isNull("parent_id") ? null : o.optString("parent_id");
            t.after = o.isNull("after_id") ? null : o.optString("after_id");
            t.created = o.optString("created_at");
            t.sort = o.optDouble("sort_order", 0);
            t.star = today.equals(o.optString("star_on"));
            JSONObject p = pending.optJSONObject(t.id);
            t.done = "done".equals(p != null ? p.optString("status") : o.optString("status"));
            out.add(t);
        }
        return out;
    }

    void setDone(String id, boolean done) {
        synchronized (LOCK) {
            try {
                JSONObject patch = new JSONObject()
                        .put("status", done ? "done" : "todo")
                        .put("completed_at", done ? Instant.now().toString() : JSONObject.NULL);
                prefs.edit().putString("pending", json("pending").put(id, patch).toString()).commit();
            } catch (JSONException e) {
                throw new IllegalStateException(e);
            }
        }
    }

    JSONObject pending() {
        return json("pending");
    }

    /** 서버에 저장된 변경을 받아 둔 데이터에 합친다. 그 사이 또 눌렀으면 새 변경은 남긴다 */
    void settle(String id, JSONObject sent) throws JSONException {
        synchronized (LOCK) {
            JSONObject data = json("data");
            JSONArray a = data.optJSONArray("tasks");
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                if (id.equals(o.optString("id"))) o.put("status", sent.getString("status"));
            }
            JSONObject pending = json("pending");
            JSONObject now = pending.optJSONObject(id);
            if (now != null && now.toString().equals(sent.toString())) pending.remove(id);
            prefs.edit().putString("data", data.toString()).putString("pending", pending.toString()).commit();
        }
    }
}
