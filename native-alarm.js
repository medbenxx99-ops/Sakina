/* Rijal Al-Fajr - Fajr alarm (Android via Capacitor). Does nothing in the browser/PWA.
   Scheduling is done by the native SakinaAlarm plugin (AlarmManager + full-screen alarm). */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins && C.Plugins.SakinaAlarm;   // المنبه الأصلي
  var LN = C.Plugins && C.Plugins.LocalNotifications; // للأذونات وتنظيف النسخ القديمة فقط
  if (!P) { console.warn('SakinaAlarm plugin missing'); return; }

  var DAYS_AHEAD = 30;
  var LEAD_OPTIONS = [5, 10, 15, 20]; // الدقائق المسموحة للنداء الأول قبل أذان الفجر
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
    if (LEAD_OPTIONS.indexOf(s.lead) < 0) s.lead = 10; // قيمة قديمة (مثل 30) خارج الخيارات الجديدة
    return s;
  }

  // الأذانات المتاحة: القيمة = اسم ملف الصوت في native/res/raw
  // أذان الفجر له صوت خاص («الصلاة خير من النوم») ولا يُستعمل لغير الفجر
  var FAJR_SOUND = 'adhan_fajr';
  var SOUNDS = [['adhan', 'الأذان الافتراضي'], ['adhan_blidi', 'أذان البليدي'], ['adhan_zaylai', 'أذان عبدالله الزيلعي']];
  function validSound(v) { return v === 'custom' || SOUNDS.some(function (s) { return s[0] === v; }); }
  function validFajrSound(v) { return v === FAJR_SOUND || v === 'custom_fajr'; }

  // أذان اخترته من ملفات الهاتف (يُنسخ داخل التطبيق ولا يزيد حجم الـ APK). خانتان: العادي والفجر
  var CUSTOM_ERR = {
    too_large: 'الملف كبير؛ الحد الأقصى 8 ميغابايت',
    too_long: 'الملف أطول من 8 دقائق',
    not_audio: 'هذا الملف ليس صوتاً صالحاً',
    unreadable: 'تعذرت قراءة الملف'
  };
  var customInfo = { adhan: null, fajr: null };
  var customUi = { adhan: null, fajr: null };
  function fmtCustom(i) {
    var sec = Math.round((i.durationMs || 0) / 1000);
    var t = Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
    return (i.name || 'ملف صوتي') + ' · ' + (i.size / 1048576).toFixed(1) + ' MB · ' + t;
  }
  function loadCustomInfo() {
    if (!P.customAdhanInfo) return Promise.resolve();
    return P.customAdhanInfo().then(function (r) {
      ['adhan', 'fajr'].forEach(function (k) {
        customInfo[k] = r && r[k + 'Exists'] ? { name: r[k + 'Name'], size: r[k + 'Size'], durationMs: r[k + 'DurationMs'] } : null;
      });
    }).catch(function () {});
  }
  // إعدادات المنبه الأصلي: مستوى الصوت والأذان
  function getNative() {
    var n = { volume: 'high', adhanVol: 'mid', adhanSound: 'adhan', fajrSound: FAJR_SOUND, adhanScreen: true, adhan: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true } };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-native2') || '{}');
      if (LEVELS[j.volume]) n.volume = j.volume;
      if (LEVELS[j.adhanVol]) n.adhanVol = j.adhanVol;
      if (validSound(j.adhanSound)) n.adhanSound = j.adhanSound;
      if (validFajrSound(j.fajrSound)) n.fajrSound = j.fajrSound;
      if (typeof j.adhanScreen === 'boolean') n.adhanScreen = j.adhanScreen;
      if (j.adhan) for (var k in n.adhan) if (typeof j.adhan[k] === 'boolean') n.adhan[k] = j.adhan[k];
    } catch (e) {}
    return n;
  }
  function saveNative(n) { try { localStorage.setItem('sakina-native2', JSON.stringify(n)); } catch (e) {} }

  // فقاعة تذكير الأذكار: الصباح عند الشروق، والمساء بعد العصر بهذا العدد من الدقائق
  // (المفاتيح تحفظها adhkar-bubble.js)
  var EVENING_BUBBLE_DELAY_MIN = 20;
  function getBubble() {
    var b = { morning: true, evening: true };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-adhkar-bubble') || '{}');
      if (typeof j.morning === 'boolean') b.morning = j.morning;
      if (typeof j.evening === 'boolean') b.evening = j.evening;
    } catch (e) {}
    return b;
  }
  function clockMs(d, g, name, addMin) {
    var m = String(d.timings[name]).match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return new Date(+g[2], +g[1] - 1, +g[0], +m[1], +m[2], 0).getTime() + (addMin || 0) * 60000;
  }
  function sendBubbles(items) {
    // الإضافة قد لا تدعم الدالة في نسخة قديمة؛ لا نُفشل جدولة المنبه بسببها
    try { return P.adhkarBubbleSchedule({ items: items }).catch(function () {}); } catch (e) { return Promise.resolve(); }
  }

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
    var bub = getBubble();
    var work;
    if (!s.fajrEnabled && !anyAdhan && !bub.morning && !bub.evening) {
      work = Promise.all([
        P.schedule({ alarms: [], volume: nat.volume, adhanVolume: nat.adhanVol, adhanSound: nat.adhanSound, adhanScreen: nat.adhanScreen }),
        sendBubbles([])
      ]);
    } else {
      work = Promise.all([
        getMonth(s, now.getFullYear(), now.getMonth() + 1),
        getMonth(s, next.getFullYear(), next.getMonth() + 1)
      ]).then(function (res) {
        var all = res[0].concat(res[1]);
        var limit = new Date(now.getTime() + DAYS_AHEAD * 86400000);
        var alarms = [];
        var bubbles = [];
        all.forEach(function (d) {
          var g = d.date.gregorian.date.split('-'); // DD-MM-YYYY
          // فقاعة الأذكار: الصباح عند الشروق، والمساء بعد العصر
          var srAt = bub.morning ? clockMs(d, g, 'Sunrise', 0) : null;
          if (srAt && srAt > now.getTime() && srAt <= limit.getTime()) bubbles.push({ at: srAt, kind: 'morning' });
          var evAt = bub.evening ? clockMs(d, g, 'Asr', EVENING_BUBBLE_DELAY_MIN) : null;
          if (evAt && evAt > now.getTime() && evAt <= limit.getTime()) bubbles.push({ at: evAt, kind: 'evening' });
          var t = String(d.timings.Fajr).match(/(\d{1,2}):(\d{2})/);
          if (!t) return;
          var id = +g[2] * 10000 + (+g[1]) * 100 + (+g[0]);
          var adhan = new Date(+g[2], +g[1] - 1, +g[0], +t[1], +t[2], 0);
          // النداء الأول قبل أذان الفجر بـ lead دقيقة (5/10/15/20)، ثم الأذان في وقته
          var firstAt = new Date(adhan.getTime() - s.lead * 60000);
          if (s.fajrEnabled && firstAt > now && firstAt <= limit) {
            alarms.push({ id: id, at: firstAt.getTime(), kind: 'first', finalAt: adhan.getTime(), adhanAt: adhan.getTime() });
          }
          // الأذان لكل صلاة مفعّلة
          PRAYERS.forEach(function (p) {
            if (!nat.adhan[p[0]]) return;
            var pt = String(d.timings[p[0]]).match(/(\d{1,2}):(\d{2})/);
            if (!pt) return;
            var at = new Date(+g[2], +g[1] - 1, +g[0], +pt[1], +pt[2], 0).getTime();
            if (at > now.getTime() && at <= limit.getTime()) {
              alarms.push({ id: ADHAN_OFFSET + (id - 20000000) * 10 + p[2], at: at, kind: 'adhan', label: p[1], sound: p[0] === 'Fajr' ? nat.fajrSound : nat.adhanSound });
            }
          });
        });
        return Promise.all([
          P.schedule({ alarms: alarms, volume: nat.volume, adhanVolume: nat.adhanVol, adhanSound: nat.adhanSound, adhanScreen: nat.adhanScreen }),
          sendBubbles(bubbles)
        ]);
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

  function soundOptions(slot) {
    var base = slot === 'fajr' ? [[FAJR_SOUND, 'أذان الفجر الافتراضي']] : SOUNDS;
    var i = customInfo[slot];
    return i ? base.concat([[slot === 'fajr' ? 'custom_fajr' : 'custom', 'ملفي: ' + (i.name || 'ملف صوتي')]]) : base;
  }
  function refillSelect(id, slot, key, def) {
    var sel = document.getElementById(id);
    if (!sel) return;
    var n = getNative();
    var cur = n[key];
    var custom = slot === 'fajr' ? 'custom_fajr' : 'custom';
    if (cur === custom && !customInfo[slot]) { cur = def; n[key] = def; saveNative(n); }
    sel.innerHTML = '';
    soundOptions(slot).forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (o[0] === cur) op.selected = true;
      sel.appendChild(op);
    });
  }
  function refreshCustomUi(slot) {
    var ui = customUi[slot], i = customInfo[slot];
    if (ui) {
      ui.info.textContent = i ? fmtCustom(i) : 'لا يوجد ملف';
      ui.del.hidden = !i;
      ui.pick.textContent = i ? 'تغيير' : 'اختيار ملف';
    }
    if (slot === 'fajr') refillSelect('fajrSound', 'fajr', 'fajrSound', FAJR_SOUND);
    else refillSelect('adhanSound', 'adhan', 'adhanSound', 'adhan');
  }
  function addCustomRow(card, slot, title, hint) {
    var row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = '<div><b>' + title + '</b><small>' + hint + '</small><small class="custom-info" dir="auto"></small></div>';
    var box = document.createElement('div');
    box.style.cssText = 'display:flex;gap:6px;flex:none';
    var pick = document.createElement('button');
    pick.className = 'small-btn';
    var del = document.createElement('button');
    del.className = 'small-btn';
    del.textContent = 'حذف';
    box.appendChild(pick); box.appendChild(del);
    row.appendChild(box);
    card.insertBefore(row, document.getElementById('saveSettingsBtn') || null);
    var info = row.querySelector('.custom-info');
    customUi[slot] = { info: info, pick: pick, del: del };
    pick.addEventListener('click', function () {
      P.pickAdhan({ slot: slot }).then(function (r) {
        customInfo[slot] = { name: r.name, size: r.size, durationMs: r.durationMs };
        var n = getNative();
        if (slot === 'fajr') n.fajrSound = 'custom_fajr'; else n.adhanSound = 'custom';
        saveNative(n);
        refreshCustomUi(slot);
        schedule();
      }).catch(function (e) {
        var m = String((e && e.message) || e || '');
        if (m === 'cancelled') return;
        info.textContent = CUSTOM_ERR[m] || CUSTOM_ERR.unreadable;
      });
    });
    del.addEventListener('click', function () {
      P.deleteCustomAdhan({ slot: slot }).then(function () {
        customInfo[slot] = null;
        refreshCustomUi(slot);
        schedule();
      }).catch(function () {});
    });
    refreshCustomUi(slot);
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
      var hint = p[0] === 'Fajr' ? 'يرن في وقت الأذان بعد النداء الأول' : '';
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
      makeSelect('adhanSound', soundOptions('adhan'), nat.adhanSound, function (v) {
        var n = getNative(); n.adhanSound = v; saveNative(n); schedule();
      }));
    addCustomRow(card, 'adhan', 'ملف أذان من هاتفك', 'اختر ملف صوت (mp3 أو m4a...) من ذاكرة الهاتف، بحد أقصى 8 ميغابايت');
    addRow(card, 'صوت أذان الفجر', 'الافتراضي: «الصلاة خير من النوم»',
      makeSelect('fajrSound', soundOptions('fajr'), nat.fajrSound, function (v) {
        var n = getNative(); n.fajrSound = v; saveNative(n); schedule();
      }));
    addCustomRow(card, 'fajr', 'ملف أذان فجر من هاتفك', 'ينسخ الملف داخل التطبيق ولا يزيد حجمه');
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
      P.test({ kind: 'adhan', seconds: 3, label: 'الفجر', sound: getNative().fajrSound, adhanVolume: getNative().adhanVol, adhanScreen: getNative().adhanScreen }).then(function () {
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

    var t1 = makeTestButton('testAlarmBtn', 'تجربة النداء الأول', 'first');
    card.appendChild(t1);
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
    // مرة واحدة: أذان الفجر صار يرن بعد النداء الأول، فنفعّله حتى لو كان مطفأً في نسخة سابقة
    try {
      if (localStorage.getItem('sakina-fajr-adhan-v1') !== '1') {
        var mig = getNative(); mig.adhan.Fajr = true; saveNative(mig);
        localStorage.setItem('sakina-fajr-adhan-v1', '1');
      }
    } catch (e) {}
    loadCustomInfo().then(function () {
      addNativeUI();
    });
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
