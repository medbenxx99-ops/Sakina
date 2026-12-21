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
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Plays the Fajr alarm (sound + vibration + full-screen) or the adhan (sound + notification). */
public class AlarmService extends Service {
  static final String ACTION_STOP = "com.sakina.prayeralarm.STOP";
  static final String CHANNEL_ID = "sakina_alarm_v2";
  static final String ADHAN_CHANNEL_ID = "sakina_adhan_v2";
  static final int NOTIF_ID = 7731;
  private static final long MAX_RING_MS = 150000L;
  private static final long MAX_ADHAN_MS = 8 * 60 * 1000L;
  /** The adhan fades in over this long so it never blasts into someone's ear. */
  private static final long ADHAN_FADE_MS = 4000L;
  private static final float ADHAN_START_VOL = 0.08f;
  /** How often the adhan checks (and fades in) while it plays. */
  private static final long ADHAN_WATCH_MS = 200L;
  /** When the user is on a call: how long the silent notification stays up before the service ends. */
  private static final long IN_CALL_NOTICE_MS = 10000L;
  /** Adhan file (res/raw) for the alarm being played; empty = the saved choice. */
  private String adhanSoundName = "";
  private long adhanStartedAt = 0L;

  private MediaPlayer player;
  private Vibrator vibrator;
  private PowerManager.WakeLock wakeLock;
  private AudioManager audio;
  private int savedVolume = -1;
  private final Handler handler = new Handler(Looper.getMainLooper());
  /**
   * While the adhan or the Fajr alarm plays: fades the volume in, and stops it at once if a
   * call starts (an incoming call ringing, or the user picking up) so it never plays in their ear.
   */
  private final Runnable soundWatch = new Runnable() {
    @Override
    public void run() {
      if (player == null) return;
      if (isCallActive()) {
        handler.removeCallbacks(timeout);
        silence();
        closeAlarmScreen();
        stopForeground(true);
        stopSelf();
        return;
      }
      long elapsed = SystemClock.elapsedRealtime() - adhanStartedAt;
      float f = elapsed >= ADHAN_FADE_MS
          ? 1f
          : ADHAN_START_VOL + (1f - ADHAN_START_VOL) * (elapsed / (float) ADHAN_FADE_MS);
      try {
        player.setVolume(f, f);
      } catch (Exception ignored) {
      }
      handler.postDelayed(this, elapsed >= ADHAN_FADE_MS ? 500L : ADHAN_WATCH_MS);
    }
  };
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
      closeAdhanScreen();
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
    String snd = intent.getStringExtra("sound");
    adhanSoundName = snd == null ? "" : snd;
    boolean isAdhan = "adhan".equals(kind);
    boolean isFinal = "final".equals(kind);
    // On a call (or a call is ringing): no sound, no full screen; just a quiet notification.
    // Applies to the adhan and to the Fajr wake-up alarm alike.
    boolean inCall = isCallActive();

    createChannels();

    Intent stop = new Intent(this, AlarmService.class);
    stop.setAction(ACTION_STOP);
    PendingIntent stopPi = PendingIntent.getService(this, 7003, stop,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    Intent ui;
    PendingIntent uiPi;
    Notification.Builder b;
    if (isAdhan) {
      // The adhan: notification + (optionally) the full-screen Quba screen.
      ui = new Intent(this, AlarmActivity.class);
      if (intent.getExtras() != null) ui.putExtras(intent.getExtras());
      ui.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      uiPi = PendingIntent.getActivity(this, 7004, ui,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      String label = intent.getStringExtra("label");
      if (label == null) label = "";
      b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(this, ADHAN_CHANNEL_ID)
          : new Notification.Builder(this);
      b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle(getString(R.string.sk_adhan_title, label))
          .setContentText(getString(inCall ? R.string.sk_adhan_in_call : R.string.sk_adhan_text))
          .setCategory(Notification.CATEGORY_ALARM)
          .setVisibility(Notification.VISIBILITY_PUBLIC)
          .setContentIntent(uiPi);
      if (inCall) {
        // Nothing is playing, so the notification can be dismissed freely.
        b.setOngoing(false).setAutoCancel(true);
      } else {
        b.setOngoing(true).addAction(0, getString(R.string.sk_stop_adhan), stopPi);
        if (AlarmScheduler.getAdhanScreen(this)) b.setFullScreenIntent(uiPi, true);
      }
    } else {
      ui = new Intent(this, AlarmActivity.class);
      if (intent.getExtras() != null) ui.putExtras(intent.getExtras());
      ui.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      uiPi = PendingIntent.getActivity(this, isFinal ? 7002 : 7001, ui,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(this, CHANNEL_ID)
          : new Notification.Builder(this);
      b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle(getString(isFinal ? R.string.sk_notif_title_final : R.string.sk_notif_title_first))
          .setContentText(getString(inCall ? R.string.sk_fajr_in_call
              : isFinal ? R.string.sk_notif_text_final : R.string.sk_notif_text_first))
          .setCategory(Notification.CATEGORY_ALARM)
          .setVisibility(Notification.VISIBILITY_PUBLIC)
          .setContentIntent(uiPi);
      if (inCall) {
        // Nothing is playing, so the notification can be dismissed freely.
        b.setOngoing(false).setAutoCancel(true);
      } else {
        b.setOngoing(true).setAutoCancel(false)
            .setFullScreenIntent(uiPi, true)
            .addAction(0, getString(R.string.sk_stop_sound), stopPi);
      }
    }
    if (Build.VERSION.SDK_INT < 26) b.setPriority(isAdhan ? Notification.PRIORITY_DEFAULT : Notification.PRIORITY_MAX);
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
    if (inCall) {
      // A short double pulse tells them it is time without any sound in their ear.
      vibrateOnce();
      handler.removeCallbacks(timeout);
      handler.postDelayed(timeout, IN_CALL_NOTICE_MS);
      return START_NOT_STICKY;
    }
    if (isAdhan) {
      startAdhan();
      if (AlarmScheduler.getAdhanScreen(this)) {
        try {
          startActivity(ui);
        } catch (Exception ignored) {
        }
      }
    } else {
      startRinging();
      // Try to open the alarm screen directly (the full-screen notification is the fallback).
      try {
        startActivity(ui);
      } catch (Exception ignored) {
      }
    }

    handler.removeCallbacks(timeout);
    handler.postDelayed(timeout, isAdhan ? MAX_ADHAN_MS : MAX_RING_MS);
    return START_NOT_STICKY;
  }

  private void createChannels() {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) return;

    NotificationChannel ch = new NotificationChannel(CHANNEL_ID, getString(R.string.sk_channel_name), NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription(getString(R.string.sk_channel_desc));
    ch.setSound(null, null);
    ch.enableVibration(false);
    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    nm.createNotificationChannel(ch);

    nm.deleteNotificationChannel("sakina_adhan_v1");
    NotificationChannel ad = new NotificationChannel(ADHAN_CHANNEL_ID, getString(R.string.sk_channel_adhan), NotificationManager.IMPORTANCE_HIGH);
    ad.setDescription(getString(R.string.sk_channel_adhan_desc));
    ad.setSound(null, null);
    ad.enableVibration(false);
    ad.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    nm.createNotificationChannel(ad);
  }

  /** Closes the adhan screen (if it is showing) when the adhan ends or is stopped. */
  private void closeAdhanScreen() {
    try {
      AlarmActivity a = AlarmActivity.instance;
      if (a != null && a.isAdhan()) a.finishAndRemoveTask();
    } catch (Exception ignored) {
    }
  }

  /** Closes the alarm/adhan screen whatever it shows (used when a call starts). */
  private void closeAlarmScreen() {
    try {
      AlarmActivity a = AlarmActivity.instance;
      if (a != null) a.finishAndRemoveTask();
    } catch (Exception ignored) {
    }
  }

  private static float levelToFraction(String level) {
    return "low".equals(level) ? 0.4f : "mid".equals(level) ? 0.7f : 1.0f;
  }

  private AudioAttributes alarmAttrs() {
    return new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();
  }

  private void applyStreamVolume(String level) {
    try {
      int max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM);
      if (savedVolume < 0) savedVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM);
      audio.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, Math.round(max * levelToFraction(level))), 0);
    } catch (Exception ignored) {
    }
  }

  private void acquireWakeLock(long ms) {
    try {
      PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
      if (pm != null) {
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sakina:alarm");
        wakeLock.acquire(ms + 10000L);
      }
    } catch (Exception ignored) {
    }
  }

  /** The adhan: plays once, no vibration; ends by itself. */
  private void startAdhan() {
    audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    applyStreamVolume(AlarmScheduler.getAdhanVolume(this));
    AudioAttributes attrs = alarmAttrs();
    String soundName = adhanSoundName.matches("[a-z0-9_]{1,40}") ? adhanSoundName : AlarmScheduler.getAdhanSound(this);
    // A file the user picked from the phone; if it is missing, fall back to a bundled adhan.
    player = CustomAdhan.createPlayer(this, soundName, attrs);
    if (player == null) {
      if (CustomAdhan.SOUND_FAJR.equals(soundName)) soundName = "adhan_fajr";
      else if (CustomAdhan.SOUND_ADHAN.equals(soundName)) soundName = "adhan";
      int res = getResources().getIdentifier(soundName, "raw", getPackageName());
      if (res == 0) res = getResources().getIdentifier("adhan", "raw", getPackageName());
      try {
        if (res != 0) player = MediaPlayer.create(this, res, attrs, audio.generateAudioSessionId());
      } catch (Exception e) {
        player = null;
      }
    }
    if (player != null) {
      try {
        player.setLooping(false);
        player.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
          @Override
          public void onCompletion(MediaPlayer mp) {
            handler.removeCallbacks(timeout);
            silence();
            closeAdhanScreen();
            stopForeground(true);
            stopSelf();
          }
        });
        // Start almost silent and ramp up (see soundWatch) instead of blasting at full level.
        player.setVolume(ADHAN_START_VOL, ADHAN_START_VOL);
        adhanStartedAt = SystemClock.elapsedRealtime();
        player.start();
        handler.removeCallbacks(soundWatch);
        handler.postDelayed(soundWatch, ADHAN_WATCH_MS);
      } catch (Exception ignored) {
      }
    }
    acquireWakeLock(MAX_ADHAN_MS);
  }

  /** True while a phone/VoIP call is active or a call is ringing (no permission needed). */
  private boolean isCallActive() {
    try {
      AudioManager am = audio != null ? audio : (AudioManager) getSystemService(Context.AUDIO_SERVICE);
      if (am == null) return false;
      int mode = am.getMode();
      return mode == AudioManager.MODE_IN_CALL
          || mode == AudioManager.MODE_IN_COMMUNICATION
          || mode == AudioManager.MODE_RINGTONE
          || (Build.VERSION.SDK_INT >= 29 && mode == AudioManager.MODE_CALL_SCREENING);
    } catch (Exception e) {
      return false;
    }
  }

  /** Two short pulses: the silent "it is prayer time" cue used while on a call. */
  private void vibrateOnce() {
    try {
      Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
      if (v == null) return;
      long[] pattern = {0, 250, 150, 250};
      if (Build.VERSION.SDK_INT >= 26) {
        v.vibrate(VibrationEffect.createWaveform(pattern, -1));
      } else {
        v.vibrate(pattern, -1);
      }
    } catch (Exception ignored) {
    }
  }

  private void startRinging() {
    audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    applyStreamVolume(AlarmScheduler.getVolume(this));
    AudioAttributes attrs = alarmAttrs();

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
        // Same gentle start as the adhan; soundWatch ramps it up and stops it if a call starts.
        player.setVolume(ADHAN_START_VOL, ADHAN_START_VOL);
        adhanStartedAt = SystemClock.elapsedRealtime();
        player.start();
        handler.removeCallbacks(soundWatch);
        handler.postDelayed(soundWatch, ADHAN_WATCH_MS);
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

    acquireWakeLock(MAX_RING_MS);
  }

  private void silence() {
    handler.removeCallbacks(soundWatch);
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
