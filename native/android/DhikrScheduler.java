package com.sakina.prayeralarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.Calendar;
import java.util.Random;
import org.json.JSONArray;

/** Schedules the floating dhikr bubble (every N minutes) and keeps its settings. */
final class DhikrScheduler {
  static final String ACTION_DHIKR = "com.sakina.prayeralarm.DHIKR";
  private static final String PREFS = "sakina_dhikr";
  private static final int REQ = 7700;
  private static final Random RND = new Random();

  private DhikrScheduler() {}

  private static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  static void save(Context c, boolean enabled, int intervalMin, int durationSec, boolean quiet, JSONArray texts) {
    SharedPreferences.Editor e = prefs(c).edit();
    e.putBoolean("enabled", enabled);
    e.putInt("interval", Math.max(5, intervalMin));
    e.putInt("duration", Math.max(3, Math.min(8, durationSec)));
    e.putBoolean("quiet", quiet);
    if (texts != null && texts.length() > 0) e.putString("texts", texts.toString());
    e.apply();
  }

  static boolean isEnabled(Context c) {
    return prefs(c).getBoolean("enabled", false);
  }

  static int durationMs(Context c) {
    return prefs(c).getInt("duration", 6) * 1000;
  }

  static String pickText(Context c) {
    try {
      JSONArray a = new JSONArray(prefs(c).getString("texts", "[]"));
      if (a.length() > 0) return a.getString(RND.nextInt(a.length()));
    } catch (Exception ignored) {
    }
    return "الله أكبر";
  }

  /** No bubble at night (10 pm - 5 am) when quiet hours are on. */
  static boolean inQuietHours(Context c) {
    if (!prefs(c).getBoolean("quiet", true)) return false;
    int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
    return h >= 22 || h < 5;
  }

  private static PendingIntent pending(Context c) {
    Intent i = new Intent(c, DhikrReceiver.class);
    i.setAction(ACTION_DHIKR);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
    return PendingIntent.getBroadcast(c, REQ, i, flags);
  }

  static void cancel(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am != null) am.cancel(pending(c));
  }

  /** Arms the next bubble; does nothing if the feature is off. */
  static void schedule(Context c) {
    cancel(c);
    if (!isEnabled(c)) return;
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    long at = System.currentTimeMillis() + prefs(c).getInt("interval", 30) * 60000L;
    if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC, at, pending(c));
    else am.set(AlarmManager.RTC, at, pending(c));
  }
}
