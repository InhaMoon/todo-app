package com.inhamoon.todomino;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import java.io.IOException;
import java.time.LocalDate;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 완료 표시를 서버에 보내고 최신 데이터를 받는다. 오프라인이면 연결된 뒤에 실행된다 */
public class SyncJob extends JobService {
    private static final int ID = 1;
    /** 동기화와 로그아웃은 한 번에 하나만 한다 */
    static final Object LOCK = new Object();

    static void request(Context context) {
        if (!new Store(context).signedIn()) return;
        JobInfo job = new JobInfo.Builder(ID, new ComponentName(context, SyncJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setExpedited(true)
                .build();
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS) return;
        // 빠른 실행 한도를 다 쓴 경우
        scheduler.schedule(new JobInfo.Builder(ID, new ComponentName(context, SyncJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            boolean retry = false;
            try {
                sync(this);
            } catch (Api.SignedOut e) {
                // 위젯에 로그인 안내가 표시된다
            } catch (IOException | JSONException e) {
                retry = true;
            }
            TodayWidget.renderAll(this);
            jobFinished(params, retry);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    static void sync(Context context) throws IOException, JSONException {
        synchronized (LOCK) {
            Store store = new Store(context);
            Api api = new Api(store);
            send(store, api);
            JSONArray settings = api.get("user_settings?select=day_start_hour");
            int hour = settings.length() > 0 ? settings.getJSONObject(0).getInt("day_start_hour") : 2;
            JSONArray checkins = api.getAll("checkins?select=date&order=date.desc");
            LocalDate today = Today.date(System.currentTimeMillis(), hour, java.time.ZoneId.systemDefault());
            JSONArray tasks = api.get("tasks?select=id,title,status,scheduled_date,parent_id,after_id,sort_order,created_at,star_on"
                    + "&scale=eq.day&status=in.(todo,done)&scheduled_date=in.(" + today + "," + today.plusDays(1) + ")");
            JSONArray overdue = api.get("tasks?select=id&scale=eq.day&status=eq.todo&scheduled_date=lt." + today + "&limit=1000");
            store.saveData(hour, checkins, tasks, overdue);
            Push.register(store, api);
        }
    }

    /** 아직 보내지 못한 완료 표시와 출석을 보낸다. LOCK 을 잡고 부른다 */
    static void send(Store store, Api api) throws IOException, JSONException {
        JSONObject pending = store.pending();
        for (Iterator<String> it = pending.keys(); it.hasNext(); ) {
            String id = it.next();
            JSONObject patch = pending.getJSONObject(id);
            // 그 사이 앱에서 포기하거나 바꾼 할 일은 덮어쓰지 않는다
            String from = "done".equals(patch.getString("status")) ? "todo" : "done";
            api.patch("tasks?id=eq." + id + "&status=eq." + from, patch);
            store.settle(id, patch);
        }
        for (String date : store.attends()) {
            api.checkIn(date);
            store.settleAttend(date);
        }
    }
}
