package com.sakina.prayeralarm;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.TextView;

/** A small bubble drawn over other apps. It ignores touches, so it never blocks what you are doing. */
final class DhikrOverlay {
  private DhikrOverlay() {}

  private static int dp(Context c, int v) {
    return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
  }

  /** Shows the bubble for durationMs, then calls done (always called, once). */
  static void show(final Context c, final String text, final int durationMs, final Runnable done) {
    final Handler h = new Handler(Looper.getMainLooper());
    h.post(new Runnable() {
      @Override
      public void run() {
        final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        final TextView tv = new TextView(c);
        try {
          tv.setText(text);
          tv.setTextColor(Color.parseColor("#1B1B19"));
          tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
          tv.setTypeface(Typeface.DEFAULT_BOLD);
          tv.setGravity(Gravity.CENTER);
          tv.setMaxWidth(dp(c, 300));
          tv.setPadding(dp(c, 18), dp(c, 10), dp(c, 18), dp(c, 10));
          GradientDrawable bg = new GradientDrawable();
          bg.setColor(Color.parseColor("#FFF8E6"));
          bg.setCornerRadius(dp(c, 22));
          bg.setStroke(dp(c, 3), Color.parseColor("#D8B66A"));
          tv.setBackground(bg);
          tv.setAlpha(0f);

          int type = Build.VERSION.SDK_INT >= 26
              ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
              : WindowManager.LayoutParams.TYPE_PHONE;
          WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
              WindowManager.LayoutParams.WRAP_CONTENT,
              WindowManager.LayoutParams.WRAP_CONTENT,
              type,
              WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                  | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                  | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
              PixelFormat.TRANSLUCENT);
          lp.gravity = Gravity.TOP | Gravity.END;
          lp.x = dp(c, 14);
          lp.y = dp(c, 96);
          wm.addView(tv, lp);
          tv.animate().alpha(1f).setDuration(250).start();
        } catch (Exception e) {
          if (done != null) done.run();
          return;
        }
        h.postDelayed(new Runnable() {
          @Override
          public void run() {
            try {
              tv.animate().alpha(0f).setDuration(250).start();
            } catch (Exception ignored) {
            }
            h.postDelayed(new Runnable() {
              @Override
              public void run() {
                try {
                  wm.removeView(tv);
                } catch (Exception ignored) {
                }
                if (done != null) done.run();
              }
            }, 280);
          }
        }, Math.max(2000, durationMs));
      }
    });
  }
}
