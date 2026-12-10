package com.sakina.prayeralarm;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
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
      Boolean screen = call.getBoolean("adhanScreen", true);
      AlarmScheduler.saveAdhanScreen(getContext(), screen == null || screen);
      AlarmScheduler.test(getContext(), kind, seconds == null ? 20 : seconds, call.getString("label", ""));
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
}
