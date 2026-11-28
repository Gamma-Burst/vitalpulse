package com.maisonmercier.vitalpulse;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CompanionWatchPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
