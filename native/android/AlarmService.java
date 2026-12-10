package com.sakina.prayeralarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Plays the alarm sound with vibration and shows the full-screen alarm. */
public class AlarmService extends Service {
  static final String ACTION_STOP = "com.sakina.prayeralarm.STOP";
  static final String CHANNEL_ID = "sakina_alarm_v2";
  static final int NOTIF_ID = 7731;
  private static final long MAX_RING_MS = 150000L;

  private MediaPlayer player;
  private Vibrator vibrator;
  private PowerManager.WakeLock wakeLock;
  private AudioManager audio;
  private int savedVolume = -1;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Runnable timeout = new Runnable() {
    @Override
    public void run() {
      silence();
      try {
        stopForeground(false);
      } catch (Exception ignored) {
      }
      stopSelf();
    }
  };

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null && ACTION_STOP.equals(intent.getAction())) {
      handler.removeCallbacks(timeout);
      silence();
      stopForeground(true);
      stopSelf();
      return START_NOT_STICKY;
    }
    if (intent == null) {
      stopSelf();
      return START_NOT_STICKY;
    }

    String kind = intent.getStringExtra("kind");
    if (kind == null) kind = "first";
    boolean isFinal = "final".equals(kind);

    createChannel();

    Intent ui = new Intent(this, AlarmActivity.class);
    if (intent.getExtras() != null) ui.putExtras(intent.getExtras());
    ui.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent uiPi = PendingIntent.getActivity(this, isFinal ? 7002 : 7001, ui,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    Intent stop = new Intent(this, AlarmService.class);
    stop.setAction(ACTION_STOP);
    PendingIntent stopPi = PendingIntent.getService(this, 7003, stop,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    Notification.Builder b = Build.VERSION.SDK_INT >= 26
        ? new Notification.Builder(this, CHANNEL_ID)
        : new Notification.Builder(this);
    b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle(getString(isFinal ? R.string.sk_notif_title_final : R.string.sk_notif_title_first))
        .setContentText(getString(isFinal ? R.string.sk_notif_text_final : R.string.sk_notif_text_first))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(false)
        .setContentIntent(uiPi)
        .setFullScreenIntent(uiPi, true)
        .addAction(0, getString(R.string.sk_stop_sound), stopPi);
    if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_MAX);
    Notification n = b.build();

    try {
      if (Build.VERSION.SDK_INT >= 29) {
        startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
      } else {
        startForeground(NOTIF_ID, n);
      }
    } catch (Exception e) {
      NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm != null) nm.notify(NOTIF_ID, n);
    }

    silence();
    startRinging();

    // Try to open the alarm screen directly (the full-screen notification is the fallback).
    try {
      startActivity(ui);
    } catch (Exception ignored) {
    }

    handler.removeCallbacks(timeout);
    handler.postDelayed(timeout, MAX_RING_MS);
    return START_NOT_STICKY;
  }

  private void createChannel() {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL_ID, getString(R.string.sk_channel_name), NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription(getString(R.string.sk_channel_desc));
    ch.setSound(null, null);
    ch.enableVibration(false);
    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    nm.createNotificationChannel(ch);
  }

  private void startRinging() {
    audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    String level = AlarmScheduler.getVolume(this);
    try {
      int max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM);
      if (savedVolume < 0) savedVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM);
      float f = "low".equals(level) ? 0.4f : "mid".equals(level) ? 0.7f : 1.0f;
      audio.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, Math.round(max * f)), 0);
    } catch (Exception ignored) {
    }

    AudioAttributes attrs = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();

    int res = getResources().getIdentifier("fajr_alarm", "raw", getPackageName());
    try {
      if (res != 0) player = MediaPlayer.create(this, res, attrs, audio.generateAudioSessionId());
    } catch (Exception e) {
      player = null;
    }
    if (player == null) {
      try {
        player = new MediaPlayer();
        player.setAudioAttributes(attrs);
        player.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
        player.prepare();
      } catch (Exception e) {
        player = null;
      }
    }
    if (player != null) {
      try {
        player.setLooping(true);
        player.start();
      } catch (Exception ignored) {
      }
    }

    try {
      vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
      long[] pattern = {0, 800, 500, 800, 1200};
      if (vibrator != null) {
        if (Build.VERSION.SDK_INT >= 26) {
          vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs);
        } else {
          vibrator.vibrate(pattern, 0);
        }
      }
    } catch (Exception ignored) {
    }

    try {
      PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
      if (pm != null) {
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sakina:alarm");
        wakeLock.acquire(MAX_RING_MS + 10000L);
      }
    } catch (Exception ignored) {
    }
  }

  private void silence() {
    if (player != null) {
      try {
        player.stop();
      } catch (Exception ignored) {
      }
      try {
        player.release();
      } catch (Exception ignored) {
      }
      player = null;
    }
    if (vibrator != null) {
      try {
        vibrator.cancel();
      } catch (Exception ignored) {
      }
    }
    if (wakeLock != null) {
      try {
        if (wakeLock.isHeld()) wakeLock.release();
      } catch (Exception ignored) {
      }
      wakeLock = null;
    }
    if (savedVolume >= 0 && audio != null) {
      try {
        audio.setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0);
      } catch (Exception ignored) {
      }
      savedVolume = -1;
    }
  }

  @Override
  public void onDestroy() {
    handler.removeCallbacks(timeout);
    silence();
    super.onDestroy();
  }
}
