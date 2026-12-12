/* الورد اليومي — حفص عن عاصم / ورش عن نافع (KFGQPC) — القارئ يختار الرواية */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var fontStyle=document.createElement("style");
  fontStyle.textContent='@font-face{font-family:"KFGQPCHafs";src:url("./fonts/UthmanicHafs-v-3.0.ttf") format("truetype");font-display:swap}'+
    '@font-face{font-family:"KFGQPCWarsh";src:url("./fonts/UthmanicWarsh-v-3.0-dots.ttf") format("truetype");font-display:swap}';
  var EDS = {
    hafs:{name:"حفص عن عاصم", eyebrow:"مصحف رواية حفص", font:"KFGQPCHafs", total:6236,
      data:"./data/quran-hafs-rasm_uthmani-rasm_imlai.json", div:"./data/quran-hafs-divisions.json",
      credit:"النص والخط: مجمع الملك فهد لطباعة المصحف الشريف — رواية حفص عن عاصم. البيانات عبر quran.ws."},
    warsh:{name:"ورش عن نافع", eyebrow:"مصحف رواية ورش", font:"KFGQPCWarsh", total:6215,
      data:"./data/quran-warsh-rasm_uthmani.json", div:"./data/quran-warsh-divisions.json",
      credit:"النص والخط: مجمع الملك فهد لطباعة المصحف الشريف — رواية ورش عن نافع. البيانات عبر quran.ws."}
  };
  document.head.appendChild(fontStyle);

  var KEY = "sakina-wird";
  // f = كسر الحزب. حفص: التقسيم بالأرباع (4 في الحزب)، ورش: بالأثمان (8 في الحزب)
  var OPTS = [
    {id:"h2", kind:"t", f:2,     label:"حزبان في اليوم (ختمة في 30 يوماً)"},
    {id:"h1", kind:"t", f:1,     label:"حزب في اليوم (ختمة في 60 يوماً)"},
    {id:"t4", kind:"t", f:1/2,   label:"نصف حزب (ختمة في 120 يوماً)"},
    {id:"t2", kind:"t", f:1/4,   label:"ربع حزب (ختمة في 240 يوماً)"},
    {id:"t1", kind:"t", f:1/8,   label:"ثُمن حزب (ختمة في 480 يوماً)"},
    {id:"p5", kind:"p", step:5,  label:"5 صفحات"},
    {id:"p1", kind:"p", step:1,  label:"صفحة واحدة"}
  ];
  function stepOf(o){ return o.kind==="p" ? o.step : Math.round(o.f*(Q?Q.per:4)); }
  function availOpts(){ return OPTS.filter(function(o){ return o.kind==="p" || (!Q) || Math.abs(o.f*Q.per-Math.round(o.f*Q.per))<1e-9 && o.f*Q.per>=1; }); }
  var DIG = "٠١٢٣٤٥٦٧٨٩";
  function ar(n){ return String(n).replace(/\d/g,function(d){ return DIG[d]; }); }
  function today(){ var d=new Date(); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
  function load(){
    var j={}; try{ j=JSON.parse(localStorage.getItem(KEY)||"{}"); }catch(e){}
    return {ed:(j.ed==="warsh"?"warsh":"hafs"), opt:j.opt||"h1", cursor:j.cursor||0, khatma:j.khatma||0, doneDay:j.doneDay||"", font:j.font||26, hint:j.hint||""};
  }
  var st = load();
  function updateHint(){
    var el=$("wirdHint"); if(!el) return;
    el.textContent = st.doneDay===today() ? "✓ أتممت اليوم" : (st.hint||"");
  }

  var Q=null, QED="", parts=[], preview=false, tset=null, ssset=null, refMap=null;
  var BASMALA="";
  function bsearch(arr,x){
    var lo=0,hi=arr.length-1;
    while(lo<hi){ var m=(lo+hi+1)>>1; if(arr[m]<=x) lo=m; else hi=m-1; }
    return lo;
  }
  function cleanVerse(s){
    return String(s||"").replace(/\s*\(\d+\)\s*$/," ").replace(/\s*۝[٠-٩\d]*\s*$/," ").replace(/۞/g,"").replace(/[\r\n]+/g," ").replace(/\s{2,}/g," ").trim();
  }
  function esc(s){
    return String(s).replace(/[&<>"']/g,function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function buildParts(){
    var o=optOf(st.opt), src=o.kind==="t"?Q.t:Q.p, B=[], stp=stepOf(o);
    for(var i=0;i<src.length;i+=stp) B.push(src[i]);
    B.push(Q.a.length);
    parts=[]; for(var k=0;k<B.length-1;k++) parts.push([B[k],B[k+1]]);
    if(st.cursor>=parts.length) st.cursor=0;
  }
  function optOf(id){
    var l=availOpts();
    return l.filter(function(o){return o.id===id;})[0]||l.filter(function(o){return o.id==="h1";})[0]||l[0];
  }
  function partTitle(i){
    var o=optOf(st.opt), stp=stepOf(o);
    if(o.kind==="p"){
      var a=i*stp+1, b=Math.min(a+stp-1,Q.p.length);
      return a===b ? "الصفحة "+a : "الصفحات "+a+" – "+b;
    }
    var per=Q.per, idx=i*stp, hz=Math.floor(idx/per)+1, k=idx%per;
    if(o.f===2) return "الحزبان "+hz+" و"+(hz+1);
    if(o.f===1) return "الحزب "+hz;
    var n=k/stp+1;
    if(o.f===1/2) return "الحزب "+hz+" — "+(n===1?"النصف الأول":"النصف الثاني");
    if(o.f===1/4) return "الحزب "+hz+" — الربع "+n;
    return "الحزب "+hz+" — الثُمن "+n;
  }
  function rangeText(i){
    var s=parts[i][0], e=parts[i][1]-1;
    var sa=Q.a[s].surah, sb=Q.a[e].surah;
    var pa=bsearch(Q.p,s)+1, pb=bsearch(Q.p,e)+1;
    return "من سورة "+Q.sn[sa-1]+(sa!==sb?" إلى سورة "+Q.sn[sb-1]:"")+" · "+(pa===pb?"ص "+pa:"ص "+pa+" – "+pb);
  }
  function renderText(i){
    var s=parts[i][0], e=parts[i][1], out=[];
    for(var n=s;n<e;n++){
      var a=Q.a[n];
      if(ssset[n]!==undefined){
        var sn=ssset[n];
        out.push('<div class="w-surah">سورة '+esc(Q.sn[sn])+'</div>');
        if(sn!==0 && Q.sb[sn]) out.push('<div class="w-bsm">'+esc(BASMALA)+'</div>');
      }
      if(n>0 && tset[n]) out.push('<span class="w-mark">۞</span> ');
      out.push(esc(cleanVerse(a.text)));
      if(a.ayah>0) out.push(' <span class="ay">'+ar(a.ayah)+'</span> ');
      else out.push(' ');
    }
    return out.join("");
  }
  function render(){
    if(!Q) return;
    var idx=preview?Math.min(st.cursor,parts.length-1):st.cursor;
    var isDone=st.doneDay===today()&&!preview;
    $("wirdTitle").textContent=partTitle(idx);
    $("wirdRange").textContent=rangeText(idx);
    $("wirdDay").textContent="الورد "+(idx+1)+" من "+parts.length;
    $("wirdKhatma").textContent="ختمات مكتملة: "+st.khatma;
    $("wirdBar").style.width=((idx)/parts.length*100)+"%";
    $("wirdText").style.fontSize=st.font+"px";
    $("wirdText").style.fontFamily='"'+EDS[st.ed].font+'","Amiri Quran",serif';
    $("wirdEyebrow").textContent=EDS[st.ed].eyebrow;
    $("wirdCredit").textContent=EDS[st.ed].credit;
    var chips=document.querySelectorAll("#wirdEd .t-chip");
    for(var c=0;c<chips.length;c++){ var on=chips[c].dataset.ed===st.ed; chips[c].classList.toggle("active",on); chips[c].setAttribute("aria-pressed",on?"true":"false"); }
    if(isDone){
      $("wirdTitle").textContent="ورد الغد: "+partTitle(idx);
      $("wirdText").innerHTML='<div class="wird-done">✓<br>أتممت ورد اليوم<br><small>تقبّل الله منك. يمكنك قراءة الورد التالي الآن إن شئت.</small></div>';
    } else $("wirdText").innerHTML=renderText(idx);
    $("wirdPrev").disabled=idx<=0;
    $("wirdNext").disabled=idx>=parts.length-1;
    var d=$("wirdDone");
    if(isDone){d.textContent="✓ أتممت ورد اليوم — اقرأ الورد التالي";d.dataset.mode="more";}
    else{d.textContent="أتممت ورد اليوم ✓";d.dataset.mode="done";}
    st.hint="اليوم: "+partTitle(st.cursor); updateHint();
    try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}
  }
  function fill(){
    $("wirdSize").innerHTML=availOpts().map(function(o){return '<option value="'+o.id+'">'+o.label+'</option>';}).join("");
    st.opt=optOf(st.opt).id; $("wirdSize").value=st.opt;
    var h="";for(var i=1;i<=60;i++)h+='<option value="'+i+'">الحزب '+i+'</option>';
    $("wirdStart").innerHTML=h;
    $("wirdStart").value=String(bsearch(Q.h,parts[st.cursor][0])+1);
  }
  function loadData(){
    if(Q&&QED===st.ed)return Promise.resolve();
    var ed=st.ed, E=EDS[ed];
    return Promise.all([
      fetch(E.data).then(function(r){if(!r.ok)throw new Error("quran");return r.json();}),
      fetch(E.div).then(function(r){if(!r.ok)throw new Error("divisions");return r.json();})
    ]).then(function(res){
      var data=res[0],meta=res[1], q={a:[],t:meta.t,per:meta.per||4,p:[],h:[],ss:[],sn:data.surahs.map(function(s){return s.name_ar;}),sb:data.surahs.map(function(s){return s.number!==1&&s.number!==9;})};
      var map={};
      data.surahs.forEach(function(s){
        q.ss.push(q.a.length);
        s.ayahs.forEach(function(v){
          var i=q.a.length;
          // ref: مرجع الآية بترقيم حفص (للانتقال بين الروايتين دون فقدان مكان القراءة)
          var ref=v.hafs||(s.number+":"+v.ayah);
          q.a.push({surah:s.number,ayah:v.ayah,text:v.text,page:v.page,hizb:v.hizb,ref:ref});
          if(!(ref in map)) map[ref]=i;
        });
      });
      for(var i=0;i<q.a.length;i++){
        if(i===0||q.a[i].page!==q.a[i-1].page)q.p.push(i);
        if(i===0||q.a[i].hizb!==q.a[i-1].hizb)q.h.push(i);
      }
      if(q.a.length!==E.total||q.p.length!==604||q.h.length!==60||q.ss.length!==114||q.t.length!==60*q.per)throw new Error("invalid data");
      Q=q; QED=ed; refMap=map;
      BASMALA=cleanVerse(Q.a[0].text);
      tset={};Q.t.forEach(function(x){tset[x]=1;});
      ssset={};Q.ss.forEach(function(x,i){ssset[x]=i;});
    });
  }
  // مرجع ترقيم حفص للآية i في الرواية المحمّلة حاليًا
  function hafsRef(i){ return Q.a[i].ref; }
  // تبديل الرواية: نحافظ على موضع القارئ (السورة والآية) ونعيد بناء الأجزاء
  function setEdition(ed){
    if(ed===st.ed&&Q)return;
    var ref=(Q&&parts.length)?hafsRef(parts[st.cursor][0]):null;
    st.ed=ed;
    $("wirdText").innerHTML='<div class="loading">جارٍ تحميل المصحف...</div>';
    loadData().then(function(){
      buildParts();
      if(ref&&refMap[ref]!==undefined) st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),refMap[ref]));
      else st.cursor=0;
      fill();preview=false;render();window.scrollTo({top:0});
    }).catch(loadFail);
  }
  function loadFail(){
    $("wirdText").innerHTML='<div class="loading">تعذر تحميل المصحف. تحقق من الاتصال ثم أعد المحاولة.</div>';
  }
  function start(){buildParts();fill();preview=false;render();}
  window.openWird=function(){
    window.showView("wird");
    loadData().then(start).catch(loadFail);
  };
  function done(){
    if($("wirdDone").dataset.mode==="more"){preview=true;if(st.cursor<parts.length)render();window.scrollTo({top:0});return;}
    st.doneDay=today();st.cursor++;
    if(st.cursor>=parts.length){st.cursor=0;st.khatma++;if(window.toast)window.toast("ما شاء الله — ختمتَ المصحف، تقبّل الله");}
    else if(window.toast)window.toast("تقبّل الله منك — أتممت ورد اليوم ✓");
    preview=false;render();window.scrollTo({top:0});
    try{navigator.vibrate&&navigator.vibrate([30,40,30]);}catch(e){}
  }
  function init(){
    updateHint();
    if(!$("wirdDone"))return;
    $("wirdBack").addEventListener("click",function(){window.showView("home");});
    $("wirdDone").addEventListener("click",done);
    Array.prototype.forEach.call(document.querySelectorAll("#wirdEd .t-chip"),function(b){
      b.addEventListener("click",function(){ setEdition(b.dataset.ed); });
    });
    $("wirdBigger").addEventListener("click",function(){st.font=Math.min(48,st.font+2);render();});
    $("wirdSmaller").addEventListener("click",function(){st.font=Math.max(18,st.font-2);render();});
    $("wirdPrev").addEventListener("click",function(){if(st.cursor>0){st.cursor--;preview=false;render();window.scrollTo({top:0});}});
    $("wirdNext").addEventListener("click",function(){if(st.cursor<parts.length-1){st.cursor++;preview=false;render();window.scrollTo({top:0});}});
    $("wirdSize").addEventListener("change",function(e){
      var firstAyah=parts.length?parts[st.cursor][0]:0;
      st.opt=e.target.value;buildParts();
      st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),firstAyah));
      fill();preview=false;render();
    });
    $("wirdStart").addEventListener("change",function(e){
      var a=Q.h[Number(e.target.value)-1];
      st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),a));
      preview=false;render();window.scrollTo({top:0});
    });
    $("wirdReset").addEventListener("click",function(){
      if(!confirm("العودة إلى بداية المصحف وتصفير الختمات؟"))return;
      st.cursor=0;st.khatma=0;st.doneDay="";preview=false;fill();render();
    });
  }
  window.toast=window.toast||null;
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
                             
