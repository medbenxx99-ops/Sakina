package com.sakina.prayeralarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Schedules and persists the Fajr alarms (AlarmManager.setAlarmClock). */
final class AlarmScheduler {
  static final String ACTION_ALARM = "com.sakina.prayeralarm.ALARM";
  private static final String PREFS = "sakina_alarms";
  private static final long SNOOZE_ID_OFFSET = 200000000L;

  private AlarmScheduler() {}

  private static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  static void saveVolume(Context c, String v) {
    prefs(c).edit().putString("volume", v == null ? "high" : v).apply();
  }

  static String getVolume(Context c) {
    return prefs(c).getString("volume", "high");
  }

  static void saveAdhanVolume(Context c, String v) {
    prefs(c).edit().putString("adhanVolume", v == null ? "mid" : v).apply();
  }

  static String getAdhanVolume(Context c) {
    return prefs(c).getString("adhanVolume", "mid");
  }

  /** Name of the adhan file in res/raw (letters, digits, underscore only). */
  static void saveAdhanSound(Context c, String v) {
    String s = (v != null && v.matches("[a-z0-9_]{1,40}") && !"adhan_fajr".equals(v)) ? v : "adhan";
    prefs(c).edit().putString("adhanSound", s).apply();
  }

  static String getAdhanSound(Context c) {
    String s = prefs(c).getString("adhanSound", "adhan");
    return "adhan_fajr".equals(s) ? "adhan" : s; // أذان الفجر للفجر فقط
  }

  static void saveAdhanScreen(Context c, boolean on) {
    prefs(c).edit().putBoolean("adhanScreen", on).apply();
  }

  static boolean getAdhanScreen(Context c) {
    return prefs(c).getBoolean("adhanScreen", true);
  }

  private static JSONArray load(Context c) {
    try {
      return new JSONArray(prefs(c).getString("list", "[]"));
    } catch (JSONException e) {
      return new JSONArray();
    }
  }

  private static void store(Context c, JSONArray a) {
    prefs(c).edit().putString("list", a.toString()).apply();
  }

  /** Replace all scheduled alarms. A pending snooze is kept. */
  static void replaceAll(Context c, JSONArray fresh) {
    long now = System.currentTimeMillis();
    JSONArray old = load(c);
    JSONArray keep = new JSONArray();
    for (int i = 0; i < old.length(); i++) {
      JSONObject o = old.optJSONObject(i);
      if (o == null) continue;
      if ("snooze".equals(o.optString("kind")) && o.optLong("at") > now) {
        keep.put(o);
      } else {
        cancel(c, o.optInt("id"));
      }
    }
    JSONArray result = new JSONArray();
    for (int i = 0; i < fresh.length(); i++) {
      JSONObject o = fresh.optJSONObject(i);
      if (o == null || o.optLong("at") <= now) continue;
      result.put(o);
      set(c, o);
    }
    for (int i = 0; i < keep.length(); i++) result.put(keep.optJSONObject(i));
    store(c, result);
  }

  static void cancelAll(Context c) {
    JSONArray old = load(c);
    for (int i = 0; i < old.length(); i++) {
      JSONObject o = old.optJSONObject(i);
      if (o != null) cancel(c, o.optInt("id"));
    }
    store(c, new JSONArray());
  }

  /** Re-register persisted alarms (after reboot or app update). */
  static void rescheduleFromPrefs(Context c) {
    long now = System.currentTimeMillis();
    JSONArray old = load(c);
    JSONArray result = new JSONArray();
    for (int i = 0; i < old.length(); i++) {
      JSONObject o = old.optJSONObject(i);
      if (o == null || o.optLong("at") <= now) continue;
      result.put(o);
      set(c, o);
    }
    store(c, result);
  }

  /** Snooze: ring again at the given time (kept across reboot). */
  static void addSnooze(Context c, int baseId, long at, long finalAt, long adhanAt) {
    try {
      JSONObject o = new JSONObject();
      o.put("id", (int) (SNOOZE_ID_OFFSET + (baseId % 100000000)));
      o.put("at", at);
      o.put("kind", "snooze");
      o.put("finalAt", finalAt);
      o.put("adhanAt", adhanAt);
      set(c, o);
      JSONArray list = load(c);
      list.put(o);
      store(c, list);
    } catch (JSONException ignored) {
    }
  }

  /** One-off test alarm (not persisted). */
  static void test(Context c, String kind, int seconds, String label, String sound) {
    try {
      long at = System.currentTimeMillis() + seconds * 1000L;
      boolean isFinal = "final".equals(kind);
      boolean isAdhan = "adhan".equals(kind);
      JSONObject o = new JSONObject();
      o.put("id", isAdhan ? 3 : (isFinal ? 2 : 1));
      o.put("at", at);
      o.put("kind", isAdhan ? "adhan" : (isFinal ? "final" : "first"));
      o.put("label", label == null ? "" : label);
      o.put("sound", sound == null ? "" : sound);
      o.put("finalAt", isFinal ? at : at + 10 * 60 * 1000L);
      o.put("adhanAt", isFinal ? at : at + 10 * 60 * 1000L);
      set(c, o);
    } catch (JSONException ignored) {
    }
  }

  private static PendingIntent pendingFor(Context c, JSONObject o, int flags) {
    Intent i = new Intent(c, AlarmReceiver.class);
    i.setAction(ACTION_ALARM);
    if (o != null) {
      i.putExtra("id", o.optInt("id"));
      i.putExtra("kind", o.optString("kind", "first"));
      i.putExtra("label", o.optString("label", ""));
      i.putExtra("sound", o.optString("sound", ""));
      i.putExtra("finalAt", o.optLong("finalAt", 0));
      i.putExtra("adhanAt", o.optLong("adhanAt", 0));
    }
    return PendingIntent.getBroadcast(c, o != null ? o.optInt("id") : 0, i, flags);
  }

  static void set(Context c, JSONObject o) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    long at = o.optLong("at");
    PendingIntent pi = pendingFor(c, o, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Intent show = new Intent(c, MainActivity.class);
    PendingIntent showPi = PendingIntent.getActivity(c, 0, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    boolean adhan = "adhan".equals(o.optString("kind"));
    try {
      if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
        am.set(AlarmManager.RTC_WAKEUP, at, pi);
      } else if (adhan) {
        // الأذان: منبه دقيق بدون أيقونة "منبه" في شريط الحالة
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
      } else {
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi), pi);
      }
    } catch (SecurityException e) {
      am.set(AlarmManager.RTC_WAKEUP, at, pi);
    }
  }

  private static void cancel(Context c, int id) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    try {
      JSONObject o = new JSONObject();
      o.put("id", id);
      PendingIntent pi = pendingFor(c, o, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
      if (pi != null) {
        am.cancel(pi);
        pi.cancel();
      }
    } catch (JSONException ignored) {
    }
  }
}
