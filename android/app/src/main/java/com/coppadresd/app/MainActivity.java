package com.coppadresd.app;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(MedicationLabelPlugin.class);
        registerPlugin(WellnessHealthPlugin.class);
        registerPlugin(MotionPreferencesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
