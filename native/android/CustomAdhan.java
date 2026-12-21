package com.sakina.prayeralarm;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * An adhan file the user picked from their phone. It is copied into the app's private storage
 * (never into the APK), so the app size does not grow. Two slots: "adhan" (Dhuhr, Asr, Maghrib,
 * Isha) and "fajr" (the Fajr adhan).
 */
final class CustomAdhan {
  static final String SLOT_ADHAN = "adhan";
  static final String SLOT_FAJR = "fajr";
  /** Sound names the JS side sends in an alarm's "sound" field. */
  static final String SOUND_ADHAN = "custom";
  static final String SOUND_FAJR = "custom_fajr";

  /** Largest file accepted. A normal adhan (3-5 min, mp3) is 2-5 MB. */
  static final long MAX_BYTES = 8L * 1024 * 1024;
  /** The adhan service stops after 8 minutes, so a longer file would be cut off. */
  static final long MAX_DURATION_MS = 8L * 60 * 1000;

  private static final String PREFS = "sakina_custom_adhan";

  private CustomAdhan() {}

  /** Why a picked file was refused. The code is shown to the user by the JS side. */
  static final class Rejected extends Exception {
    final String code;

    Rejected(String code) {
      super(code);
      this.code = code;
    }
  }

  static final class Info {
    String name = "";
    int size = 0;
    int durationMs = 0;
  }

  static String cleanSlot(String slot) {
    return SLOT_FAJR.equals(slot) ? SLOT_FAJR : SLOT_ADHAN;
  }

  /** "custom" -> adhan slot, "custom_fajr" -> fajr slot, anything else -> null (a bundled sound). */
  static String slotForSound(String sound) {
    if (SOUND_ADHAN.equals(sound)) return SLOT_ADHAN;
    if (SOUND_FAJR.equals(sound)) return SLOT_FAJR;
    return null;
  }

  private static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  static File fileFor(Context c, String slot) {
    return new File(c.getFilesDir(), "custom_adhan_" + cleanSlot(slot) + ".audio");
  }

  /** The saved file's details, or null when this slot has no file. */
  static Info info(Context c, String slot) {
    slot = cleanSlot(slot);
    File f = fileFor(c, slot);
    if (!f.isFile() || f.length() <= 0) return null;
    SharedPreferences p = prefs(c);
    Info i = new Info();
    i.name = p.getString("name_" + slot, "");
    i.size = p.getInt("size_" + slot, (int) f.length());
    i.durationMs = p.getInt("dur_" + slot, 0);
    return i;
  }

  static void delete(Context c, String slot) {
    slot = cleanSlot(slot);
    File f = fileFor(c, slot);
    if (f.exists()) f.delete();
    prefs(c).edit().remove("name_" + slot).remove("size_" + slot).remove("dur_" + slot).apply();
  }

  /**
   * Copies the picked file into private storage after checking that it is real, short audio.
   * Runs on a background thread (it reads the whole file).
   */
  static Info save(Context c, Uri uri, String slot) throws Rejected, IOException {
    slot = cleanSlot(slot);
    File tmp = new File(c.getFilesDir(), "custom_adhan_" + slot + ".tmp");
    boolean ok = false;
    try {
      ContentResolver cr = c.getContentResolver();
      long total = 0;
      try (InputStream in = cr.openInputStream(uri);
          OutputStream out = new FileOutputStream(tmp)) {
        if (in == null) throw new Rejected("unreadable");
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) {
          total += n;
          if (total > MAX_BYTES) throw new Rejected("too_large");
          out.write(buf, 0, n);
        }
      }
      if (total <= 0) throw new Rejected("not_audio");

      // Make sure it really is audio and find its length.
      int dur = 0;
      MediaPlayer mp = new MediaPlayer();
      try {
        mp.setDataSource(tmp.getAbsolutePath());
        mp.prepare();
        dur = mp.getDuration();
      } catch (Exception e) {
        throw new Rejected("not_audio");
      } finally {
        try {
          mp.release();
        } catch (Exception ignored) {
        }
      }
      if (dur <= 0) throw new Rejected("not_audio");
      if (dur > MAX_DURATION_MS) throw new Rejected("too_long");

      File dest = fileFor(c, slot);
      if (dest.exists()) dest.delete();
      if (!tmp.renameTo(dest)) throw new IOException("rename failed");
      ok = true;

      Info info = new Info();
      info.name = displayName(cr, uri);
      info.size = (int) total;
      info.durationMs = dur;
      prefs(c)
          .edit()
          .putString("name_" + slot, info.name)
          .putInt("size_" + slot, info.size)
          .putInt("dur_" + slot, info.durationMs)
          .apply();
      return info;
    } finally {
      if (!ok && tmp.exists()) tmp.delete();
    }
  }

  private static String displayName(ContentResolver cr, Uri uri) {
    String name = "";
    Cursor cur = null;
    try {
      cur = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null);
      if (cur != null && cur.moveToFirst()) {
        String n = cur.getString(0);
        if (n != null) name = n;
      }
    } catch (Exception ignored) {
    } finally {
      if (cur != null) cur.close();
    }
    name = name.trim();
    if (name.length() > 80) name = name.substring(0, 80);
    return name;
  }

  /**
   * A ready-to-start player for a custom sound ("custom" / "custom_fajr"), or null when the sound is
   * not a custom one or its file is missing/unplayable (the caller then falls back to a bundled adhan).
   */
  static MediaPlayer createPlayer(Context c, String sound, AudioAttributes attrs) {
    String slot = slotForSound(sound);
    if (slot == null) return null;
    File f = fileFor(c, slot);
    if (!f.isFile() || f.length() <= 0) return null;
    MediaPlayer mp = new MediaPlayer();
    try {
      mp.setAudioAttributes(attrs);
      mp.setDataSource(f.getAbsolutePath());
      mp.prepare();
      return mp;
    } catch (Exception e) {
      try {
        mp.release();
      } catch (Exception ignored) {
      }
      return null;
    }
  }
}
