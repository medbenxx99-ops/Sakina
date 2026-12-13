/* Rijal Al-Fajr - adhkar reminder bubble (Android APK only).
   A bubble over other apps reminds of the morning adhkar (at sunrise) and the evening adhkar
   (after Asr). It has an X button and disappears by itself after 10 minutes.
   The times are sent to the native side by native-alarm.js; this file has the settings and the tap handling. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins && C.Plugins.SakinaAlarm;
  if (!P || !P.adhkarBubbleSchedule) return;

  var KEY = 'sakina-adhkar-bubble';

  function load() {
    var d = { morning: true, evening: true };
    try {
      var j = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (typeof j.morning === 'boolean') d.morning = j.morning;
      if (typeof j.evening === 'boolean') d.evening = j.evening;
    } catch (e) {}
    return d;
  }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function changed() { window.dispatchEvent(new Event('sakina-settings-changed')); } // native-alarm.js يعيد الجدولة

  function row(card, html, el) {
    var r = document.createElement('div');
    r.className = 'setting-row';
    var left = document.createElement('div');
    left.innerHTML = html;
    r.appendChild(left);
    if (el) r.appendChild(el);
    card.insertBefore(r, document.getElementById('saveSettingsBtn') || null);
    return r;
  }
  function toggle(checked, onChange) {
    var l = document.createElement('label');
    l.className = 'switch';
    l.innerHTML = '<input type="checkbox"><span></span>';
    var i = l.querySelector('input');
    i.checked = checked;
    i.addEventListener('change', function () { onChange(i.checked); });
    return l;
  }
  function testButton(card, id, label, kind) {
    var t = document.createElement('button');
    t.className = 'primary-btn full';
    t.id = id;
    t.style.marginTop = '8px';
    t.textContent = label;
    t.addEventListener('click', function () {
      P.adhkarBubbleTest({ kind: kind }).then(function (r) {
        if (r && r.allowed === false) {
          t.textContent = 'اسمح بـ «الظهور فوق التطبيقات» ثم أعد التجربة';
          P.dhikrPermission({ open: true });
        } else {
          t.textContent = 'اخرج من التطبيق لترى الفقاعة فوق أي تطبيق';
        }
        setTimeout(function () { t.textContent = label; }, 6000);
      }).catch(function (e) { t.textContent = 'تعذرت التجربة'; console.warn(e); });
    });
    card.insertBefore(t, document.getElementById('saveSettingsBtn') || null);
  }

  function build() {
    var card = document.querySelector('.settings-card');
    if (!card || document.getElementById('adhkarBubbleHead')) return;
    var d = load();

    row(card, '<b id="adhkarBubbleHead">تذكير الأذكار</b><small>فقاعة فوق التطبيقات تذكّرك بالأذكار، تُغلق بزر × أو تختفي وحدها بعد 10 دقائق</small>');
    row(card, '<b>تذكير أذكار الصباح</b><small>يظهر عند الشروق</small>', toggle(d.morning, function (v) {
      var n = load(); n.morning = v; save(n); changed();
    }));
    row(card, '<b>تذكير أذكار المساء</b><small>يظهر بعد العصر بـ 20 دقيقة</small>', toggle(d.evening, function (v) {
      var n = load(); n.evening = v; save(n); changed();
    }));
    testButton(card, 'testMorningBubbleBtn', 'تجربة فقاعة أذكار الصباح', 'morning');
    testButton(card, 'testEveningBubbleBtn', 'تجربة فقاعة أذكار المساء', 'evening');
  }

  // النقر على الفقاعة (أو إشعارها البديل) يفتح التطبيق: نقرأ التبويب المطلوب مرة واحدة
  function openPending() {
    P.takePendingTab().then(function (r) {
      var t = r && r.tab;
      if ((t === 'morning' || t === 'evening') && typeof window.openAdhkarTab === 'function') window.openAdhkarTab(t);
    }).catch(function () {});
  }

  function init() {
    setTimeout(build, 700); // بعد native-alarm.js وfloating-dhikr.js
    setTimeout(openPending, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  document.addEventListener('resume', function () { setTimeout(openPending, 300); });
})();
