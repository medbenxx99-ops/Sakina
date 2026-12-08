const $ = (id) => document.getElementById(id);
const prayerNames = [
  {key:"Fajr",name:"الفجر",symbol:"☾"},
  {key:"Dhuhr",name:"الظهر",symbol:"☀"},
  {key:"Asr",name:"العصر",symbol:"◉"},
  {key:"Maghrib",name:"المغرب",symbol:"☼"},
  {key:"Isha",name:"العشاء",symbol:"✦"}
];
const defaults = {city:"Blida",country:"Algeria",lead:10,fajrEnabled:true};
let settings = {...defaults};
let timings = null;
let deferredInstallPrompt = null;
let activeTab = "morning";

try { settings = {...defaults,...JSON.parse(localStorage.getItem("sakina-settings")||"{}")}; } catch {}
$("cityInput").value = settings.city;
$("countryInput").value = settings.country;
$("leadMinutes").value = String(settings.lead);
$("fajrAlarmToggle").checked = settings.fajrEnabled;

function cleanTime(value){ return String(value||"").split(" ")[0].slice(0,5); }
function parseTime(value){
  const [h,m] = cleanTime(value).split(":").map(Number);
  return h*60+m;
}
function formatTime(value){
  const [h,m] = cleanTime(value).split(":").map(Number);
  const d = new Date(); d.setHours(h,m,0,0);
  return new Intl.DateTimeFormat("ar-DZ",{hour:"2-digit",minute:"2-digit",hour12:false}).format(d);
}
function todayArabic(){
  return new Intl.DateTimeFormat("ar-DZ",{weekday:"long",year:"numeric",month:"long",day:"numeric"}).format(new Date());
}
function setStatus(message){ $("statusMessage").textContent = message; }

async function loadPrayerTimes(){
  $("prayerList").innerHTML = '<div class="loading">جارٍ جلب مواقيت الصلاة...</div>';
  setStatus("");
  const city = encodeURIComponent(settings.city);
  const country = encodeURIComponent(settings.country);
  const date = new Date();
  const dateString = `${String(date.getDate()).padStart(2,"0")}-${String(date.getMonth()+1).padStart(2,"0")}-${date.getFullYear()}`;
  const url = `https://api.aladhan.com/v1/timingsByCity/${dateString}?city=${city}&country=${country}&method=3`;
  try{
    const response = await fetch(url,{cache:"no-store"});
    if(!response.ok) throw new Error("تعذر الاتصال بمصدر المواقيت");
    const json = await response.json();
    if(json.code !== 200 || !json.data?.timings) throw new Error("لم تصل بيانات المواقيت");
    timings = json.data.timings;
    $("todayLabel").textContent = todayArabic();
    $("cityLabel").textContent = `${settings.city}، ${settings.country}`;
    $("calculationLabel").textContent = "طريقة الحساب: MWL";
    renderPrayerTimes();
    updateNextPrayer();
    setStatus("تم تحديث مواقيت الصلاة بنجاح.");
    scheduleForegroundAlarm();
  }catch(error){
    $("prayerList").innerHTML = '<div class="loading">تعذر تحميل المواقيت. تحقق من الإنترنت واسم المدينة ثم أعد المحاولة.</div>';
    setStatus(error.message);
    $("nextPrayerName").textContent = "المواقيت غير متاحة";
    $("nextPrayerTime").textContent = "--:--";
  }
}
function getPrayerDate(key){
  const [h,m] = cleanTime(timings[key]).split(":").map(Number);
  const d = new Date(); d.setHours(h,m,0,0); return d;
}
function renderPrayerTimes(){
  const now = new Date();
  const current = now.getHours()*60+now.getMinutes();
  let nextKey = null;
  for(const p of prayerNames){ if(parseTime(timings[p.key])>current){nextKey=p.key;break;} }
  $("prayerList").innerHTML = prayerNames.map(p=>{
    const isNext = p.key===nextKey;
    return `<div class="prayer-row ${isNext?"next":""}">
      <div class="prayer-name"><span class="prayer-symbol">${p.symbol}</span>${p.name}${isNext?' <span class="pill">القادمة</span>':""}</div>
      <time class="prayer-time">${formatTime(timings[p.key])}</time>
    </div>`;
  }).join("");
}
function updateNextPrayer(){
  if(!timings) return;
  const now = new Date();
  let next = prayerNames.map(p=>({...p,date:getPrayerDate(p.key)})).find(p=>p.date>now);
  if(!next){
    next = {...prayerNames[0],date:getPrayerDate("Fajr")};
    next.date.setDate(next.date.getDate()+1);
  }
  $("nextPrayerName").textContent = next.name;
  $("nextPrayerTime").textContent = formatTime(`${String(next.date.getHours()).padStart(2,"0")}:${String(next.date.getMinutes()).padStart(2,"0")}`);
  const diff = Math.max(0,next.date-now);
  const hours=Math.floor(diff/3600000), minutes=Math.floor((diff%3600000)/60000), seconds=Math.floor((diff%60000)/1000);
  $("countdown").textContent = `متبقي ${hours} ساعة و${minutes} دقيقة و${seconds} ثانية`;
  renderPrayerTimes();
}
let alarmTimer = null;
function scheduleForegroundAlarm(){
  if(alarmTimer) clearTimeout(alarmTimer);
  if(!timings || !settings.fajrEnabled) return;
  const now = new Date();
  let fajr = getPrayerDate("Fajr");
  if(fajr <= now) fajr.setDate(fajr.getDate()+1);
  const alarmAt = new Date(fajr.getTime()-settings.lead*60000);
  const delay = alarmAt-now;
  if(delay <= 0) return;
  // Browser timers only work reliably while this page remains active.
  alarmTimer = setTimeout(async()=>{
    if("Notification" in window && Notification.permission==="granted"){
      try{
        if("serviceWorker" in navigator){
          const reg=await navigator.serviceWorker.ready;
          await reg.showNotification("حان وقت الاستعداد لصلاة الفجر",{
            body:`بقي ${settings.lead} دقائق على أذان الفجر في ${settings.city}.`,
            icon:"./icons/icon-192.png",badge:"./icons/icon-192.png",
            tag:"sakina-fajr",renotify:true
          });
        }else new Notification("حان وقت الاستعداد لصلاة الفجر",{body:"اقترب أذان الفجر."});
      }catch(e){console.warn(e);}
    }
    // Re-fetch after the scheduled event so the next day's alarm is calculated.
    setTimeout(loadPrayerTimes,60000);
  },delay);
}
async function requestNotifications(){
  if(!("Notification" in window)){ $("permissionText").textContent="هذا المتصفح لا يدعم الإشعارات"; return; }
  const permission=await Notification.requestPermission();
  $("permissionText").textContent=permission==="granted"?"الإشعارات مفعّلة":permission==="denied"?"تم رفض الإشعارات":"لم يتم منح الإذن";
  if(permission==="granted") setStatus("تم تفعيل إذن الإشعارات. اترك التطبيق مفتوحاً للحصول على التنبيه المجدول.");
}
$("permissionBtn").addEventListener("click",requestNotifications);
$("refreshBtn").addEventListener("click",loadPrayerTimes);
$("saveSettingsBtn").addEventListener("click",()=>{
  settings.city=$("cityInput").value.trim()||"Blida";
  settings.country=$("countryInput").value.trim()||"Algeria";
  settings.lead=Number($("leadMinutes").value);
  settings.fajrEnabled=$("fajrAlarmToggle").checked;
  localStorage.setItem("sakina-settings",JSON.stringify(settings));
  loadPrayerTimes();
});
$("fajrAlarmToggle").addEventListener("change",e=>{
  settings.fajrEnabled=e.target.checked;
  localStorage.setItem("sakina-settings",JSON.stringify(settings));
  scheduleForegroundAlarm();
});
$("leadMinutes").addEventListener("change",e=>{
  settings.lead=Number(e.target.value);
  localStorage.setItem("sakina-settings",JSON.stringify(settings));
  scheduleForegroundAlarm();
});
setInterval(()=>{updateNextPrayer();},1000);

const adhkar = {
 morning:[
  ["أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.","مرة واحدة"],
  ["اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ.","مرة واحدة"],
  ["رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا.","3 مرات"],
  ["قُلْ هُوَ اللَّهُ أَحَدٌ، اللَّهُ الصَّمَدُ، لَمْ يَلِدْ وَلَمْ يُولَدْ، وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ.","3 مرات"]
 ],
 evening:[
  ["أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.","مرة واحدة"],
  ["اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ.","مرة واحدة"],
  ["رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا.","3 مرات"],
  ["قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ، مِنْ شَرِّ مَا خَلَقَ، وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ، وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ، وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ.","3 مرات"]
 ],
 wake:[
  ["الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ.","مرة واحدة"],
  ["لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ.","مرة واحدة"]
 ]
};
function renderDhikr(){
  $("dhikrList").innerHTML=adhkar[activeTab].map((item,i)=>`<article class="dhikr-card">
    <p class="dhikr-text">${item[0]}</p>
    <div class="dhikr-bottom"><span>${item[1]}</span><button class="dhikr-count" data-count="${i}" data-left="${item[1].startsWith("3")?3:1}">اضغط للتسبيح · ${item[1].startsWith("3")?3:1}</button></div>
  </article>`).join("");
  document.querySelectorAll(".dhikr-count").forEach(btn=>btn.addEventListener("click",()=>{
    let left=Number(btn.dataset.left)-1; btn.dataset.left=left;
    btn.textContent=left>0?`باقي ${left}`:"اكتمل ✓"; btn.disabled=left===0;
  }));
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));
  btn.classList.add("active"); activeTab=btn.dataset.tab; renderDhikr();
}));
renderDhikr();

window.addEventListener("beforeinstallprompt",e=>{
  e.preventDefault(); deferredInstallPrompt=e; $("installBtn").hidden=false;
});
$("installBtn").addEventListener("click",async()=>{
  if(!deferredInstallPrompt)return;
  deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice;
  deferredInstallPrompt=null; $("installBtn").hidden=true;
});
if("serviceWorker" in navigator){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error));
}
if("Notification" in window){
  $("permissionText").textContent=Notification.permission==="granted"?"الإشعارات مفعّلة":Notification.permission==="denied"?"تم رفض الإشعارات":"لم يتم طلب الإذن بعد";
}
loadPrayerTimes();
