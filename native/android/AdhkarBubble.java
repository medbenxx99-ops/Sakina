package com.sakina.prayeralarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Morning / evening adhkar reminder: a small night-style bubble over other apps (like a chat head).
 * Tap it to open the adhkar, drag it to move it, press the X to remove it.
 * It also disappears by itself after 10 minutes. Without the "display over other apps"
 * permission a quiet notification (that also times out) is shown instead.
 */
final class AdhkarBubble {
  static final long LIFETIME_MS = 10 * 60 * 1000L;
  private static final Handler H = new Handler(Looper.getMainLooper());
  private static final String CHANNEL_ID = "sakina_adhkar_v1";

  private static View current;
  private static WindowManager currentWm;
  private static Runnable currentTimeout;

  private AdhkarBubble() {}

  static String title(String kind) {
    return "evening".equals(kind) ? "أذكار المساء" : "أذكار الصباح";
  }

  /** Shows the bubble for "morning" or "evening" (safe to call from any thread). */
  static void show(final Context c, final String kind) {
    if (!DhikrReceiver.canOverlay(c)) {
      notifyFallback(c, kind);
      return;
    }
    H.post(new Runnable() {
      @Override
      public void run() {
        try {
          showOnMain(c, kind);
        } catch (Exception ignored) {
        }
      }
    });
  }

  private static void showOnMain(final Context c, final String kind) {
    dismiss(false); // only one bubble at a time
    final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
    if (wm == null) return;
    int type = Build.VERSION.SDK_INT >= 26
        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        : WindowManager.LayoutParams.TYPE_PHONE;
    final WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        type,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT);
    lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL; // x is the offset from the centre: no RTL ambiguity
    lp.x = 0;
    lp.y = DhikrOverlay.dp(c, 110);

    final View bubble = build(c, kind, wm, lp);
    bubble.setAlpha(0f);
    try {
      wm.addView(bubble, lp);
    } catch (Exception e) {
      return;
    }
    bubble.animate().alpha(1f).setDuration(250).start();
    current = bubble;
    currentWm = wm;
    currentTimeout = new Runnable() {
      @Override
      public void run() {
        dismiss(true);
      }
    };
    H.postDelayed(currentTimeout, LIFETIME_MS);
  }

  private static View build(final Context c, final String kind, final WindowManager wm,
      final WindowManager.LayoutParams lp) {
    LinearLayout box = new LinearLayout(c);
    box.setOrientation(LinearLayout.HORIZONTAL);
    box.setGravity(Gravity.CENTER_VERTICAL);
    box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    // left, top, right, bottom: the moon is on the right, the X button on the left
    box.setPadding(DhikrOverlay.dp(c, 8), DhikrOverlay.dp(c, 8), DhikrOverlay.dp(c, 16), DhikrOverlay.dp(c, 8));

    GradientDrawable bg = new GradientDrawable();
    bg.setColor(DhikrOverlay.NAVY);
    bg.setCornerRadius(DhikrOverlay.dp(c, 30));
    bg.setStroke(Math.max(2, DhikrOverlay.dp(c, 1.5f)), DhikrOverlay.GOLD);
    box.setBackground(bg);

    DhikrOverlay.MoonView moon = new DhikrOverlay.MoonView(c);
    LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(DhikrOverlay.dp(c, 26), DhikrOverlay.dp(c, 26));
    mp.setMarginEnd(DhikrOverlay.dp(c, 10));
    box.addView(moon, mp);

    LinearLayout texts = new LinearLayout(c);
    texts.setOrientation(LinearLayout.VERTICAL);
    TextView t1 = new TextView(c);
    t1.setText(title(kind));
    t1.setTextColor(DhikrOverlay.GOLD_LIGHT);
    t1.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
    t1.setTypeface(Typeface.DEFAULT_BOLD);
    texts.addView(t1);
    TextView t2 = new TextView(c);
    t2.setText("اضغط لقراءتها");
    t2.setTextColor(Color.parseColor("#B8C2D3"));
    t2.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
    texts.addView(t2);
    box.addView(texts, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

    TextView x = new TextView(c);
    x.setText("×");
    x.setContentDescription("إغلاق");
    x.setTextColor(DhikrOverlay.GOLD_LIGHT);
    x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
    x.setTypeface(Typeface.DEFAULT_BOLD);
    x.setGravity(Gravity.CENTER);
    GradientDrawable xbg = new GradientDrawable();
    xbg.setShape(GradientDrawable.OVAL);
    xbg.setColor(Color.parseColor("#33D8B66A"));
    x.setBackground(xbg);
    x.setClickable(true);
    x.setOnClickListener(new View.OnClickListener() {
      @Override
      public void onClick(View v) {
        dismiss(true);
      }
    });
    LinearLayout.LayoutParams xp = new LinearLayout.LayoutParams(DhikrOverlay.dp(c, 34), DhikrOverlay.dp(c, 34));
    xp.setMarginStart(DhikrOverlay.dp(c, 12));
    box.addView(x, xp);

    final int slop = DhikrOverlay.dp(c, 8);
    box.setOnTouchListener(new View.OnTouchListener() {
      private float downX;
      private float downY;
      private int startX;
      private int startY;
      private boolean moved;

      @Override
      public boolean onTouch(View v, MotionEvent e) {
        switch (e.getActionMasked()) {
          case MotionEvent.ACTION_DOWN:
            downX = e.getRawX();
            downY = e.getRawY();
            startX = lp.x;
            startY = lp.y;
            moved = false;
            return true;
          case MotionEvent.ACTION_MOVE: {
            float dx = e.getRawX() - downX;
            float dy = e.getRawY() - downY;
            if (!moved && Math.abs(dx) < slop && Math.abs(dy) < slop) return true;
            moved = true;
            lp.x = startX + Math.round(dx);
            lp.y = Math.max(0, startY + Math.round(dy));
            try {
              wm.updateViewLayout(v, lp);
            } catch (Exception ignored) {
            }
            return true;
          }
          case MotionEvent.ACTION_UP:
            if (!moved) {
              openApp(c, kind);
              dismiss(true);
            }
            return true;
          default:
            return true;
        }
      }
    });
    return box;
  }

  /** Removes the bubble (with a short fade) and cancels its 10-minute timer. */
  private static void dismiss(boolean animate) {
    if (currentTimeout != null) {
      H.removeCallbacks(currentTimeout);
      currentTimeout = null;
    }
    final View v = current;
    final WindowManager wm = currentWm;
    current = null;
    currentWm = null;
    if (v == null || wm == null) return;
    if (animate) {
      try {
        v.animate().alpha(0f).setDuration(180).withEndAction(new Runnable() {
          @Override
          public void run() {
            removeQuietly(wm, v);
          }
        }).start();
        return;
      } catch (Exception ignored) {
      }
    }
    removeQuietly(wm, v);
  }

  private static void removeQuietly(WindowManager wm, View v) {
    try {
      wm.removeView(v);
    } catch (Exception ignored) {
    }
  }

  /** Opens the app straight on the morning or evening adhkar. */
  private static void openApp(Context c, String kind) {
    try {
      AdhkarBubbleScheduler.setPendingTab(c, kind);
      Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
      if (i == null) return;
      i.putExtra(AdhkarBubbleScheduler.EXTRA_TAB, kind);
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      c.startActivity(i);
    } catch (Exception ignored) {
    }
  }

  /** No "display over other apps" permission: a quiet notification that also disappears after 10 minutes. */
  private static void notifyFallback(Context c, String kind) {
    try {
      NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;
      Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
      PendingIntent pi = null;
      if (i != null) {
        i.putExtra(AdhkarBubbleScheduler.EXTRA_TAB, kind);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        pi = PendingIntent.getActivity(c, "evening".equals(kind) ? 7712 : 7711, i, flags);
      }
      Notification.Builder b;
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "تذكير الأذكار", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("تذكير بأذكار الصباح والمساء");
        nm.createNotificationChannel(ch);
        b = new Notification.Builder(c, CHANNEL_ID);
        b.setTimeoutAfter(LIFETIME_MS);
      } else {
        b = new Notification.Builder(c);
      }
      b.setSmallIcon(android.R.drawable.ic_dialog_info)
          .setContentTitle(title(kind))
          .setContentText("حان وقتها، اضغط لقراءتها")
          .setAutoCancel(true);
      if (pi != null) b.setContentIntent(pi);
      nm.notify("evening".equals(kind) ? 7712 : 7711, b.build());
    } catch (Exception ignored) {
    }
  }
}
