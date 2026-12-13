const $ = (id) => document.getElementById(id);
const SVG = {
  Fajr:'<svg viewBox="0 0 32 32"><path d="M5 24h22M9 24a7 7 0 0 1 14 0M16 8v4M7.5 13.5l2.5 2.5M24.5 13.5 22 16"/></svg>',
  Dhuhr:'<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="5.5"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M7.5 24.5l2.8-2.8M21.7 10.3l2.8-2.8"/></svg>',
  Asr:'<svg viewBox="0 0 32 32"><path d="M5 25h22M9 25a7 7 0 0 1 14 0M16 6v4M5.5 15l3 1.5M26.5 15l-3 1.5M10 9.5l2 2.5M22 9.5 20 12"/></svg>',
  Maghrib:'<svg viewBox="0 0 32 32"><path d="M4 25h24M8 25a8 8 0 0 1 16 0M12 8l4 4 4-4M16 12V5"/></svg>',
  Isha:'<svg viewBox="0 0 32 32"><path d="M23 19.5A9.5 9.5 0 0 1 12.5 9 9.5 9.5 0 1 0 23 19.5z"/></svg>',
  Sunrise:'<svg viewBox="0 0 32 32"><path d="M4 25h24M9 25a7 7 0 0 1 14 0M16 6v8M12.5 9.5 16 6l3.5 3.5M5.5 15l2.5 2.5M26.5 15 24 17.5"/></svg>'
};
const prayerNames = [
  {key:"Fajr",name:"الفجر"},
  {key:"Dhuhr",name:"الظهر"},
  {key:"Asr",name:"العصر"},
  {key:"Maghrib",name:"المغرب"},
  {key:"Isha",name:"العشاء"}
];
// للعرض فقط: الشروق ليس صلاة، فلا يدخل في العد التنازلي ولا في «القادمة»
const timeItems = [prayerNames[0],{key:"Sunrise",name:"الشروق"},...prayerNames.slice(1)];
const defaults = {city:"Blida",country:"Algeria",label:"البليدة، الجزائر",lat:36.47,lon:2.83,tz:"Africa/Algiers",wilaya:"09",lead:10,fajrEnabled:true,onboarded:false,method:"3"};
let settings = {...defaults};
let timings = null;
let deferredInstallPrompt = null;
let activeTab = "morning";

try { settings = {...defaults,...JSON.parse(localStorage.getItem("sakina-settings")||"{}")}; } catch {}
if(![5,10,15,20].includes(Number(settings.lead))) settings.lead = 10; // خيار 30 دقيقة أُلغي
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
function gregorianArabic(){
  return new Intl.DateTimeFormat("ar-DZ-u-nu-latn",{weekday:"long",year:"numeric",month:"long",day:"numeric"}).format(new Date());
}
function hijriFallback(){
  try{ return new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura-nu-latn",{day:"numeric",month:"long",year:"numeric"}).format(new Date()); }catch{ return ""; }
}
function hijriFromApi(h){
  if(!h || !h.month) return hijriFallback();
  return `${Number(h.day)} ${h.month.ar} ${h.year} هـ`;
}
function setDates(hijri){
  const hj = (hijri||hijriFallback()).replace(/\s*هـ?$/,"")+" هـ";
  const gr = gregorianArabic()+" م";
  ["hijriDate","hijriDate2"].forEach(i=>{ if($(i)) $(i).textContent = hj; });
  ["gregDate","gregDate2"].forEach(i=>{ if($(i)) $(i).textContent = gr; });
}
function toast(msg){
  const t=$("toast"); t.textContent=msg; t.hidden=false;
  clearTimeout(toast._t); toast._t=setTimeout(()=>{t.hidden=true;},2200);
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
    setDates(hijriFromApi(json.data.date && json.data.date.hijri));
    $("cityLabel").textContent = locationLabel(); $("cityLabel2").textContent = locationLabel(); $("locationLabel").textContent = locationLabel();
    $("calculationLabel").textContent = `طريقة الحساب: ${methodName()}`;
    renderPrayerTimes();
    updateNextPrayer();
    setStatus("تم تحديث مواقيت الصلاة بنجاح.");
    scheduleForegroundAlarm();
  }catch(error){
    const fail = '<div class="loading">تعذر تحميل المواقيت. تحقق من الإنترنت واسم المدينة ثم أعد المحاولة.</div>';
    $("prayerList").innerHTML = fail; $("homeTimes").innerHTML = fail;
    setStatus(error.message);
    $("nextPrayerName").textContent = "المواقيت غير متاحة";
    $("nextPrayerTime").textContent = "--:--";
  }
}
function getPrayerDate(key){
  const [h,m] = cleanTime(timings[key]).split(":").map(Number);
  const d = new Date(); d.setHours(h,m,0,0); return d;
}
let renderedNext = null;
function nextKeyNow(){
  const now = new Date(), current = now.getHours()*60+now.getMinutes();
  for(const p of prayerNames){ if(parseTime(timings[p.key])>current) return p.key; }
  return "Fajr";
}
function renderPrayerTimes(){
  const nextKey = nextKeyNow();
  renderedNext = nextKey;
  $("prayerList").innerHTML = timeItems.filter(p=>timings[p.key]).map(p=>{
    const isNext = p.key===nextKey;
    return `<div class="prayer-row ${isNext?"next":""}">
      <div class="prayer-name"><span class="prayer-symbol">${SVG[p.key]}</span>${p.name}${isNext?' <span class="pill">القادمة</span>':""}</div>
      <time class="prayer-time">${formatTime(timings[p.key])}</time>
    </div>`;
  }).join("");
  $("homeTimes").innerHTML = timeItems.filter(p=>timings[p.key]).map(p=>`<div class="time-chip ${p.key===nextKey?"active":""}">
      <span class="tc-ic">${SVG[p.key]}</span><span class="tc-name">${p.name}</span><b>${formatTime(timings[p.key])}</b></div>`).join("");
}
function pad2(n){ return String(n).padStart(2,"0"); }
const RING_C = 2*Math.PI*52;
function updateNextPrayer(){
  if(!timings) return;
  const now = new Date();
  const list = prayerNames.map(p=>({...p,date:getPrayerDate(p.key)}));
  let idx = list.findIndex(p=>p.date>now);
  let next, prev, after;
  if(idx===-1){
    next = {...list[0],date:new Date(list[0].date.getTime()+86400000)};
    prev = list[4]; after = list[1];
  }else{
    next = list[idx];
    prev = idx>0 ? list[idx-1] : {...list[4],date:new Date(list[4].date.getTime()-86400000)};
    after = list[(idx+1)%5];
  }
  $("nextPrayerName").textContent = next.name;
  $("nextPrayerTime").textContent = formatTime(`${pad2(next.date.getHours())}:${pad2(next.date.getMinutes())}`);
  const diff = Math.max(0,next.date-now);
  const h=Math.floor(diff/3600000), m=Math.floor((diff%3600000)/60000), sec=Math.floor((diff%60000)/1000);
  $("countdown").textContent = `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  $("prevPrayerName").textContent = prev.name;
  $("afterPrayerName").textContent = after.name;
  const total = next.date-prev.date, done = Math.min(1,Math.max(0,(now-prev.date)/total));
  $("ringFg").style.strokeDasharray = RING_C;
  $("ringFg").style.strokeDashoffset = RING_C*(1-done);
  if(renderedNext!==next.key) renderPrayerTimes();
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
function updateGreeting(){
  const el=document.getElementById("greeting"); if(!el) return;
  const h=new Date().getHours();
  const g=h>=4&&h<12?"صباح النور":h>=12&&h<17?"طاب يومك":h>=17&&h<21?"مساء النور":"طابت ليلتك";
  const t=g+"، حيّ على الصلاة";
  if(el.textContent!==t) el.textContent=t;
}
updateGreeting();
setInterval(()=>{updateNextPrayer();updateGreeting();},1000);

function todayKey(){const d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
function loadProgress(){
  try{const j=JSON.parse(localStorage.getItem("sakina-adhkar-progress")||"{}");
    if(j.day===todayKey()&&j.data) return j;}catch{}
  return {day:todayKey(),data:{}};
}
let dhikrProgress=loadProgress();
function saveProgress(){ try{localStorage.setItem("sakina-adhkar-progress",JSON.stringify(dhikrProgress));}catch{} }
function doneCount(tab,i){ return (dhikrProgress.data[tab]&&dhikrProgress.data[tab][i])||0; }
/* ===== الأذكار: قائمة الأقسام + شاشة الذكر بعدّاد دائري ===== */
const ADK_CATS=[["morning","أذكار الصباح"],["evening","أذكار المساء"],["sleep","أذكار النوم"],["wake","أذكار الاستيقاظ"],["afterprayer","أذكار بعد الصلاة"],["daily","أذكار يومية"],["dua","أدعية"]];
let adkIdx=0, adkTimer=null;
function catDoneCount(tab){ return adhkar[tab].filter((it,i)=>doneCount(tab,i)>=it[2]).length; }
function showAdhkarList(){
  clearTimeout(adkTimer);
  $("adhkarDetailView").hidden=true; $("adhkarListView").hidden=false;
  renderAdhkarList();
}
function renderAdhkarList(){
  dhikrProgress=loadProgress();
  let all=0, done=0;
  $("adhkarCats").innerHTML=ADK_CATS.map(([tab,title])=>{
    const total=adhkar[tab].length, n=catDoneCount(tab);
    all+=total; done+=n;
    return `<button class="adk-cat card${n===total?" complete":""}" type="button" data-tab="${tab}">
      <div class="adk-cat-top"><div><b>${title}</b><small>${n} من ${total} ذكر</small></div><span class="adk-chev" aria-hidden="true">‹</span></div>
      <div class="adk-bar"><i style="width:${total?n/total*100:0}%"></i></div></button>`;
  }).join("");
  $("adhkarCats").querySelectorAll(".adk-cat").forEach(btn=>btn.addEventListener("click",()=>openCat(btn.dataset.tab)));
  const pct=all?Math.round(done/all*100):0;
  $("adkDailyText").textContent=`${done} من ${all} ذكر · ${pct}%`;
  $("adkDailyBar").style.width=pct+"%";
}
function openCat(tab,startAt){
  activeTab=tab; dhikrProgress=loadProgress();
  const list=adhkar[tab];
  let i=typeof startAt==="number"?startAt:list.findIndex((it,k)=>doneCount(tab,k)<it[2]);
  adkIdx=i<0?0:i;
  $("adhkarListView").hidden=true; $("adhkarDetailView").hidden=false;
  renderDetail(); window.scrollTo({top:0});
}
function renderDetail(){
  const tab=activeTab, list=adhkar[tab], item=list[adkIdx], total=item[2];
  const done=Math.min(doneCount(tab,adkIdx),total), complete=done>=total;
  const doneItems=catDoneCount(tab);
  $("adkTitle").textContent=(ADK_CATS.find(c=>c[0]===tab)||[0,""])[1];
  $("adkPos").textContent=`${adkIdx+1} من ${list.length}`;
  $("adkLeft").textContent=doneItems===list.length?"✓ اكتملت الأذكار":`${list.length-doneItems} متبقي`;
  $("adkBar").style.width=(doneItems/list.length*100)+"%";
  const t=$("adkText"); t.textContent=item[0]; t.classList.toggle("long",item[0].length>220);
  $("adkNote").textContent=item[1];
  $("adkCount").textContent=complete?"✓":done;
  $("adkTapLbl").textContent=complete?(adkIdx<list.length-1?"اكتمل · التالي":"اكتمل"):"انقر للعد";
  $("adkNeed").textContent=`العدد المطلوب: ${total}`;
  const tap=$("adkTap"); tap.classList.toggle("done",complete); tap.style.setProperty("--p",(done/total*100));
  $("adkPrev").disabled=adkIdx<=0; $("adkNext").disabled=adkIdx>=list.length-1;
}
function adkGo(i){
  clearTimeout(adkTimer);
  const n=adhkar[activeTab].length;
  if(i<0||i>=n) return;
  adkIdx=i; renderDetail();
}
function adkTap(){
  const tab=activeTab, list=adhkar[tab], item=list[adkIdx], total=item[2];
  if(doneCount(tab,adkIdx)>=total){ if(adkIdx<list.length-1) adkGo(adkIdx+1); return; }
  dhikrProgress.data[tab]=dhikrProgress.data[tab]||{};
  dhikrProgress.data[tab][adkIdx]=doneCount(tab,adkIdx)+1;
  saveProgress();
  const btn=$("adkTap"); btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
  const complete=doneCount(tab,adkIdx)>=total;
  renderDetail();
  try{ navigator.vibrate&&navigator.vibrate(complete?[30,40,30]:12); }catch{}
  if(complete){
    if(catDoneCount(tab)===list.length) toast("تقبّل الله — اكتملت "+$("adkTitle").textContent);
    else if(adkIdx<list.length-1){ const at=adkIdx; adkTimer=setTimeout(()=>{ if(adkIdx===at&&!$("adhkarDetailView").hidden) adkGo(at+1); },650); }
  }
}
$("adkTap").addEventListener("click",adkTap);
$("adkPrev").addEventListener("click",()=>adkGo(adkIdx-1));
$("adkNext").addEventListener("click",()=>adkGo(adkIdx+1));
$("adkBack").addEventListener("click",showAdhkarList);
$("adkReset").addEventListener("click",()=>{
  if(dhikrProgress.data[activeTab]) delete dhikrProgress.data[activeTab][adkIdx];
  saveProgress(); clearTimeout(adkTimer); renderDetail();
});
$("adkResetAll").addEventListener("click",()=>{
  if(!confirm("إعادة عدّ هذه المجموعة من الأذكار؟")) return;
  delete dhikrProgress.data[activeTab]; saveProgress(); clearTimeout(adkTimer); adkIdx=0; renderDetail();
});
showAdhkarList();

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
function showView(v){
  document.querySelectorAll(".view").forEach(el=>{ el.hidden = el.id!=="view-"+v; });
  const navKey = (v==="tasbih"||v==="wird") ? "home" : v;
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===navKey));
  window.scrollTo({top:0});
}
document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>{ if(btn.dataset.view==="adhkar") showAdhkarList(); showView(btn.dataset.view); }));
function openAdhkarTab(tab){
  showView("adhkar"); openCat(tab);
}
$("quickAdhkar").addEventListener("click",()=>openAdhkarTab(new Date().getHours()<15?"morning":"evening"));
$("quickWird").addEventListener("click",()=>{ if(window.openWird) window.openWird(); else toast("تعذر فتح الورد"); });
$("quickTasbih").addEventListener("click",()=>showView("tasbih"));
$("tasbihBack").addEventListener("click",()=>showView("home"));
setDates();

/* ===== المسبحة الإلكترونية ===== */
const TASBIH_PHRASES = ["سبحان الله","الحمد لله","الله أكبر","لا إله إلا الله","أستغفر الله"];
const TASBIH_TARGETS = [33,99,100,0];
function tasbihLoad(){
  let j={}; try{ j=JSON.parse(localStorage.getItem("sakina-tasbih")||"{}"); }catch{}
  const day = todayKey();
  return {count:j.count||0,target:TASBIH_TARGETS.includes(j.target)?j.target:33,rounds:j.rounds||0,phrase:j.phrase||0,vib:j.vib!==false,
    today:j.day===day?(j.today||0):0,day};
}
let tasbih = tasbihLoad();
function tasbihSave(){ try{ localStorage.setItem("sakina-tasbih",JSON.stringify(tasbih)); }catch{} }
const T_C = 2*Math.PI*90;
function tasbihRender(){
  $("tasbihCount").textContent = tasbih.count;
  $("tasbihTarget").textContent = tasbih.target ? `من ${tasbih.target}` : "عدّ مفتوح";
  $("tasbihRounds").textContent = tasbih.rounds;
  $("tasbihToday").textContent = tasbih.today;
  $("tasbihVib").checked = tasbih.vib;
  const frac = tasbih.target ? Math.min(1,tasbih.count/tasbih.target) : (tasbih.count%100)/100;
  $("tasbihRing").style.strokeDasharray = T_C;
  $("tasbihRing").style.strokeDashoffset = T_C*(1-frac);
  $("tasbihPhrases").innerHTML = TASBIH_PHRASES.map((p,i)=>`<button type="button" class="t-chip ${i===tasbih.phrase?"active":""}" data-i="${i}">${p}</button>`).join("");
  $("tasbihTargets").innerHTML = TASBIH_TARGETS.map(t=>`<button type="button" class="t-chip ${t===tasbih.target?"active":""}" data-t="${t}">${t?t:"∞"}</button>`).join("");
}
$("tasbihPhrases").addEventListener("click",e=>{
  const b=e.target.closest("[data-i]"); if(!b) return;
  tasbih.phrase=Number(b.dataset.i); tasbihSave(); tasbihRender();
});
$("tasbihTargets").addEventListener("click",e=>{
  const b=e.target.closest("[data-t]"); if(!b) return;
  tasbih.target=Number(b.dataset.t); tasbih.count=0; tasbihSave(); tasbihRender();
});
$("tasbihTap").addEventListener("click",()=>{
  if(tasbih.day!==todayKey()){ tasbih.day=todayKey(); tasbih.today=0; }
  tasbih.count++; tasbih.today++;
  let doneRound=false;
  if(tasbih.target && tasbih.count>=tasbih.target){ tasbih.rounds++; tasbih.count=0; doneRound=true; }
  tasbihSave(); tasbihRender();
  const el=$("tasbihTap"); el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
  if(tasbih.vib){ try{ navigator.vibrate&&navigator.vibrate(doneRound?[40,50,40]:10); }catch{} }
  if(doneRound) toast("تقبّل الله — اكتملت دورة ✓");
});
$("tasbihReset").addEventListener("click",()=>{
  if(!confirm("تصفير العدّاد والدورات؟")) return;
  tasbih.count=0; tasbih.rounds=0; tasbihSave(); tasbihRender();
});
$("tasbihVib").addEventListener("change",e=>{ tasbih.vib=e.target.checked; tasbihSave(); });
tasbihRender();
loadPrayerTimes();


/* ===== الوضع الداكن / الفاتح ===== */
function applyTheme(t){
  if(t==="light") document.documentElement.setAttribute("data-theme","light");
  else document.documentElement.removeAttribute("data-theme");
  const m=document.querySelector('meta[name="theme-color"]'); if(m) m.content=t==="light"?"#f8efdc":"#101827";
  const b=$("themeBtn"); if(b){ b.textContent=t==="light"?"☾":"☀"; b.title=t==="light"?"الوضع الداكن":"الوضع الفاتح"; }
}
(function(){
  let t="light"; try{ t=localStorage.getItem("sakina-theme")==="dark"?"dark":"light"; }catch{}
  applyTheme(t);
  const sw=$("darkModeToggle"); if(sw) sw.checked=(t==="dark");
  const setT=v=>{ t=v; try{ localStorage.setItem("sakina-theme",t); }catch{} applyTheme(t); if(sw) sw.checked=(t==="dark"); };
  $("themeBtn").addEventListener("click",()=>setT(t==="light"?"dark":"light"));
  if(sw) sw.addEventListener("change",e=>setT(e.target.checked?"dark":"light"));
})();
