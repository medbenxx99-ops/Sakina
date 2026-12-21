package com.sakina.prayeralarm;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import org.json.JSONArray;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SakinaAlarm")
public class SakinaAlarmPlugin extends Plugin {

  @PluginMethod
  public void schedule(PluginCall call) {
    try {
      JSArray alarms = call.getArray("alarms");
      String volume = call.getString("volume", "high");
      Context c = getContext();
      AlarmScheduler.saveVolume(c, volume);
      AlarmScheduler.saveAdhanVolume(c, call.getString("adhanVolume", "mid"));
      AlarmScheduler.saveAdhanSound(c, call.getString("adhanSound", AlarmScheduler.getAdhanSound(c)));
      Boolean screen = call.getBoolean("adhanScreen", true);
      AlarmScheduler.saveAdhanScreen(c, screen == null || screen);
      if (alarms == null) alarms = new JSArray();
      AlarmScheduler.replaceAll(c, alarms);
      JSObject ret = new JSObject();
      ret.put("count", alarms.length());
      call.resolve(ret);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Lets the user pick an adhan audio file from the phone ("adhan" or "fajr" slot). */
  @PluginMethod
  public void pickAdhan(PluginCall call) {
    try {
      Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
      i.addCategory(Intent.CATEGORY_OPENABLE);
      i.setType("audio/*");
      startActivityForResult(call, i, "pickAdhanResult");
    } catch (Exception e) {
      call.reject("unreadable");
    }
  }

  @ActivityCallback
  private void pickAdhanResult(final PluginCall call, ActivityResult result) {
    if (call == null) return;
    Intent data = result.getData();
    if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
      call.reject("cancelled");
      return;
    }
    final Uri uri = data.getData();
    final String slot = CustomAdhan.cleanSlot(call.getString("slot", "adhan"));
    final Context c = getContext().getApplicationContext();
    new Thread(new Runnable() {
      @Override
      public void run() {
        try {
          CustomAdhan.Info info = CustomAdhan.save(c, uri, slot);
          JSObject r = new JSObject();
          r.put("name", info.name);
          r.put("size", info.size);
          r.put("durationMs", info.durationMs);
          call.resolve(r);
        } catch (CustomAdhan.Rejected e) {
          call.reject(e.code);
        } catch (Exception e) {
          call.reject("unreadable");
        }
      }
    }).start();
  }

  /** Which custom adhan files are saved (flat keys: adhanExists, adhanName, ... fajrExists, ...). */
  @PluginMethod
  public void customAdhanInfo(PluginCall call) {
    try {
      Context c = getContext();
      JSObject r = new JSObject();
      String[] slots = {CustomAdhan.SLOT_ADHAN, CustomAdhan.SLOT_FAJR};
      for (String s : slots) {
        CustomAdhan.Info i = CustomAdhan.info(c, s);
        r.put(s + "Exists", i != null);
        r.put(s + "Name", i == null ? "" : i.name);
        r.put(s + "Size", i == null ? 0 : i.size);
        r.put(s + "DurationMs", i == null ? 0 : i.durationMs);
      }
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  @PluginMethod
  public void deleteCustomAdhan(PluginCall call) {
    try {
      CustomAdhan.delete(getContext(), call.getString("slot", "adhan"));
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Opens a GitHub link (the APK download) in the external browser. */
  @PluginMethod
  public void openUrl(PluginCall call) {
    try {
      String url = call.getString("url");
      if (url == null || !url.startsWith("https://github.com/")) {
        call.reject("bad url");
        return;
      }
      Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getContext().startActivity(i);
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Stops the alarm or adhan sound that is playing. */
  @PluginMethod
  public void stopSound(PluginCall call) {
    try {
      Intent s = new Intent(getContext(), AlarmService.class);
      s.setAction(AlarmService.ACTION_STOP);
      getContext().startService(s);
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  @PluginMethod
  public void cancelAll(PluginCall call) {
    try {
      AlarmScheduler.cancelAll(getContext());
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  @PluginMethod
  public void test(PluginCall call) {
    try {
      String kind = call.getString("kind", "first");
      Integer seconds = call.getInt("seconds", 20);
      AlarmScheduler.saveVolume(getContext(), call.getString("volume", AlarmScheduler.getVolume(getContext())));
      AlarmScheduler.saveAdhanVolume(getContext(), call.getString("adhanVolume", AlarmScheduler.getAdhanVolume(getContext())));
      AlarmScheduler.saveAdhanSound(getContext(), call.getString("adhanSound", AlarmScheduler.getAdhanSound(getContext())));
      Boolean screen = call.getBoolean("adhanScreen", true);
      AlarmScheduler.saveAdhanScreen(getContext(), screen == null || screen);
      AlarmScheduler.test(getContext(), kind, seconds == null ? 20 : seconds, call.getString("label", ""), call.getString("sound", ""));
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Android 14+: the user may need to allow full-screen alarms. Opens the setting if not allowed. */
  @PluginMethod
  public void ensureFullScreen(PluginCall call) {
    JSObject ret = new JSObject();
    boolean allowed = true;
    try {
      Context c = getContext();
      if (Build.VERSION.SDK_INT >= 34) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        allowed = nm.canUseFullScreenIntent();
        if (!allowed && call.getBoolean("open", false)) {
          Intent i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + c.getPackageName()));
          i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          c.startActivity(i);
        }
      }
    } catch (Exception ignored) {
    }
    ret.put("allowed", allowed);
    call.resolve(ret);
  }

  /** Morning/evening adhkar reminder bubble: stores the reminder times and arms the next one. */
  @PluginMethod
  public void adhkarBubbleSchedule(PluginCall call) {
    try {
      Context c = getContext();
      JSArray items = call.getArray("items");
      if (items == null) items = new JSArray();
      AdhkarBubbleScheduler.replaceAll(c, items);
      JSObject ret = new JSObject();
      ret.put("count", items.length());
      ret.put("allowed", DhikrReceiver.canOverlay(c));
      call.resolve(ret);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Shows the adhkar reminder bubble right now ("morning" or "evening"), so the user can try it. */
  @PluginMethod
  public void adhkarBubbleTest(PluginCall call) {
    try {
      Context c = getContext();
      JSObject r = new JSObject();
      if (!DhikrReceiver.canOverlay(c)) {
        r.put("allowed", false);
        call.resolve(r);
        return;
      }
      String kind = "evening".equals(call.getString("kind", "morning")) ? "evening" : "morning";
      AdhkarBubble.show(c.getApplicationContext(), kind);
      r.put("allowed", true);
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** The adhkar tab ("morning"/"evening") to open because the user tapped the bubble; empty if none. */
  @PluginMethod
  public void takePendingTab(PluginCall call) {
    try {
      JSObject r = new JSObject();
      r.put("tab", AdhkarBubbleScheduler.takePendingTab(getContext()));
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Floating dhikr bubble: saves the settings and (re)arms or cancels the repeating alarm. */
  @PluginMethod
  public void dhikrConfigure(PluginCall call) {
    try {
      Context c = getContext();
      Boolean en = call.getBoolean("enabled", false);
      Integer interval = call.getInt("intervalMin", 30);
      Integer duration = call.getInt("durationSec", 6);
      Boolean quiet = call.getBoolean("quiet", true);
      JSArray texts = call.getArray("texts");
      DhikrScheduler.save(c, en != null && en, interval == null ? 30 : interval,
          duration == null ? 6 : duration, quiet == null || quiet, texts == null ? new JSONArray() : texts);
      DhikrScheduler.schedule(c);
      JSObject ret = new JSObject();
      ret.put("allowed", DhikrReceiver.canOverlay(c));
      call.resolve(ret);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  /** Reports (and optionally opens the setting for) "display over other apps". */
  @PluginMethod
  public void dhikrPermission(PluginCall call) {
    JSObject ret = new JSObject();
    boolean allowed = true;
    try {
      Context c = getContext();
      allowed = DhikrReceiver.canOverlay(c);
      if (!allowed && call.getBoolean("open", false)) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
      }
    } catch (Exception ignored) {
    }
    ret.put("allowed", allowed);
    call.resolve(ret);
  }

  /** Shows one bubble right now, so the user can see how it looks. */
  @PluginMethod
  public void dhikrTest(PluginCall call) {
    try {
      Context c = getContext();
      if (!DhikrReceiver.canOverlay(c)) {
        JSObject r = new JSObject();
        r.put("allowed", false);
        call.resolve(r);
        return;
      }
      String text = call.getString("text", "الله أكبر");
      Integer sec = call.getInt("durationSec", 6);
      DhikrOverlay.show(c.getApplicationContext(), text, (sec == null ? 6 : sec) * 1000, null);
      JSObject r = new JSObject();
      r.put("allowed", true);
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }
}
