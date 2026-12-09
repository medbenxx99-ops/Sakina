/* Sakina - native Fajr alarm (Android via Capacitor). Does nothing in the browser/PWA. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var LN = C.Plugins && C.Plugins.LocalNotifications;
  if (!LN) return;

  var METHOD = 3; // MWL، نفس app.js
  var DAYS_AHEAD = 30;
  var MESSAGE = 'اقترب موعد صلاة الفجر، استعد للقيام';
  var MESSAGE2 = 'حان وقت صلاة الفجر، قم للصلاة';
  var LEVELS = { low: 'منخفض', mid: 'متوسط', high: 'عالٍ' };
  var SECOND_ID_OFFSET = 100000000; // id التنبيه الثاني = id الأول + هذا
  var ACTION_TYPE = 'FAJR';
  var SNOOZE_MIN = 5;

  // إعدادات المنبه الأصلي (المدينة، المدة، التفعيل) يحفظها app.js
  function getSettings() {
    var s = { city: 'Blida', country: 'Algeria', lead: 10, fajrEnabled: true };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-settings') || '{}');
      for (var k in j) s[k] = j[k];
    } catch (e) {}
    s.lead = Number(s.lead) || 0;
    return s;
  }

  // إعدادات الأندرويد الإضافية
  function getNative() {
    var n = { second: 5, volume: 'high' };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-native') || '{}');
      if (j.second !== undefined) n.second = Number(j.second) || 0;
      if (LEVELS[j.volume]) n.volume = j.volume;
    } catch (e) {}
    return n;
  }
  function saveNative(n) { try { localStorage.setItem('sakina-native', JSON.stringify(n)); } catch (e) {} }

  function getMonth(s, y, m) {
    var key = 'sakina_cal_' + s.city + '_' + s.country + '_' + y + '_' + m;
    var url = 'https://api.aladhan.com/v1/calendarByCity/' + y + '/' + m +
      '?city=' + encodeURIComponent(s.city) + '&country=' + encodeURIComponent(s.country) + '&method=' + METHOD;
    return fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.data) { try { localStorage.setItem(key, JSON.stringify(j.data)); } catch (e) {} return j.data; }
      throw new Error('bad data');
    }).catch(function () {
      try { var c = localStorage.getItem(key); return c ? JSON.parse(c) : []; } catch (e) { return []; }
    });
  }

  function cancelAll() {
    return LN.getPending().then(function (p) {
      // ids الفجر >= 20000000 ؛ نستثني إشعار التجربة (id=1)
      var old = ((p && p.notifications) || []).filter(function (n) { return n.id >= 20000000; });
      return old.length ? LN.cancel({ notifications: old.map(function (n) { return { id: n.id }; }) }) : null;
    });
  }

  var running = false, again = false;
  function schedule() {
    if (running) { again = true; return; }
    running = true;
    var s = getSettings(), nat = getNative();
    var channel = 'fajr_' + nat.volume;
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    var work;
    if (!s.fajrEnabled) {
      work = cancelAll();
    } else {
      work = Promise.all([
        getMonth(s, now.getFullYear(), now.getMonth() + 1),
        getMonth(s, next.getFullYear(), next.getMonth() + 1)
      ]).then(function (res) {
        var all = res[0].concat(res[1]);
        var limit = new Date(now.getTime() + DAYS_AHEAD * 86400000);
        var items = [];
        all.forEach(function (d) {
          var g = d.date.gregorian.date.split('-'); // DD-MM-YYYY
          var t = String(d.timings.Fajr).match(/(\d{1,2}):(\d{2})/);
          if (!t) return;
          var id = +g[2] * 10000 + (+g[1]) * 100 + (+g[0]);
          var at = new Date(+g[2], +g[1] - 1, +g[0], +t[1], +t[2] - s.lead, 0);
          if (at > now && at <= limit) {
            items.push({ id: id, title: 'منبه صلاة الفجر', body: MESSAGE,
              schedule: { at: at, allowWhileIdle: true }, channelId: channel, actionTypeId: ACTION_TYPE });
          }
          if (nat.second > 0) {
            var at2 = new Date(at.getTime() + nat.second * 60000);
            if (at2 > now && at2 <= limit) {
              items.push({ id: id + SECOND_ID_OFFSET, title: 'حان وقت الصلاة', body: MESSAGE2,
                schedule: { at: at2, allowWhileIdle: true }, channelId: channel, actionTypeId: ACTION_TYPE });
            }
          }
        });
        return cancelAll().then(function () {
          return items.length ? LN.schedule({ notifications: items }) : null;
        });
      });
    }
    work.catch(function (e) { console.warn('Sakina alarm error', e); }).then(function () {
      running = false;
      if (again) { again = false; schedule(); }
    });
  }

  // صف إعداد بنفس تصميم التطبيق
  function addRow(card, title, hint, selectEl) {
    var row = document.createElement('div');
    row.className = 'setting-row';
    var left = document.createElement('div');
    left.innerHTML = '<b>' + title + '</b><small>' + hint + '</small>';
    row.appendChild(left);
    row.appendChild(selectEl);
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

  function addNativeUI() {
    var card = document.querySelector('.settings-card');
    if (!card || document.getElementById('testAlarmBtn')) return;
    var nat = getNative();

    addRow(card, 'تنبيه ثانٍ لصلاة الفجر', 'يرن بعد المنبه الأول بهذه المدة',
      makeSelect('secondAlarm', [[0, 'بدون'], [5, 'بعد 5 دقائق'], [10, 'بعد 10 دقائق']], nat.second, function (v) {
        var n = getNative(); n.second = Number(v); saveNative(n); schedule();
      }));
    addRow(card, 'مستوى صوت المنبه', 'يعمل مع صوت الإشعارات في هاتفك',
      makeSelect('alarmVolume', [['low', LEVELS.low], ['mid', LEVELS.mid], ['high', LEVELS.high]], nat.volume, function (v) {
        var n = getNative(); n.volume = v; saveNative(n); schedule();
      }));

    var btn = document.createElement('button');
    btn.id = 'testAlarmBtn';
    btn.className = 'primary-btn full';
    btn.textContent = 'تجربة المنبه بعد دقيقة';
    btn.addEventListener('click', function () {
      LN.schedule({ notifications: [{
        id: 1, title: 'منبه صلاة الفجر', body: MESSAGE + ' (تجربة)',
        schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true },
        channelId: 'fajr_' + getNative().volume, actionTypeId: ACTION_TYPE
      }] }).then(function () {
        btn.textContent = 'سيرن المنبه بعد دقيقة — أغلق الشاشة وانتظر';
      }).catch(function (e) { btn.textContent = 'تعذر ضبط التجربة'; console.warn(e); });
    });
    card.appendChild(btn);
  }

  function makeChannels() {
    var chain = Promise.resolve();
    ['fajr', 'fajr_alarm'].forEach(function (old) { // قنوات قديمة
      chain = chain.then(function () { return LN.deleteChannel ? LN.deleteChannel({ id: old }).catch(function () {}) : null; });
    });
    Object.keys(LEVELS).forEach(function (lv) {
      chain = chain.then(function () {
        return LN.createChannel({
          id: 'fajr_' + lv, name: 'منبه الفجر - ' + LEVELS[lv],
          description: 'منبه صلاة الفجر بصوت واضح واهتزاز',
          importance: 5, visibility: 1, vibration: true, lights: true,
          sound: 'fajr_' + lv + '.wav'
        });
      });
    });
    return chain;
  }

  function init() {
    addNativeUI();
    LN.requestPermissions().then(function () {
      return LN.checkExactNotificationSetting ? LN.checkExactNotificationSetting() : { exact_alarm: 'granted' };
    }).then(function (st) {
      if (st && st.exact_alarm !== 'granted' && LN.changeExactNotificationSetting) {
        return LN.changeExactNotificationSetting(); // يفتح إعداد "المنبهات والتذكيرات"
      }
    }).then(makeChannels).then(function () {
      return LN.registerActionTypes({ types: [{ id: ACTION_TYPE, actions: [
        { id: 'done', title: 'خلاص نضت', foreground: true },
        { id: 'snooze', title: 'غفوة ' + SNOOZE_MIN + ' دقائق', foreground: true }
      ] }] });
    }).then(schedule).catch(function (e) { console.warn(e); });

    LN.addListener('localNotificationActionPerformed', function (ev) {
      var n = ev.notification || {};
      var id = n.id;
      if (ev.actionId === 'done') {
        // أوقف الرنين وألغِ التنبيه الثاني لنفس اليوم
        var ids = [{ id: id }];
        if (id >= 20000000 && id < SECOND_ID_OFFSET) ids.push({ id: id + SECOND_ID_OFFSET });
        LN.cancel({ notifications: ids }).catch(function () {});
      } else if (ev.actionId === 'snooze') {
        LN.cancel({ notifications: [{ id: id }] }).catch(function () {}).then(function () {
          return LN.schedule({ notifications: [{
            id: 2, title: 'منبه صلاة الفجر', body: MESSAGE,
            schedule: { at: new Date(Date.now() + SNOOZE_MIN * 60000), allowWhileIdle: true },
            channelId: 'fajr_' + getNative().volume, actionTypeId: ACTION_TYPE
          }] });
        }).catch(function (e) { console.warn(e); });
      }
    });

    // أعد البرمجة عند تغيير إعدادات الواجهة (app.js يحفظها أولاً ثم نقرأها)
    ['saveSettingsBtn', 'refreshBtn'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { setTimeout(schedule, 400); });
    });
    ['fajrAlarmToggle', 'leadMinutes'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', function () { setTimeout(schedule, 400); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  document.addEventListener('resume', schedule);
})();
