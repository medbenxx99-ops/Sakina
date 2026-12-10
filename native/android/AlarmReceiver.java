package com.sakina.prayeralarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    Intent service = new Intent(context, AlarmService.class);
    if (intent.getExtras() != null) service.putExtras(intent.getExtras());
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        context.startForegroundService(service);
      } else {
        context.startService(service);
      }
    } catch (Exception e) {
      // Fallback: try to show the alarm screen directly (not for the adhan).
      if ("adhan".equals(intent.getStringExtra("kind"))) return;
      try {
        Intent ui = new Intent(context, AlarmActivity.class);
        if (intent.getExtras() != null) ui.putExtras(intent.getExtras());
        ui.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(ui);
      } catch (Exception ignored) {
      }
    }
  }
}
