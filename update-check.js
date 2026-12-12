/* Rijal Al-Fajr - in-app update check (Android APK only).
   version.js defines window.SAKINA_VERSION (the N in 1.0.N); the latest GitHub release body holds "build: N". */
(function () {
  var V = Number(window.SAKINA_VERSION || 0);
  var VN = window.SAKINA_VERSION_NAME || ('1.0.' + V);
  function fmt(n) { return '1.0.' + n; }
  var C = window.Capacitor;
  var native = !!(C && C.isNativePlatform && C.isNativePlatform());
  if (!V) return;
  if (!native) { // الويب/PWA: نعرض رقم النسخة فقط دون فحص التحديث
    var showOnly = function () { var r = $('versionRow'); if (!r) return; r.hidden = false; $('versionLabel').textContent = 'نسخة ' + VN; var b = $('checkUpdateBtn'); if (b) b.hidden = true; };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showOnly); else showOnly();
    return;
  }

  var API = 'https://api.github.com/repos/medbenxx99-ops/Sakina/releases/tags/latest';
  var downloadUrl = '';
  var lastCheck = 0;

  function $(id) { return document.getElementById(id); }

  function openDownload() {
    if (!downloadUrl) return;
    var P = C.Plugins && C.Plugins.SakinaAlarm;
    if (P && P.openUrl) P.openUrl({ url: downloadUrl }).catch(function () { window.open(downloadUrl, '_blank'); });
    else window.open(downloadUrl, '_blank');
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
        $('updateText').textContent = 'يتوفر تحديث جديد (النسخة ' + fmt(latest) + ')';
        $('updateBar').hidden = false;
        if (label) label.textContent = 'نسخة ' + VN + ' · يتوفر تحديث (النسخة ' + fmt(latest) + ')';
      } else {
        $('updateBar').hidden = true;
        if (label) label.textContent = 'نسخة ' + VN + ' · أنت على آخر نسخة';
      }
    }).catch(function () {
      if (manual && label) label.textContent = 'نسخة ' + VN + ' · تعذر الفحص، تأكد من الإنترنت';
    });
  }

  function init() {
    $('versionRow').hidden = false;
    $('versionLabel').textContent = 'نسخة ' + VN;
    $('updateBtn').addEventListener('click', openDownload);
    $('checkUpdateBtn').addEventListener('click', function () { check(true); });
    check(false);
    // أعد الفحص عند الرجوع للتطبيق (مرة كل ساعة على الأكثر)
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - lastCheck > 3600000) check(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
