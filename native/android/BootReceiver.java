package com.sakina.prayeralarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Re-registers the alarms after a reboot or an app update. */
public class BootReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    try {
      AlarmScheduler.rescheduleFromPrefs(context);
    } catch (Exception ignored) {
    }
    try {
      DhikrScheduler.schedule(context);
    } catch (Exception ignored) {
    }
    try {
      AdhkarBubbleScheduler.armNext(context);
    } catch (Exception ignored) {
    }
  }
}
