package com.sakina.prayeralarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires at the start of the morning/evening adhkar period: shows the reminder bubble, then arms the next one. */
public class AdhkarBubbleReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    final Context app = context.getApplicationContext();
    String kind = null;
    try {
      kind = AdhkarBubbleScheduler.takeDue(app);
    } catch (Exception ignored) {
    }
    try {
      AdhkarBubbleScheduler.armNext(app); // always arm the next one
    } catch (Exception ignored) {
    }
    if (kind == null) return;
    try {
      AdhkarBubble.show(app, kind);
    } catch (Exception ignored) {
    }
  }
}
