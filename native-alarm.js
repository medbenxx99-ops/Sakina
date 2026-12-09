/* Sakina - native Fajr alarm (Android via Capacitor). Does nothing in the browser/PWA. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var LN = C.Plugins && C.Plugins.LocalNotifications;
  if (!LN) return;

  var METHOD = 3; // MWL، نفس app.js
  var DAYS_AHEAD = 30;
  var CHANNEL = 'fajr_alarm';
  var MESSAGE = 'اقترب موعد صلاة الفجر، استعد للقيام';

  // نفس الإعدادات التي يحفظها app.js في الواجهة
  function getSettings() {
    var s = { city: 'Blida', country: 'Algeria', lead: 10, fajrEnabled: true };
    try {
      var j = JSON.parse(localStorage.getItem('sakina-settings') || '{}');
      for (var k in j) s[k] = j[k];
    } catch (e) {}
    s.lead = Number(s.lead) || 0;
    return s;
  }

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
      // ids الفجر على شكل yyyymmdd؛ نستثني إشعار التجربة
      var old = ((p && p.notifications) || []).filter(function (n) { return n.id >= 20000000; });
      return old.length ? LN.cancel({ notifications: old.map(function (n) { return { id: n.id }; }) }) : null;
    });
  }

  // زر "تجربة المنبه بعد دقيقة" داخل بطاقة الإعدادات (يظهر في تطبيق أندرويد فقط)
  function addTestButton() {
    var card = document.querySelector('.settings-card');
    if (!card || document.getElementById('testAlarmBtn')) return;
    var btn = document.createElement('button');
    btn.id = 'testAlarmBtn';
    btn.className = 'primary-btn full';
    btn.style.marginTop = '10px';
    btn.textContent = 'تجربة المنبه بعد دقيقة';
    btn.addEventListener('click', function () {
      LN.schedule({ notifications: [{
        id: 1, title: 'منبه صلاة الفجر', body: MESSAGE + ' (تجربة)',
        schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true },
        channelId: CHANNEL
      }] }).then(function () {
        btn.textContent = 'سيرن المنبه بعد دقيقة — أغلق الشاشة وانتظر';
      }).catch(function (e) { btn.textContent = 'تعذر ضبط التجربة'; console.warn(e); });
    });
    card.appendChild(btn);
  }

  var running = false, again = false;
  function schedule() {
    if (running) { again = true; return; }
    running = true;
    var s = getSettings();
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
          var at = new Date(+g[2], +g[1] - 1, +g[0], +t[1], +t[2] - s.lead, 0);
          if (at <= now || at > limit) return;
          items.push({
            id: +g[2] * 10000 + (+g[1]) * 100 + (+g[0]),
            title: 'منبه صلاة الفجر',
            body: MESSAGE,
            schedule: { at: at, allowWhileIdle: true },
            channelId: CHANNEL
          });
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

  function init() {
    LN.requestPermissions().then(function () {
      return LN.checkExactNotificationSetting ? LN.checkExactNotificationSetting() : { exact_alarm: 'granted' };
    }).then(function (st) {
      if (st && st.exact_alarm !== 'granted' && LN.changeExactNotificationSetting) {
        return LN.changeExactNotificationSetting(); // يفتح إعداد "المنبهات والتذكيرات"
      }
    }).then(function () {
      // القناة القديمة (صوت افتراضي) نحذفها لأن إعدادات القناة لا تتغير بعد إنشائها
      return LN.deleteChannel ? LN.deleteChannel({ id: 'fajr' }).catch(function () {}) : null;
    }).then(function () {
      return LN.createChannel({
        id: CHANNEL, name: 'منبه الفجر', description: 'منبه صلاة الفجر بصوت واضح واهتزاز',
        importance: 5, visibility: 1, vibration: true, lights: true,
        sound: 'fajr_alarm.wav'
      });
    }).then(schedule).catch(function (e) { console.warn(e); });

    addTestButton();

    // أعد البرمجة عند تغيير الإعدادات في الواجهة (app.js يحفظها أولاً ثم نقرأها)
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
