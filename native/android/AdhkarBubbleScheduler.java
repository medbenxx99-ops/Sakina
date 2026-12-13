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

/**
 * Keeps the times of the morning/evening adhkar reminder bubble and arms the next one.
 * Only ONE alarm is armed at a time: when it fires, the next one is armed.
 */
final class AdhkarBubbleScheduler {
  static final String ACTION = "com.sakina.prayeralarm.ADHKAR_BUBBLE";
  static final String EXTRA_TAB = "sakinaAdhkarTab";
  private static final String PREFS = "sakina_adhkar_bubble";
  private static final int REQ = 7710;
  /** A reminder missed by less than this (e.g. phone was off) is still shown; older ones are dropped. */
  private static final long LATE_MS = 15 * 60 * 1000L;

  private AdhkarBubbleScheduler() {}

  private static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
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

  private static PendingIntent pending(Context c) {
    Intent i = new Intent(c, AdhkarBubbleReceiver.class);
    i.setAction(ACTION);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
    return PendingIntent.getBroadcast(c, REQ, i, flags);
  }

  /** Replaces the whole list with the given reminders ({at: millis, kind: "morning"|"evening"}). */
  static void replaceAll(Context c, JSONArray fresh) {
    long now = System.currentTimeMillis();
    JSONArray keep = new JSONArray();
    for (int i = 0; i < fresh.length(); i++) {
      JSONObject o = fresh.optJSONObject(i);
      if (o == null) continue;
      String kind = o.optString("kind");
      if (!"morning".equals(kind) && !"evening".equals(kind)) continue;
      if (o.optLong("at") <= now) continue;
      keep.put(o);
    }
    store(c, keep);
    armNext(c);
  }

  /** Arms the alarm for the earliest reminder (or cancels it when the list is empty). */
  static void armNext(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    PendingIntent pi = pending(c);
    am.cancel(pi);
    long now = System.currentTimeMillis();
    JSONArray list = load(c);
    long next = Long.MAX_VALUE;
    for (int i = 0; i < list.length(); i++) {
      JSONObject o = list.optJSONObject(i);
      if (o == null) continue;
      long at = o.optLong("at");
      if (at > now - LATE_MS && at < next) next = at;
    }
    if (next == Long.MAX_VALUE) return;
    long trigger = Math.max(next, now + 1500L);
    try {
      if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pi);
      else am.setExact(AlarmManager.RTC_WAKEUP, trigger, pi);
    } catch (SecurityException e) {
      if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pi);
      else am.set(AlarmManager.RTC_WAKEUP, trigger, pi);
    }
  }

  /**
   * Removes every reminder that is due now (or was missed by less than LATE_MS)
   * and returns the kind to show, or null when there is nothing to show.
   */
  static String takeDue(Context c) {
    long now = System.currentTimeMillis();
    JSONArray list = load(c);
    JSONArray rest = new JSONArray();
    String kind = null;
    long best = 0;
    for (int i = 0; i < list.length(); i++) {
      JSONObject o = list.optJSONObject(i);
      if (o == null) continue;
      long at = o.optLong("at");
      if (at <= now + 60000L) {
        if (at > now - LATE_MS && at >= best) {
          best = at;
          kind = o.optString("kind");
        }
      } else {
        rest.put(o);
      }
    }
    store(c, rest);
    return kind;
  }

  /** The adhkar tab the user asked to open by tapping the bubble (read once by the web side). */
  static void setPendingTab(Context c, String tab) {
    prefs(c).edit().putString("tab", tab == null ? "" : tab).apply();
  }

  static String takePendingTab(Context c) {
    String t = prefs(c).getString("tab", "");
    if (t != null && t.length() > 0) prefs(c).edit().remove("tab").apply();
    return t == null ? "" : t;
  }

  /** Called by MainActivity: remembers the tab when the app was opened from the bubble or its notification. */
  static void capture(Context c, Intent i) {
    if (i == null) return;
    String t = i.getStringExtra(EXTRA_TAB);
    if ("morning".equals(t) || "evening".equals(t)) {
      setPendingTab(c, t);
      i.removeExtra(EXTRA_TAB);
    }
  }
}
