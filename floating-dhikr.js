/* Rijal Al-Fajr - floating dhikr bubble (Android APK only).
   Shows a short dhikr over other apps every N minutes. Scheduling is done natively. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins && C.Plugins.SakinaAlarm;
  if (!P || !P.dhikrConfigure) return;

  var TEXTS = [
    'الله أكبر', 'سبحان الله', 'الحمد لله', 'لا إله إلا الله', 'أستغفر الله',
    'سبحان الله وبحمده', 'سبحان الله العظيم', 'لا حول ولا قوة إلا بالله',
    'اللهم صلِّ وسلِّم على نبينا محمد', 'حسبنا الله ونعم الوكيل',
    'أستغفر الله وأتوب إليه', 'سبحان الله والحمد لله ولا إله إلا الله والله أكبر',
    'لا إله إلا أنت سبحانك إني كنت من الظالمين', 'رب اغفر لي وتب عليّ'
  ];
  var KEY = 'sakina-dhikr';

  function load() {
    var d = { enabled: false, interval: 30, duration: 6, quiet: true };
    try {
      var j = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (typeof j.enabled === 'boolean') d.enabled = j.enabled;
      if (Number(j.interval) >= 5) d.interval = Number(j.interval);
      if (Number(j.duration) >= 3 && Number(j.duration) <= 8) d.duration = Number(j.duration);
      if (typeof j.quiet === 'boolean') d.quiet = j.quiet;
    } catch (e) {}
    return d;
  }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }

  var statusEl = null;
  function setStatus(allowed, enabled) {
    if (!statusEl) return;
    if (!enabled) { statusEl.textContent = 'مطفأ'; return; }
    statusEl.textContent = allowed ? 'يعمل — تظهر الفقاعة فوق التطبيقات' : 'يحتاج إذن "الظهور فوق التطبيقات"، وإلا ظهر إشعار هادئ بدلاً منها';
  }

  function apply(openPermission) {
    var d = load();
    return P.dhikrConfigure({
      enabled: d.enabled, intervalMin: d.interval, durationSec: d.duration, quiet: d.quiet, texts: TEXTS
    }).then(function (r) {
      var allowed = !r || r.allowed !== false;
      if (d.enabled && !allowed && openPermission) return P.dhikrPermission({ open: true }).then(function () { setStatus(false, true); });
      setStatus(allowed, d.enabled);
    }).catch(function (e) { console.warn('dhikr', e); });
  }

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
  function select(options, value, onChange) {
    var s = document.createElement('select');
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (String(o[0]) === String(value)) op.selected = true;
      s.appendChild(op);
    });
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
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

  function build() {
    var card = document.querySelector('.settings-card');
    if (!card || document.getElementById('floatingDhikrHead')) return;
    var d = load();

    row(card, '<b id="floatingDhikrHead">أذكار عائمة</b><small>فقاعة قصيرة مثل «الله أكبر» تظهر فوق أي تطبيق ثم تختفي</small>');

    row(card, '<b>تفعيل الأذكار العائمة</b><small id="floatingDhikrStatus"></small>', toggle(d.enabled, function (v) {
      var n = load(); n.enabled = v; save(n); apply(true);
    }));
    statusEl = document.getElementById('floatingDhikrStatus');

    row(card, '<b>تكرار الظهور</b><small>كل كم دقيقة تظهر فقاعة</small>', select(
      [[10, 'كل 10 دقائق'], [15, 'كل 15 دقيقة'], [30, 'كل 30 دقيقة'], [60, 'كل ساعة'], [120, 'كل ساعتين']],
      d.interval, function (v) { var n = load(); n.interval = Number(v); save(n); apply(false); }));

    row(card, '<b>مدة بقاء الفقاعة</b><small>ثم تختفي وحدها</small>', select(
      [[4, '4 ثوانٍ'], [6, '6 ثوانٍ'], [8, '8 ثوانٍ']],
      d.duration, function (v) { var n = load(); n.duration = Number(v); save(n); apply(false); }));

    row(card, '<b>إيقاف ليلاً</b><small>لا تظهر من العاشرة مساءً حتى الخامسة صباحاً</small>', toggle(d.quiet, function (v) {
      var n = load(); n.quiet = v; save(n); apply(false);
    }));

    var t = document.createElement('button');
    t.className = 'primary-btn full';
    t.id = 'testFloatingDhikrBtn';
    t.textContent = 'تجربة الفقاعة الآن';
    t.addEventListener('click', function () {
      var n = load();
      P.dhikrTest({ text: TEXTS[Math.floor(Math.random() * TEXTS.length)], durationSec: n.duration }).then(function (r) {
        if (r && r.allowed === false) {
          t.textContent = 'اسمح بـ «الظهور فوق التطبيقات» ثم أعد التجربة';
          P.dhikrPermission({ open: true });
        } else {
          t.textContent = 'اخرج من التطبيق لترى الفقاعة فوق أي تطبيق';
        }
        setTimeout(function () { t.textContent = 'تجربة الفقاعة الآن'; }, 6000);
      }).catch(function (e) { t.textContent = 'تعذرت التجربة'; console.warn(e); });
    });
    card.insertBefore(t, document.getElementById('saveSettingsBtn') || null);

    // حالة الإذن الحالية دون فتح الإعدادات
    P.dhikrPermission({ open: false }).then(function (r) { setStatus(!r || r.allowed !== false, d.enabled); })
      .catch(function () { setStatus(true, d.enabled); });
  }

  function init() {
    // انتظر أن ينتهي native-alarm.js من إضافة صفوفه ثم أضف قسمنا بعدها
    setTimeout(function () { build(); apply(false); }, 400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  document.addEventListener('resume', function () { apply(false); });
})();
