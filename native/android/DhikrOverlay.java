package com.sakina.prayeralarm;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * A small night-style bubble drawn over other apps: navy pill, gold border, crescent and star.
 * Tap or swipe it to dismiss. Only the bubble itself takes touches; the rest of the screen is untouched.
 */
final class DhikrOverlay {
  private static final int NAVY = Color.parseColor("#17253A");
  private static final int GOLD = Color.parseColor("#D8B66A");
  private static final int GOLD_LIGHT = Color.parseColor("#F0D99A");

  private DhikrOverlay() {}

  private static int dp(Context c, float v) {
    return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
  }

  /** Crescent moon with a small star, drawn with Canvas (no fonts or image files needed). */
  private static final class MoonView extends View {
    private final Paint gold = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint navy = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path star = new Path();

    MoonView(Context c) {
      super(c);
      gold.setColor(GOLD_LIGHT);
      gold.setStyle(Paint.Style.FILL);
      navy.setColor(NAVY);
      navy.setStyle(Paint.Style.FILL);
    }

    @Override
    protected void onDraw(Canvas cv) {
      float w = getWidth(), h = getHeight();
      float r = Math.min(w, h) * 0.42f;
      float cx = w * 0.46f, cy = h * 0.52f;
      cv.drawCircle(cx, cy, r, gold);
      cv.drawCircle(cx + r * 0.42f, cy - r * 0.18f, r * 0.82f, navy);
      float sx = w * 0.80f, sy = h * 0.28f, s = Math.min(w, h) * 0.17f;
      star.reset();
      star.moveTo(sx, sy - s);
      star.quadTo(sx, sy, sx + s, sy);
      star.quadTo(sx, sy, sx, sy + s);
      star.quadTo(sx, sy, sx - s, sy);
      star.quadTo(sx, sy, sx, sy - s);
      star.close();
      cv.drawPath(star, gold);
    }
  }

  private static View build(Context c, String text) {
    LinearLayout box = new LinearLayout(c);
    box.setOrientation(LinearLayout.HORIZONTAL);
    box.setGravity(Gravity.CENTER_VERTICAL);
    box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    box.setPadding(dp(c, 14), dp(c, 8), dp(c, 18), dp(c, 8));

    GradientDrawable bg = new GradientDrawable();
    bg.setColor(NAVY);
    bg.setCornerRadius(dp(c, 30));
    bg.setStroke(Math.max(2, dp(c, 1.5f)), GOLD);
    box.setBackground(bg);

    MoonView moon = new MoonView(c);
    LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(c, 24), dp(c, 24));
    ip.setMarginEnd(dp(c, 10));
    box.addView(moon, ip);

    TextView tv = new TextView(c);
    tv.setText(text);
    tv.setTextColor(GOLD_LIGHT);
    tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
    tv.setTypeface(Typeface.DEFAULT_BOLD);
    tv.setMaxWidth(dp(c, 260));
    box.addView(tv, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    return box;
  }

  /**
   * Shows the bubble for durationMs, then calls done (always called, once).
   * Touching or dragging the bubble dismisses it at once (it slides away and fades).
   */
  static void show(final Context c, final String text, final int durationMs, final Runnable done) {
    final Handler h = new Handler(Looper.getMainLooper());
    h.post(new Runnable() {
      @Override
      public void run() {
        final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        View made = null;
        final boolean[] finished = {false};
        final Runnable[] autoHide = {null};

        final Runnable finish = new Runnable() {
          @Override
          public void run() {
            if (finished[0]) return;
            finished[0] = true;
            if (autoHide[0] != null) h.removeCallbacks(autoHide[0]);
          }
        };

        try {
          made = build(c, text);
          made.setAlpha(0f);
          int type = Build.VERSION.SDK_INT >= 26
              ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
              : WindowManager.LayoutParams.TYPE_PHONE;
          WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
              WindowManager.LayoutParams.WRAP_CONTENT,
              WindowManager.LayoutParams.WRAP_CONTENT,
              type,
              WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                  | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
              PixelFormat.TRANSLUCENT);
          lp.gravity = Gravity.TOP | Gravity.END;
          lp.x = dp(c, 14);
          lp.y = dp(c, 96);
          wm.addView(made, lp);
          made.animate().alpha(1f).setDuration(250).start();
        } catch (Exception e) {
          if (done != null) done.run();
          return;
        }
        final View bubble = made;

        final Runnable remove = new Runnable() {
          @Override
          public void run() {
            try {
              wm.removeView(bubble);
            } catch (Exception ignored) {
            }
            if (done != null) done.run();
          }
        };

        /** Fades out (and slides by dx) then removes the window. Safe to call more than once. */
        final float[] slideTo = {0f};
        final Runnable dismiss = new Runnable() {
          @Override
          public void run() {
            if (finished[0]) return;
            finish.run();
            try {
              bubble.animate().alpha(0f).translationX(slideTo[0]).setDuration(200).start();
            } catch (Exception ignored) {
            }
            h.postDelayed(remove, 230);
          }
        };
        autoHide[0] = dismiss;
        h.postDelayed(dismiss, Math.max(2000, durationMs));

        final float slop = dp(c, 8);
        bubble.setOnTouchListener(new View.OnTouchListener() {
          private float downX;

          @Override
          public boolean onTouch(View v, android.view.MotionEvent e) {
            switch (e.getActionMasked()) {
              case android.view.MotionEvent.ACTION_DOWN:
                downX = e.getRawX();
                return true;
              case android.view.MotionEvent.ACTION_MOVE: {
                float dx = e.getRawX() - downX;
                v.setTranslationX(dx);
                if (Math.abs(dx) > slop) {
                  slideTo[0] = dx > 0 ? dp(c, 160) : -dp(c, 160);
                  dismiss.run();
                }
                return true;
              }
              case android.view.MotionEvent.ACTION_UP:
                slideTo[0] = v.getTranslationX() >= 0 ? dp(c, 160) : -dp(c, 160);
                dismiss.run();
                return true;
              case android.view.MotionEvent.ACTION_CANCEL:
                return true;
              default:
                return false;
            }
          }
        });
      }
    });
  }
}
