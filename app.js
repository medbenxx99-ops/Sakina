const $ = (id) => document.getElementById(id);
const prayerNames = [
  {key:"Fajr",name:"الفجر",symbol:"☾"},
  {key:"Dhuhr",name:"الظهر",symbol:"☀"},
  {key:"Asr",name:"العصر",symbol:"◉"},
  {key:"Maghrib",name:"المغرب",symbol:"☼"},
  {key:"Isha",name:"العشاء",symbol:"✦"}
];
const defaults = {city:"Blida",country:"Algeria",label:"البليدة، الجزائر",lat:36.47,lon:2.83,tz:"Africa/Algiers",wilaya:"09",lead:10,fajrEnabled:true,onboarded:false,method:"3"};
let settings = {...defaults};
let timings = null;
let deferredInstallPrompt = null;
let activeTab = "morning";

try { settings = {...defaults,...JSON.parse(localStorage.getItem("sakina-settings")||"{}")}; } catch {}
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
function saveSettings(){
  try{ localStorage.setItem("sakina-settings",JSON.stringify(settings)); }catch{}
  window.dispatchEvent(new Event("sakina-settings-changed"));
}
function locationLabel(){ return settings.label || `${settings.city}، ${settings.country}`; }
function methodId(){ return Number(settings.method)===19 ? 19 : 3; }
function methodName(){ return methodId()===19 ? "وزارة الشؤون الدينية الجزائرية" : "MWL"; }
function todayStr(){
  const d = new Date();
  return `${String(d.getDate()).padStart(2,"0")}-${String(d.getMonth()+1).padStart(2,"0")}-${d.getFullYear()}`;
}
function timingsUrl(dateString, method = methodId()){
  if(settings.lat!=null && settings.lon!=null){
    const tz = settings.tz ? `&timezonestring=${encodeURIComponent(settings.tz)}` : "";
    return `https://api.aladhan.com/v1/timings/${dateString}?latitude=${settings.lat}&longitude=${settings.lon}&method=${method}${tz}`;
  }
  return `https://api.aladhan.com/v1/timingsByCity/${dateString}?city=${encodeURIComponent(settings.city)}&country=${encodeURIComponent(settings.country)}&method=${method}`;
}
function setStatus(message){ $("statusMessage").textContent = message; }

async function loadPrayerTimes(){
  $("prayerList").innerHTML = '<div class="loading">جارٍ جلب مواقيت الصلاة...</div>';
  setStatus("");
  const date = new Date();
  const dateString = `${String(date.getDate()).padStart(2,"0")}-${String(date.getMonth()+1).padStart(2,"0")}-${date.getFullYear()}`;
  const url = timingsUrl(dateString);
  try{
    const response = await fetch(url,{cache:"no-store"});
    if(!response.ok) throw new Error("تعذر الاتصال بمصدر المواقيت");
    const json = await response.json();
    if(json.code !== 200 || !json.data?.timings) throw new Error("لم تصل بيانات المواقيت");
    timings = json.data.timings;
    $("todayLabel").textContent = todayArabic();
    $("cityLabel").textContent = locationLabel(); $("locationLabel").textContent = locationLabel();
    $("calculationLabel").textContent = `طريقة الحساب: ${methodName()}`;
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
  if(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return; // المنبه الأصلي يتكفل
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
  settings.lead=Number($("leadMinutes").value);
  settings.fajrEnabled=$("fajrAlarmToggle").checked;
  saveSettings();
  loadPrayerTimes();
});
$("fajrAlarmToggle").addEventListener("change",e=>{
  settings.fajrEnabled=e.target.checked;
  saveSettings();
  scheduleForegroundAlarm();
});
$("leadMinutes").addEventListener("change",e=>{
  settings.lead=Number(e.target.value);
  saveSettings();
  scheduleForegroundAlarm();
});

/* ===== طريقة الحساب ومقارنة الرزنامة الجزائرية ===== */
$("methodSelect").value = String(methodId());
$("methodSelect").addEventListener("change",e=>{
  settings.method = e.target.value;
  saveSettings();
  loadPrayerTimes();
});
async function fetchMethodTimings(method){
  const r = await fetch(timingsUrl(todayStr(),method),{cache:"no-store"});
  if(!r.ok) throw new Error("http");
  const j = await r.json();
  if(j.code!==200 || !j.data?.timings) throw new Error("data");
  return j.data;
}
$("compareBtn").addEventListener("click",async()=>{
  const box = $("compareBox");
  box.hidden = false;
  box.innerHTML = '<div class="loading">جارٍ المقارنة...</div>';
  try{
    const [a,b] = await Promise.all([fetchMethodTimings(3),fetchMethodTimings(19)]);
    let maxDiff = 0;
    const rows = prayerNames.map(p=>{
      const ta = cleanTime(a.timings[p.key]), tb = cleanTime(b.timings[p.key]);
      const diff = parseTime(tb)-parseTime(ta);
      maxDiff = Math.max(maxDiff,Math.abs(diff));
      const cls = diff===0 ? "same" : "diff";
      return `<tr><td>${p.name}</td><td>${ta}</td><td>${tb}</td><td class="${cls}">${diff===0?"0":(diff>0?"+":"")+diff}</td></tr>`;
    }).join("");
    const nameA = a.meta?.method?.name || "MWL";
    const nameB = b.meta?.method?.name || "الجزائرية";
    const verdict = maxDiff===0 ? "الطريقتان متطابقتان اليوم." : `أكبر فرق اليوم ${maxDiff} دقيقة.`;
    box.innerHTML = `<table class="cmp-table"><thead><tr><th>الصلاة</th><th>MWL</th><th>الجزائرية</th><th>الفرق (د)</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="cmp-note"><b>${verdict}</b><br>MWL: ${nameA}<br>الجزائرية: ${nameB}<br>قارن الأرقام برزنامة الوزارة أو رزنامة مسجدك، واختر الطريقة الأقرب في الإعدادات.</p>`;
  }catch{
    box.innerHTML = '<p class="cmp-note">تعذرت المقارنة، تأكد من الاتصال بالإنترنت وحاول مرة أخرى.</p>';
  }
});

/* ===== اختيار البلد والولاية ===== */
function fillSelect(el,items,valueFn,textFn){ el.innerHTML = items.map(i=>`<option value="${valueFn(i)}">${textFn(i)}</option>`).join(""); }
fillSelect($("obCountry"),COUNTRIES,c=>c[0],c=>c[1]);
fillSelect($("obWilaya"),WILAYAS,w=>w[0],w=>`${w[0]} - ${w[1]}`);
function syncOnboardingFields(){
  const dz = $("obCountry").value==="Algeria";
  $("obWilayaRow").hidden = !dz;
  $("obCityRow").hidden = dz;
  $("obError").textContent = "";
}
$("obCountry").addEventListener("change",syncOnboardingFields);
function openOnboarding(first){
  $("obCountry").value = settings.country && COUNTRIES.some(c=>c[0]===settings.country) ? settings.country : "Algeria";
  if(settings.wilaya) $("obWilaya").value = settings.wilaya;
  $("obCity").value = settings.country!=="Algeria" ? (settings.city||"") : "";
  syncOnboardingFields();
  $("obClose").hidden = first;
  $("onboarding").hidden = false;
  document.body.style.overflow = "hidden";
}
function closeOnboarding(){ $("onboarding").hidden = true; document.body.style.overflow = ""; }
$("obClose").addEventListener("click",closeOnboarding);
$("changeLocationBtn").addEventListener("click",()=>openOnboarding(false));
$("obStart").addEventListener("click",()=>{
  const country = $("obCountry").value;
  if(country==="Algeria"){
    const w = WILAYAS.find(x=>x[0]===$("obWilaya").value) || WILAYAS[8];
    Object.assign(settings,{country:"Algeria",city:w[2],label:`${w[1]}، الجزائر`,lat:w[3],lon:w[4],tz:"Africa/Algiers",wilaya:w[0]});
  }else{
    const city = $("obCity").value.trim();
    if(!city){ $("obError").textContent = "اكتب اسم المدينة بالإنجليزية (مثال: Paris)"; return; }
    const ar = COUNTRIES.find(c=>c[0]===country)[1];
    Object.assign(settings,{country,city,label:`${city}، ${ar}`,lat:null,lon:null,tz:null,wilaya:null});
  }
  settings.onboarded = true;
  saveSettings();
  closeOnboarding();
  loadPrayerTimes();
});
if(!settings.onboarded) openOnboarding(true);
setInterval(()=>{updateNextPrayer();},1000);

function todayKey(){const d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
function loadProgress(){
  try{const j=JSON.parse(localStorage.getItem("sakina-adhkar-progress")||"{}");
    if(j.day===todayKey()&&j.data) return j;}catch{}
  return {day:todayKey(),data:{}};
}
let dhikrProgress=loadProgress();
function saveProgress(){ try{localStorage.setItem("sakina-adhkar-progress",JSON.stringify(dhikrProgress));}catch{} }
function doneCount(tab,i){ return (dhikrProgress.data[tab]&&dhikrProgress.data[tab][i])||0; }
function updateDhikrCard(card,item,i){
  const total=item[2], done=Math.min(doneCount(activeTab,i),total), left=total-done;
  const complete=left===0;
  card.classList.toggle("done",complete);
  card.classList.toggle("progress",!complete&&done>0);
  card.style.setProperty("--p",(done/total*100)+"%");
  card.setAttribute("aria-pressed",complete?"true":"false");
  const badge=card.querySelector(".dhikr-count");
  badge.textContent=complete?"✓ اكتمل":(total>1?`باقي ${left} من ${total}`:"المس للقراءة");
}
function updateDhikrSummary(){
  const list=adhkar[activeTab];
  const n=list.filter((it,i)=>doneCount(activeTab,i)>=it[2]).length;
  $("dhikrSummary").textContent=n===list.length?`✓ اكتملت جميع الأذكار (${n}/${list.length})`:`المكتمل: ${n} من ${list.length}`;
  $("dhikrSummary").classList.toggle("all-done",n===list.length);
}
function renderDhikr(){
  dhikrProgress=loadProgress();
  const list=adhkar[activeTab];
  $("dhikrList").innerHTML=list.map((item,i)=>`<article class="dhikr-card" role="button" tabindex="0" data-i="${i}">
    <p class="dhikr-text">${item[0]}</p>
    <div class="dhikr-bottom"><span>${item[1]}</span><span class="dhikr-count"></span></div>
  </article>`).join("");
  const cards=document.querySelectorAll(".dhikr-card");
  cards.forEach(card=>{
    const i=Number(card.dataset.i), item=list[i];
    updateDhikrCard(card,item,i);
    const tap=()=>{
      if(doneCount(activeTab,i)>=item[2]) return;
      dhikrProgress.data[activeTab]=dhikrProgress.data[activeTab]||{};
      dhikrProgress.data[activeTab][i]=doneCount(activeTab,i)+1;
      saveProgress();
      card.classList.remove("tap"); void card.offsetWidth; card.classList.add("tap");
      updateDhikrCard(card,item,i); updateDhikrSummary();
      try{ navigator.vibrate&&navigator.vibrate(doneCount(activeTab,i)>=item[2]?[30,40,30]:12); }catch{}
    };
    card.addEventListener("click",tap);
    card.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){e.preventDefault();tap();} });
  });
  updateDhikrSummary();
}
$("dhikrReset").addEventListener("click",()=>{
  if(!confirm("إعادة عدّ هذه المجموعة من الأذكار؟")) return;
  delete dhikrProgress.data[activeTab]; saveProgress(); renderDhikr();
});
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
document.querySelectorAll(".main-tab").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".main-tab").forEach(b=>b.classList.remove("active"));
  btn.classList.add("active");
  $("view-prayer").hidden = btn.dataset.view!=="prayer";
  $("view-adhkar").hidden = btn.dataset.view!=="adhkar";
  window.scrollTo({top:0});
}));
loadPrayerTimes();


/* ===== الوضع الداكن / الفاتح ===== */
function applyTheme(t){
  if(t==="light") document.documentElement.setAttribute("data-theme","light");
  else document.documentElement.removeAttribute("data-theme");
  const m=document.querySelector('meta[name="theme-color"]'); if(m) m.content=t==="light"?"#f4efe3":"#101827";
  const b=$("themeBtn"); if(b){ b.textContent=t==="light"?"🌙":"☀️"; b.title=t==="light"?"الوضع الداكن":"الوضع الفاتح"; }
}
(function(){
  let t="dark"; try{ t=localStorage.getItem("sakina-theme")==="light"?"light":"dark"; }catch{}
  applyTheme(t);
  $("themeBtn").addEventListener("click",()=>{
    t=t==="light"?"dark":"light";
    try{ localStorage.setItem("sakina-theme",t); }catch{}
    applyTheme(t);
  });
})();
