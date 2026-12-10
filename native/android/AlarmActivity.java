package com.sakina.prayeralarm;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextClock;
import android.widget.TextView;
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Full-screen alarm shown over the lock screen: Quba background and action buttons. */
public class AlarmActivity extends Activity {
  private static final long SNOOZE_MS = 5 * 60 * 1000L;
  private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;
  private static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;

  static AlarmActivity instance;

  private String kind = "first";
  private String label = "";
  private int alarmId = 0;
  private long finalAt = 0;
  private long adhanAt = 0;
  private boolean ringing = true;

  private TextView titleView;
  private TextView subtitleView;
  private LinearLayout buttonsBox;
  private LinearLayout mainPanel;
  private LinearLayout adhkarPanel;

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true);
      setTurnScreenOn(true);
    }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    instance = this;
    buildUi();
    readIntent(getIntent());
    render();
  }

  boolean isAdhan() {
    return "adhan".equals(kind);
  }

  @Override
  protected void onDestroy() {
    if (instance == this) instance = null;
    super.onDestroy();
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    readIntent(intent);
    ringing = true;
    render();
  }

  private void readIntent(Intent i) {
    if (i == null) return;
    String k = i.getStringExtra("kind");
    kind = k == null ? "first" : k;
    String l = i.getStringExtra("label");
    label = l == null ? "" : l;
    alarmId = i.getIntExtra("id", 0);
    finalAt = i.getLongExtra("finalAt", 0);
    adhanAt = i.getLongExtra("adhanAt", 0);
  }

  private int dp(float v) {
    return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
  }

  private void buildUi() {
    FrameLayout root = new FrameLayout(this);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(Color.parseColor("#0B1220"));

    ImageView bg = new ImageView(this);
    bg.setImageResource(R.drawable.quba_bg);
    bg.setScaleType(ImageView.ScaleType.CENTER_CROP);
    root.addView(bg, new FrameLayout.LayoutParams(MATCH, MATCH));

    View shade = new View(this);
    shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
        new int[] {0x99050A18, 0x00000000, 0x00000000, 0xCC0B1220}));
    root.addView(shade, new FrameLayout.LayoutParams(MATCH, MATCH));

    mainPanel = new LinearLayout(this);
    mainPanel.setOrientation(LinearLayout.VERTICAL);
    mainPanel.setGravity(Gravity.CENTER_HORIZONTAL);
    mainPanel.setPadding(dp(24), dp(56), dp(24), dp(32));

    TextClock clock = new TextClock(this);
    clock.setFormat24Hour("HH:mm");
    clock.setFormat12Hour("HH:mm");
    clock.setTextColor(Color.parseColor("#F0D99A"));
    clock.setTextSize(TypedValue.COMPLEX_UNIT_SP, 64);
    clock.setTypeface(Typeface.DEFAULT_BOLD);
    clock.setShadowLayer(10, 0, 2, 0xAA000000);
    mainPanel.addView(clock, new LinearLayout.LayoutParams(WRAP, WRAP));

    titleView = new TextView(this);
    titleView.setTextColor(Color.WHITE);
    titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
    titleView.setTypeface(Typeface.DEFAULT_BOLD);
    titleView.setGravity(Gravity.CENTER);
    titleView.setLineSpacing(0, 1.25f);
    titleView.setShadowLayer(10, 0, 2, 0xCC000000);
    LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(MATCH, WRAP);
    tlp.topMargin = dp(12);
    mainPanel.addView(titleView, tlp);

    subtitleView = new TextView(this);
    subtitleView.setTextColor(Color.parseColor("#F0D99A"));
    subtitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
    subtitleView.setGravity(Gravity.CENTER);
    subtitleView.setShadowLayer(8, 0, 2, 0xCC000000);
    LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(MATCH, WRAP);
    slp.topMargin = dp(8);
    mainPanel.addView(subtitleView, slp);

    View spacer = new View(this);
    mainPanel.addView(spacer, new LinearLayout.LayoutParams(MATCH, 0, 1f));

    buttonsBox = new LinearLayout(this);
    buttonsBox.setOrientation(LinearLayout.VERTICAL);
    mainPanel.addView(buttonsBox, new LinearLayout.LayoutParams(MATCH, WRAP));

    root.addView(mainPanel, new FrameLayout.LayoutParams(MATCH, MATCH));

    // Wake-up adhkar panel
    adhkarPanel = new LinearLayout(this);
    adhkarPanel.setOrientation(LinearLayout.VERTICAL);
    adhkarPanel.setPadding(dp(20), dp(20), dp(20), dp(16));
    GradientDrawable card = new GradientDrawable();
    card.setColor(Color.parseColor("#F2101827"));
    card.setCornerRadius(dp(24));
    card.setStroke(dp(1), Color.parseColor("#66D8B66A"));
    adhkarPanel.setBackground(card);

    TextView at = new TextView(this);
    at.setText(R.string.sk_adhkar_title);
    at.setTextColor(Color.parseColor("#F0D99A"));
    at.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
    at.setTypeface(Typeface.DEFAULT_BOLD);
    at.setGravity(Gravity.CENTER);
    adhkarPanel.addView(at, new LinearLayout.LayoutParams(MATCH, WRAP));

    ScrollView sv = new ScrollView(this);
    LinearLayout list = new LinearLayout(this);
    list.setOrientation(LinearLayout.VERTICAL);
    int[] ids = {R.string.sk_wake_1, R.string.sk_wake_2, R.string.sk_wake_3, R.string.sk_wake_4};
    for (int id : ids) {
      TextView t = new TextView(this);
      t.setText(id);
      t.setTextColor(Color.WHITE);
      t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
      t.setLineSpacing(0, 1.4f);
      t.setGravity(Gravity.CENTER);
      GradientDrawable item = new GradientDrawable();
      item.setColor(Color.parseColor("#33FFFFFF"));
      item.setCornerRadius(dp(14));
      t.setBackground(item);
      t.setPadding(dp(14), dp(12), dp(14), dp(12));
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, WRAP);
      lp.topMargin = dp(10);
      list.addView(t, lp);
    }
    sv.addView(list, new ViewGroup.LayoutParams(MATCH, WRAP));
    LinearLayout.LayoutParams svp = new LinearLayout.LayoutParams(MATCH, 0, 1f);
    svp.topMargin = dp(6);
    adhkarPanel.addView(sv, svp);

    adhkarPanel.addView(makeButton(getString(R.string.sk_btn_back), false, new View.OnClickListener() {
      @Override
      public void onClick(View v) {
        showAdhkar(false);
      }
    }));

    FrameLayout.LayoutParams alp = new FrameLayout.LayoutParams(MATCH, MATCH);
    alp.setMargins(dp(16), dp(48), dp(16), dp(32));
    adhkarPanel.setVisibility(View.GONE);
    root.addView(adhkarPanel, alp);

    setContentView(root);
  }

  private Button makeButton(String text, boolean primary, View.OnClickListener l) {
    Button b = new Button(this);
    b.setText(text);
    b.setAllCaps(false);
    b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
    b.setTypeface(Typeface.DEFAULT_BOLD);
    b.setTextColor(primary ? Color.parseColor("#1B1B19") : Color.WHITE);
    GradientDrawable g = new GradientDrawable();
    g.setCornerRadius(dp(18));
    if (primary) {
      g.setColor(Color.parseColor("#E1C47E"));
    } else {
      g.setColor(Color.parseColor("#B3101827"));
      g.setStroke(dp(1), Color.parseColor("#66D8B66A"));
    }
    b.setBackground(g);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, dp(58));
    lp.topMargin = dp(12);
    b.setLayoutParams(lp);
    b.setOnClickListener(l);
    return b;
  }

  private String fmt(long ms) {
    return new SimpleDateFormat("HH:mm", Locale.US).format(new Date(ms));
  }

  private boolean canSnooze() {
    return finalAt == 0 || System.currentTimeMillis() + SNOOZE_MS < finalAt - 30000L;
  }

  private void renderAdhan() {
    titleView.setText(getString(R.string.sk_adhan_title, label));
    subtitleView.setText(R.string.sk_adhan_text);
    buttonsBox.removeAllViews();
    buttonsBox.addView(makeButton(getString(R.string.sk_stop_adhan), true, new View.OnClickListener() {
      @Override
      public void onClick(View v) {
        stopRinging();
        finishAndRemoveTask();
      }
    }));
    showAdhkar(false);
  }

  private void render() {
    if (isAdhan()) {
      renderAdhan();
      return;
    }
    boolean isFinal = "final".equals(kind);
    boolean pastAdhan = adhanAt > 0 && System.currentTimeMillis() >= adhanAt - 60000L;

    if (!isFinal) {
      titleView.setText(R.string.sk_title_first);
      subtitleView.setText(adhanAt > 0 ? getString(R.string.sk_sub_adhan, fmt(adhanAt)) : "");
    } else {
      titleView.setText(pastAdhan ? R.string.sk_title_final_now : R.string.sk_title_final_soon);
      subtitleView.setText(pastAdhan || adhanAt == 0
          ? getString(R.string.sk_sub_final)
          : getString(R.string.sk_sub_adhan, fmt(adhanAt)));
    }

    buttonsBox.removeAllViews();
    if (!isFinal && canSnooze()) {
      buttonsBox.addView(makeButton(getString(R.string.sk_btn_snooze), true, new View.OnClickListener() {
        @Override
        public void onClick(View v) {
          stopRinging();
          AlarmScheduler.addSnooze(AlarmActivity.this, alarmId, System.currentTimeMillis() + SNOOZE_MS, finalAt, adhanAt);
          Toast.makeText(AlarmActivity.this, R.string.sk_snooze_toast, Toast.LENGTH_LONG).show();
          finishAndRemoveTask();
        }
      }));
    }
    buttonsBox.addView(makeButton(getString(R.string.sk_btn_adhkar), isFinal, new View.OnClickListener() {
      @Override
      public void onClick(View v) {
        stopRinging();
        showAdhkar(true);
      }
    }));
    buttonsBox.addView(makeButton(getString(isFinal ? R.string.sk_btn_prayed : R.string.sk_btn_done), false,
        new View.OnClickListener() {
          @Override
          public void onClick(View v) {
            stopRinging();
            finishAndRemoveTask();
          }
        }));

    showAdhkar(false);
  }

  private void showAdhkar(boolean show) {
    adhkarPanel.setVisibility(show ? View.VISIBLE : View.GONE);
    mainPanel.setVisibility(show ? View.GONE : View.VISIBLE);
  }

  private void stopRinging() {
    ringing = false;
    try {
      Intent s = new Intent(this, AlarmService.class);
      s.setAction(AlarmService.ACTION_STOP);
      startService(s);
    } catch (Exception ignored) {
    }
  }

  @Override
  public void onBackPressed() {
    if (isAdhan()) {
      stopRinging();
      finishAndRemoveTask();
      return;
    }
    if (adhkarPanel.getVisibility() == View.VISIBLE) {
      showAdhkar(false);
    } else if (!ringing) {
      finishAndRemoveTask();
    }
    // While ringing, Back does nothing: the user must press a button.
  }
}
