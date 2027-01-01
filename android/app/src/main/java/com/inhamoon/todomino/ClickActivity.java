package com.inhamoon.todomino;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** 위젯에서 누른 것을 처리하고 바로 닫힌다: 완료 칸이면 완료 표시, 나머지는 앱 열기 */
public class ClickActivity extends Activity {
    static final String TASK = "task";
    static final String DONE = "done";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String id = getIntent().getStringExtra(TASK);
        if (id == null) {
            // 이미 열려 있으면 보던 화면 그대로 앞으로 가져온다
            Intent app = getPackageManager().getLaunchIntentForPackage(getPackageName());
            startActivity(app.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (new Store(this).signedIn()) {
            Store store = new Store(this);
            boolean done = getIntent().getBooleanExtra(DONE, true);
            store.setDone(id, done);
            if (done && Mood.earned(store.tasks(), store.overdue())) store.addAttend(store.today());
            TodayWidget.refresh(this);
        }
        finish();
    }
}
