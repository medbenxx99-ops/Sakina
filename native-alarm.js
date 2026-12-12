/* Rijal Al-Fajr - Fajr alarm (Android via Capacitor). Does nothing in the browser/PWA.
   Scheduling is done by the native SakinaAlarm plugin (AlarmManager + full-screen alarm). */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins && C.Plugins.SakinaAlarm;   // المنبه الأصلي
  var LN = C.Plugins && C.Plugins.LocalNotifications; // للأذونات وتنظيف النسخ القديمة فقط
  if (!P) { console.warn('SakinaAlarm plugin missing'); return; }

  var DAYS_AHEAD = 30;
  var FINAL_OFFSET = 100000000; // id التنبيه الأخير = id الأول + هذا
  var LEVELS = { low: 'منخفض', mid: 'متوسط', high: 'عالٍ' };
  var ADHAN_OFFSET = 300000000; // id الأذان = 300000000 + (yyyymmdd-20000000)*10 + رقم الصلاة
  var PRAYERS = [['Fajr', 'الفجر', 1], ['Dhuhr', 'الظهر', 2], ['Asr', 'العصر', 3], ['Maghrib', 'المغرب', 4], ['Isha', 'العشاء', 5]];

  // إعدادات الواجهة (يحفظها app.js): الموقع، المدة قبل الأذان، التفعيل
  function getSettings() {
    var s = { city: 'Blida', country: 'Algeria', lat: 36.47, lon: 2.83, tz: 'Africa/Algiers', lead: 10, fajrEnabled: true };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-settings') || '{}');
      for (var k in j) s[k] = j[k];
    } catch (e) {}
    s.lead = Number(s.lead) || 0;
    return s;
  }

  // الأذانات المتاحة: القيمة = اسم ملف الصوت في native/res/raw
  // أذان الفجر له صوت خاص («الصلاة خير من النوم») ولا يُستعمل لغير الفجر
  var FAJR_SOUND = 'adhan_fajr';
  var SOUNDS = [['adhan', 'الأذان الافتراضي'], ['adhan_blidi', 'أذان البليدي'], ['adhan_zaylai', 'أذان عبدالله الزيلعي']];
  function validSound(v) { return SOUNDS.some(function (s) { return s[0] === v; }); }
  // إعدادات المنبه الأصلي: بعد كم دقيقة التنبيه الأخير، ومستوى الصوت
  function getNative() {
    var n = { gap: 10, volume: 'high', adhanVol: 'mid', adhanSound: 'adhan', adhanScreen: true, adhan: { Fajr: false, Dhuhr: true, Asr: true, Maghrib: true, Isha: true } };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-native2') || '{}');
      if (j.gap === 5 || j.gap === 10) n.gap = j.gap;
      if (LEVELS[j.volume]) n.volume = j.volume;
      if (LEVELS[j.adhanVol]) n.adhanVol = j.adhanVol;
      if (validSound(j.adhanSound)) n.adhanSound = j.adhanSound;
      if (typeof j.adhanScreen === 'boolean') n.adhanScreen = j.adhanScreen;
      if (j.adhan) for (var k in n.adhan) if (typeof j.adhan[k] === 'boolean') n.adhan[k] = j.adhan[k];
    } catch (e) {}
    return n;
  }
  function saveNative(n) { try { localStorage.setItem('sakina-native2', JSON.stringify(n)); } catch (e) {} }

  function methodId(s) { return Number(s.method) === 19 ? 19 : 3; } // نفس app.js
  function calendarUrl(s, y, m) {
    var METHOD = methodId(s);
    if (s.lat != null && s.lon != null) {
      return 'https://api.aladhan.com/v1/calendar/' + y + '/' + m + '?latitude=' + s.lat + '&longitude=' + s.lon +
        '&method=' + METHOD + (s.tz ? '&timezonestring=' + encodeURIComponent(s.tz) : '');
    }
    return 'https://api.aladhan.com/v1/calendarByCity/' + y + '/' + m + '?city=' + encodeURIComponent(s.city) +
      '&country=' + encodeURIComponent(s.country) + '&method=' + METHOD;
  }

  function getMonth(s, y, m) {
    var where = s.lat != null ? s.lat + '_' + s.lon : s.city + '_' + s.country;
    var key = 'sakina_cal2_' + methodId(s) + '_' + where + '_' + y + '_' + m;
    return fetch(calendarUrl(s, y, m)).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.data) { try { localStorage.setItem(key, JSON.stringify(j.data)); } catch (e) {} return j.data; }
      throw new Error('bad data');
    }).catch(function () {
      try { var c = localStorage.getItem(key); return c ? JSON.parse(c) : []; } catch (e) { return []; }
    });
  }

  var running = false, again = false;
  function schedule() {
    if (running) { again = true; return; }
    running = true;
    var s = getSettings(), nat = getNative();
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    var anyAdhan = PRAYERS.some(function (p) { return nat.adhan[p[0]]; });
    var work;
    if (!s.fajrEnabled && !anyAdhan) {
      work = P.schedule({ alarms: [], volume: nat.volume, adhanVolume: nat.adhanVol, adhanSound: nat.adhanSound, adhanScreen: nat.adhanScreen });
    } else {
      work = Promise.all([
        getMonth(s, now.getFullYear(), now.getMonth() + 1),
        getMonth(s, next.getFullYear(), next.getMonth() + 1)
      ]).then(function (res) {
        var all = res[0].concat(res[1]);
        var limit = new Date(now.getTime() + DAYS_AHEAD * 86400000);
        var alarms = [];
        all.forEach(function (d) {
          var g = d.date.gregorian.date.split('-'); // DD-MM-YYYY
          var t = String(d.timings.Fajr).match(/(\d{1,2}):(\d{2})/);
          if (!t) return;
          var id = +g[2] * 10000 + (+g[1]) * 100 + (+g[0]);
          var adhan = new Date(+g[2], +g[1] - 1, +g[0], +t[1], +t[2], 0);
          var firstAt = new Date(adhan.getTime() - s.lead * 60000);
          var finalAt = new Date(firstAt.getTime() + nat.gap * 60000);
          if (s.fajrEnabled && firstAt > now && firstAt <= limit) {
            alarms.push({ id: id, at: firstAt.getTime(), kind: 'first', finalAt: finalAt.getTime(), adhanAt: adhan.getTime() });
          }
          if (s.fajrEnabled && finalAt > now && finalAt <= limit) {
            alarms.push({ id: id + FINAL_OFFSET, at: finalAt.getTime(), kind: 'final', finalAt: finalAt.getTime(), adhanAt: adhan.getTime() });
          }
          // الأذان لكل صلاة مفعّلة
          PRAYERS.forEach(function (p) {
            if (!nat.adhan[p[0]]) return;
            var pt = String(d.timings[p[0]]).match(/(\d{1,2}):(\d{2})/);
            if (!pt) return;
            var at = new Date(+g[2], +g[1] - 1, +g[0], +pt[1], +pt[2], 0).getTime();
            // أذان الفجر: لا يتداخل مع المنبه، فيؤخَّر ما بعد التنبيه الأخير إن لزم
            if (p[0] === 'Fajr' && s.fajrEnabled && at > finalAt.getTime() - 60000 && at < finalAt.getTime() + 180000) {
              at = finalAt.getTime() + 180000;
            }
            if (at > now.getTime() && at <= limit.getTime()) {
              alarms.push({ id: ADHAN_OFFSET + (id - 20000000) * 10 + p[2], at: at, kind: 'adhan', label: p[1], sound: p[0] === 'Fajr' ? FAJR_SOUND : nat.adhanSound });
            }
          });
        });
        return P.schedule({ alarms: alarms, volume: nat.volume, adhanVolume: nat.adhanVol, adhanSound: nat.adhanSound, adhanScreen: nat.adhanScreen });
      });
    }
    work.catch(function (e) { console.warn('Sakina alarm error', e); }).then(function () {
      running = false;
      if (again) { again = false; schedule(); }
    });
  }

  // صف إعداد بنفس تصميم التطبيق
  function addRow(card, title, hint, el) {
    var row = document.createElement('div');
    row.className = 'setting-row';
    var left = document.createElement('div');
    left.innerHTML = '<b>' + title + '</b><small>' + hint + '</small>';
    row.appendChild(left);
    row.appendChild(el);
    card.insertBefore(row, document.getElementById('saveSettingsBtn') || null);
  }
  function makeSelect(id, options, value, onChange) {
    var sel = document.createElement('select');
    sel.id = id;
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (String(o[0]) === String(value)) op.selected = true;
      sel.appendChild(op);
    });
    sel.addEventListener('change', function () { onChange(sel.value); });
    return sel;
  }
  function makeTestButton(id, label, kind) {
    var btn = document.createElement('button');
    btn.id = id;
    btn.className = 'primary-btn full';
    btn.textContent = label;
    btn.addEventListener('click', function () {
      P.test({ kind: kind, seconds: 20, volume: getNative().volume }).then(function () {
        btn.textContent = 'سيرن بعد 20 ثانية — أغلق الشاشة وانتظر';
      }).catch(function (e) { btn.textContent = 'تعذر ضبط التجربة'; console.warn(e); });
    });
    return btn;
  }

  function addNativeUI() {
    var card = document.querySelector('.settings-card');
    if (!card || document.getElementById('testAlarmBtn')) return;
    var nat = getNative();

    // في تطبيق أندرويد لا نحتاج إشعارات المتصفح ولا تنبيه PWA
    var perm = document.getElementById('permissionBtn');
    if (perm && perm.closest('.setting-row')) perm.closest('.setting-row').hidden = true;
    var notice = document.querySelector('.notice');
    if (notice) notice.hidden = true;

    addRow(card, 'التنبيه الأخير (وقت الصلاة)', 'يرن بعد المنبه الأول حتى لو أوقفته؛ بلا غفوة',
      makeSelect('finalGap', [[5, 'بعد 5 دقائق'], [10, 'بعد 10 دقائق']], nat.gap, function (v) {
        var n = getNative(); n.gap = Number(v); saveNative(n); schedule();
      }));
    addRow(card, 'مستوى صوت المنبه', 'يعمل على قناة صوت المنبه في هاتفك',
      makeSelect('alarmVolume', [['low', LEVELS.low], ['mid', LEVELS.mid], ['high', LEVELS.high]], nat.volume, function (v) {
        var n = getNative(); n.volume = v; saveNative(n); schedule();
      }));

    // ===== الأذان لكل صلاة =====
    var head = document.createElement('div');
    head.className = 'setting-row';
    head.innerHTML = '<div><b>الأذان عند دخول الوقت</b><small>فعّل الصلوات التي تريد سماع الأذان عندها</small></div>';
    card.insertBefore(head, document.getElementById('saveSettingsBtn') || null);
    PRAYERS.forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'setting-row';
      var hint = p[0] === 'Fajr' ? 'مطفأ افتراضياً؛ المنبه يؤدي الغرض' : '';
      row.innerHTML = '<div><b>أذان ' + p[1] + '</b>' + (hint ? '<small>' + hint + '</small>' : '') + '</div>' +
        '<label class="switch"><input id="adhan' + p[0] + '" type="checkbox"><span></span></label>';
      card.insertBefore(row, document.getElementById('saveSettingsBtn') || null);
      var input = row.querySelector('input');
      input.checked = !!nat.adhan[p[0]];
      input.addEventListener('change', function () {
        var n = getNative(); n.adhan[p[0]] = input.checked; saveNative(n); schedule();
      });
    });
    addRow(card, 'صوت أذان الظهر والعصر والمغرب والعشاء', 'اختر الأذان ثم اضغط «تجربة الأذان». أذان الفجر له صوت خاص',
      makeSelect('adhanSound', SOUNDS, nat.adhanSound, function (v) {
        var n = getNative(); n.adhanSound = v; saveNative(n); schedule();
      }));
    addRow(card, 'مستوى صوت الأذان', 'يعمل على قناة صوت المنبه في هاتفك',
      makeSelect('adhanVolume', [['low', LEVELS.low], ['mid', LEVELS.mid], ['high', LEVELS.high]], nat.adhanVol, function (v) {
        var n = getNative(); n.adhanVol = v; saveNative(n); schedule();
      }));
    var scr = document.createElement('div');
    scr.className = 'setting-row';
    scr.innerHTML = '<div><b>شاشة الأذان بصورة قباء</b><small>تظهر شاشة كاملة مع زر إيقاف عند الأذان</small></div>' +
      '<label class="switch"><input id="adhanScreenToggle" type="checkbox"><span></span></label>';
    card.insertBefore(scr, document.getElementById('saveSettingsBtn') || null);
    var scrInput = scr.querySelector('input');
    scrInput.checked = !!nat.adhanScreen;
    scrInput.addEventListener('change', function () {
      var n = getNative(); n.adhanScreen = scrInput.checked; saveNative(n); schedule();
    });
    var ta = document.createElement('button');
    ta.id = 'testAdhanBtn';
    ta.className = 'primary-btn full';
    ta.textContent = 'تجربة الأذان';
    ta.addEventListener('click', function () {
      P.test({ kind: 'adhan', seconds: 3, label: 'الظهر', sound: getNative().adhanSound, adhanVolume: getNative().adhanVol, adhanSound: getNative().adhanSound, adhanScreen: getNative().adhanScreen }).then(function () {
        ta.textContent = 'سيبدأ الأذان بعد ثوانٍ...';
        setTimeout(function () { ta.textContent = 'تجربة الأذان'; }, 8000);
      }).catch(function (e) { ta.textContent = 'تعذرت التجربة'; console.warn(e); });
    });
    var tf = document.createElement('button');
    tf.id = 'testFajrAdhanBtn';
    tf.className = 'primary-btn full';
    tf.style.marginTop = '8px';
    tf.textContent = 'تجربة أذان الفجر';
    tf.addEventListener('click', function () {
      P.test({ kind: 'adhan', seconds: 3, label: 'الفجر', sound: FAJR_SOUND, adhanVolume: getNative().adhanVol, adhanScreen: getNative().adhanScreen }).then(function () {
        tf.textContent = 'سيبدأ الأذان بعد ثوانٍ...';
        setTimeout(function () { tf.textContent = 'تجربة أذان الفجر'; }, 8000);
      }).catch(function (e) { tf.textContent = 'تعذرت التجربة'; console.warn(e); });
    });
    var sa = document.createElement('button');
    sa.id = 'stopAdhanBtn';
    sa.className = 'primary-btn full';
    sa.style.cssText = 'margin-top:8px;background:#2a3a55;color:#fff';
    sa.textContent = 'إيقاف الأذان / المنبه';
    sa.addEventListener('click', function () { P.stopSound().catch(function () {}); });
    card.appendChild(ta);
    card.appendChild(tf);
    card.appendChild(sa);

    var t1 = makeTestButton('testAlarmBtn', 'تجربة المنبه الأول', 'first');
    var t2 = makeTestButton('testFinalBtn', 'تجربة التنبيه الأخير', 'final');
    t2.style.marginTop = '8px';
    card.appendChild(t1);
    card.appendChild(t2);
  }

  function cleanLegacy() {
    // نسخ سابقة جدولت إشعارات عبر LocalNotifications؛ نلغيها حتى لا ترن مرتين
    if (!LN) return Promise.resolve();
    return LN.getPending().then(function (p) {
      var old = (p && p.notifications) || [];
      return old.length ? LN.cancel({ notifications: old.map(function (n) { return { id: n.id }; }) }) : null;
    }).then(function () {
      ['fajr', 'fajr_alarm', 'fajr_low', 'fajr_mid', 'fajr_high'].forEach(function (id) {
        if (LN.deleteChannel) LN.deleteChannel({ id: id }).catch(function () {});
      });
    }).catch(function () {});
  }

  function init() {
    addNativeUI();
    var perms = LN ? LN.requestPermissions() : Promise.resolve();
    perms.catch(function () {}).then(function () {
      return LN && LN.checkExactNotificationSetting ? LN.checkExactNotificationSetting() : { exact_alarm: 'granted' };
    }).then(function (st) {
      if (st && st.exact_alarm !== 'granted' && LN.changeExactNotificationSetting) {
        return LN.changeExactNotificationSetting(); // يفتح إعداد "المنبهات والتذكيرات"
      }
    }).catch(function () {}).then(cleanLegacy).then(function () {
      // أندرويد 14+: السماح بالمنبه بشاشة كاملة (مرة واحدة فقط)
      var asked = false;
      try { asked = localStorage.getItem('sakina-fs-asked') === '1'; } catch (e) {}
      return P.ensureFullScreen({ open: !asked }).then(function (r) {
        if (r && r.allowed === false) { try { localStorage.setItem('sakina-fs-asked', '1'); } catch (e) {} }
      });
    }).catch(function () {}).then(schedule);

    // app.js يطلق هذا الحدث عند تغيير الموقع أو الإعدادات
    window.addEventListener('sakina-settings-changed', function () { schedule(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  document.addEventListener('resume', schedule);
})();
