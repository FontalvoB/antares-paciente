package com.coppadresd.app;

import android.database.ContentObserver;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MotionPreferences")
public class MotionPreferencesPlugin extends Plugin {
    private final ContentObserver observer = new ContentObserver(new Handler(Looper.getMainLooper())) {
        @Override
        public void onChange(boolean selfChange) {
            publishCurrent();
        }
    };

    @Override
    public void load() {
        getContext().getContentResolver().registerContentObserver(
            Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, observer
        );
    }

    private JSObject current() {
        float scale = Settings.Global.getFloat(
            getContext().getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        );
        JSObject result = new JSObject();
        result.put("reducedMotion", scale == 0f);
        return result;
    }

    @PluginMethod
    public void getCurrent(PluginCall call) {
        call.resolve(current());
    }

    private void publishCurrent() {
        execute(() -> notifyListeners("change", current()));
    }

    @Override
    protected void handleOnResume() {
        publishCurrent();
    }

    @Override
    protected void handleOnDestroy() {
        getContext().getContentResolver().unregisterContentObserver(observer);
    }
}
