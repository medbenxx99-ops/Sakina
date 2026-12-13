package com.sakina.prayeralarm;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(SakinaAlarmPlugin.class);
    super.onCreate(savedInstanceState);
    AdhkarBubbleScheduler.capture(this, getIntent()); // opened from the adhkar bubble / notification
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    AdhkarBubbleScheduler.capture(this, intent);
  }
}
