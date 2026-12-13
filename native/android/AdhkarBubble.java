package com.sakina.prayeralarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Morning / evening adhkar reminder: a small round bubble (like a chat head) in the top-right corner
 * over other apps. Tap it to open the adhkar, drag it to move it, press the X badge to remove it.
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
    // top-right corner; x is the distance from the right edge, y the distance from the top
    lp.gravity = Gravity.TOP | Gravity.RIGHT;
    lp.x = DhikrOverlay.dp(c, 4);
    lp.y = DhikrOverlay.dp(c, 56);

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

  /** Small sun for the morning adhkar (gold disc with rays), drawn with Canvas. */
  private static final class SunView extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

    SunView(Context c) {
      super(c);
      p.setColor(DhikrOverlay.GOLD_LIGHT);
    }

    @Override
    protected void onDraw(Canvas cv) {
      float w = getWidth();
      float h = getHeight();
      float cx = w / 2f;
      float cy = h / 2f;
      float r = Math.min(w, h) * 0.24f;
      p.setStyle(Paint.Style.FILL);
      cv.drawCircle(cx, cy, r, p);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setStrokeWidth(Math.max(2f, w * 0.07f));
      float in = r * 1.55f;
      float out = Math.min(w, h) * 0.46f;
      for (int i = 0; i < 8; i++) {
        double a = Math.PI / 4 * i;
        cv.drawLine(cx + (float) Math.cos(a) * in, cy + (float) Math.sin(a) * in,
            cx + (float) Math.cos(a) * out, cy + (float) Math.sin(a) * out, p);
      }
    }
  }

  /** Small round bubble: sun (morning) or moon (evening) with its name; a small X badge on its corner. */
  private static View build(final Context c, final String kind, final WindowManager wm,
      final WindowManager.LayoutParams lp) {
    final boolean evening = "evening".equals(kind);
    final int circle = DhikrOverlay.dp(c, 58);
    final int pad = DhikrOverlay.dp(c, 9); // room for the X badge that overlaps the corner

    FrameLayout root = new FrameLayout(c);
    root.setPadding(pad, pad, pad, pad);

    LinearLayout disc = new LinearLayout(c);
    disc.setOrientation(LinearLayout.VERTICAL);
    disc.setGravity(Gravity.CENTER);
    GradientDrawable bg = new GradientDrawable();
    bg.setShape(GradientDrawable.OVAL);
    bg.setColor(DhikrOverlay.NAVY);
    bg.setStroke(Math.max(2, DhikrOverlay.dp(c, 2)), DhikrOverlay.GOLD);
    disc.setBackground(bg);
    if (Build.VERSION.SDK_INT >= 21) disc.setElevation(DhikrOverlay.dp(c, 6));

    View icon = evening ? new DhikrOverlay.MoonView(c) : new SunView(c);
    disc.addView(icon, new LinearLayout.LayoutParams(DhikrOverlay.dp(c, 26), DhikrOverlay.dp(c, 26)));
    TextView label = new TextView(c);
    label.setText(evening ? "المساء" : "الصباح");
    label.setTextColor(DhikrOverlay.GOLD_LIGHT);
    label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
    label.setTypeface(Typeface.DEFAULT_BOLD);
    label.setGravity(Gravity.CENTER);
    disc.addView(label, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    root.addView(disc, new FrameLayout.LayoutParams(circle, circle));

    TextView x = new TextView(c);
    x.setText("\u00D7");
    x.setContentDescription("إغلاق");
    x.setTextColor(Color.WHITE);
    x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
    x.setTypeface(Typeface.DEFAULT_BOLD);
    x.setGravity(Gravity.CENTER);
    GradientDrawable xbg = new GradientDrawable();
    xbg.setShape(GradientDrawable.OVAL);
    xbg.setColor(Color.parseColor("#C0392B"));
    xbg.setStroke(Math.max(1, DhikrOverlay.dp(c, 1.5f)), Color.WHITE);
    x.setBackground(xbg);
    if (Build.VERSION.SDK_INT >= 21) x.setElevation(DhikrOverlay.dp(c, 8));
    x.setClickable(true);
    x.setOnClickListener(new View.OnClickListener() {
      @Override
      public void onClick(View v) {
        dismiss(true);
      }
    });
    FrameLayout.LayoutParams xp = new FrameLayout.LayoutParams(DhikrOverlay.dp(c, 22), DhikrOverlay.dp(c, 22));
    xp.gravity = Gravity.TOP | Gravity.LEFT;
    root.addView(x, xp);

    final int slop = DhikrOverlay.dp(c, 8);
    final int total = circle + pad * 2;
    final DisplayMetrics dm = c.getResources().getDisplayMetrics();
    root.setOnTouchListener(new View.OnTouchListener() {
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
            // gravity is RIGHT: moving the finger right lowers x
            lp.x = Math.max(0, Math.min(dm.widthPixels - total, startX - Math.round(dx)));
            lp.y = Math.max(0, Math.min(dm.heightPixels - total, startY + Math.round(dy)));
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
    return root;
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
