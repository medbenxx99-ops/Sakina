package com.sakina.prayeralarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

/** Fires every N minutes: shows the floating dhikr bubble, then arms the next one. */
public class DhikrReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    final Context app = context.getApplicationContext();
    DhikrScheduler.schedule(app); // always arm the next one first
    if (!DhikrScheduler.isEnabled(app) || DhikrScheduler.inQuietHours(app)) return;
    try {
      PowerManager pm = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
      if (pm != null && !pm.isInteractive()) return; // screen off: nobody would see it
    } catch (Exception ignored) {
    }
    String text = DhikrScheduler.pickText(app);
    int ms = DhikrScheduler.durationMs(app);
    if (canOverlay(app)) {
      final PendingResult pr = goAsync();
      DhikrOverlay.show(app, text, ms, new Runnable() {
        @Override
        public void run() {
          try {
            pr.finish();
          } catch (Exception ignored) {
          }
        }
      });
    } else {
      notifyFallback(app, text, ms);
    }
  }

  static boolean canOverlay(Context c) {
    return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c);
  }

  /** Without the "draw over other apps" permission, a quiet notification is shown instead. */
  private static void notifyFallback(Context c, String text, int ms) {
    try {
      NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;
      Notification.Builder b;
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel("sakina_dhikr_v1", "الأذكار", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("أذكار قصيرة تظهر على فترات");
        nm.createNotificationChannel(ch);
        b = new Notification.Builder(c, "sakina_dhikr_v1");
        b.setTimeoutAfter(ms);
      } else {
        b = new Notification.Builder(c);
      }
      b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(text).setAutoCancel(true);
      nm.notify(7701, b.build());
    } catch (Exception ignored) {
    }
  }
}
