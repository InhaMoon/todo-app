package com.inhamoon.todomino;

import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** 다른 기기에서 바꾼 내용이 있다는 신호를 받아 위젯을 바로 새로 그린다. 신호에는 할 일 내용이 없다 */
public class Push extends FirebaseMessagingService {
    /** 주소를 요청한다. 결과는 onRegistered 로 온다 */
    static Runnable enroll = () -> FirebaseMessaging.getInstance().register();

    @Override
    public void onMessageReceived(RemoteMessage message) {
        try {
            SyncJob.sync(this);
        } catch (Api.SignedOut e) {
            // 위젯에 로그인 안내가 표시된다
        } catch (IOException | JSONException e) {
            SyncJob.request(this);
        }
        TodayWidget.renderAll(this);
    }

    @Override
    public void onRegistered(String address) {
        new Store(this).savePushAddress(address);
        SyncJob.request(this);
    }

    /** 이 기기의 주소를 서버에 한 번 등록한다. 실패하면 다음 동기화 때 다시 한다 */
    static void register(Store store, Api api) {
        String address = store.pushAddress();
        if (address != null && address.equals(store.pushSaved())) return;
        try {
            if (address == null) {
                enroll.run();
                return;
            }
            api.rpc("register_push", new JSONObject().put("p_token", address));
            store.savePushSaved(address);
        } catch (IOException | JSONException | RuntimeException ignored) {
            // 구글 서비스가 없는 기기에서는 30분마다 갱신한다
        }
    }
}
