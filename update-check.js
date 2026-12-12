/* Rijal Al-Fajr - in-app update check.
   version.js defines window.SAKINA_VERSION (the N in 1.0.N).
   APK: the latest GitHub release body holds "build: N" -> top banner + one system notification per new version.
   Web/PWA: compares against the network copy of version.js -> top banner with a reload button. */
(function () {
  var V = Number(window.SAKINA_VERSION || 0);
  var VN = window.SAKINA_VERSION_NAME || ('1.0.' + V);
  var C = window.Capacitor;
  var native = !!(C && C.isNativePlatform && C.isNativePlatform());
  if (!V) return;

  var API = 'https://api.github.com/repos/medbenxx99-ops/Sakina/releases/tags/latest';
  var MIN_GAP = 5 * 60 * 1000;        // أقل فاصل بين فحصين تلقائيين
  var downloadUrl = '';
  var lastCheck = 0;

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return '1.0.' + n; }

  function showBar(text) {
    var b = $('updateBar'); if (!b) return;
    $('updateText').textContent = text;
    b.hidden = false;
  }
  function hideBar() { var b = $('updateBar'); if (b) b.hidden = true; }

  /* ---------- APK ---------- */
  function openDownload() {
    if (!downloadUrl) return;
    var P = C.Plugins && C.Plugins.SakinaAlarm;
    if (P && P.openUrl) P.openUrl({ url: downloadUrl }).catch(function () { window.open(downloadUrl, '_blank'); });
    else window.open(downloadUrl, '_blank');
  }

  // إشعار نظام واحد لكل نسخة جديدة (يظهر حتى لو كان التطبيق في الخلفية عند اكتشاف التحديث)
  function notifyOnce(latest) {
    var LN = C.Plugins && C.Plugins.LocalNotifications;
    if (!LN) return;
    try { if (localStorage.getItem('sakina-update-notified') === String(latest)) return; } catch (e) {}
    LN.checkPermissions().then(function (p) {
      if (!p || p.display !== 'granted') return;
      return LN.schedule({ notifications: [{
        id: 7001,
        title: 'تحديث جديد لتطبيق رجال الفجر',
        body: 'النسخة ' + fmt(latest) + ' متاحة. افتح التطبيق واضغط «تحديث الآن».'
      }] }).then(function () {
        try { localStorage.setItem('sakina-update-notified', String(latest)); } catch (e) {}
      });
    }).catch(function () {});
  }

  function check(manual) {
    var label = $('versionLabel');
    if (manual && label) label.textContent = 'جارٍ الفحص...';
    lastCheck = Date.now();
    fetch(API, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (j) {
      var m = /build:\s*(\d+)/.exec(j.body || '');
      var latest = m ? Number(m[1]) : 0;
      var asset = (j.assets || []).filter(function (a) { return /\.apk$/i.test(a.name); })[0];
      if (latest > V && asset) {
        downloadUrl = asset.browser_download_url;
        showBar('يتوفر تحديث جديد (النسخة ' + fmt(latest) + ')');
        if (label) label.textContent = 'نسخة ' + VN + ' · يتوفر تحديث (النسخة ' + fmt(latest) + ')';
        notifyOnce(latest);
      } else {
        hideBar();
        if (label) label.textContent = 'نسخة ' + VN + ' · أنت على آخر نسخة';
      }
    }).catch(function () {
      if (manual && label) label.textContent = 'نسخة ' + VN + ' · تعذر الفحص، تأكد من الإنترنت';
    });
  }

  /* ---------- الويب / PWA ---------- */
  function reloadApp() {
    var done = function () { setTimeout(function () { location.reload(); }, 1200); };
    if (!('serviceWorker' in navigator)) { location.reload(); return; }
    navigator.serviceWorker.getRegistration().then(function (r) { return r ? r.update() : null; }).then(done, done);
  }
  function webCheck() {
    lastCheck = Date.now();
    // nc= يتجاوز كاش الـ service worker (انظر sw.js) فنقرأ النسخة الحقيقية من الشبكة
    fetch('./version.js?nc=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.text();
    }).then(function (t) {
      var m = /SAKINA_VERSION\s*=\s*(\d+)/.exec(t);
      var latest = m ? Number(m[1]) : 0;
      if (latest > V) showBar('يتوفر تحديث جديد (النسخة ' + fmt(latest) + ')');
      else hideBar();
    }).catch(function () {});
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {});
  }

  function init() {
    var row = $('versionRow');
    if (row) { row.hidden = false; $('versionLabel').textContent = 'نسخة ' + VN; }
    var run;
    if (native) {
      $('updateBtn').addEventListener('click', openDownload);
      $('checkUpdateBtn').addEventListener('click', function () { check(true); });
      run = function () { check(false); };
    } else {
      var b = $('checkUpdateBtn'); if (b) b.hidden = true;
      $('updateBtn').addEventListener('click', reloadApp);
      run = webCheck;
    }
    run();
    // أعد الفحص تلقائياً عند الرجوع للتطبيق وكل نصف ساعة أثناء فتحه
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - lastCheck > MIN_GAP) run();
    });
    setInterval(function () { if (!document.hidden) run(); }, 30 * 60 * 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
