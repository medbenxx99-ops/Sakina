/* الورد اليومي — رواية حفص عن عاصم (KFGQPC) */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var fontStyle=document.createElement("style");
  fontStyle.textContent='@font-face{font-family:"KFGQPCHafs";src:url("./fonts/UthmanicHafs-v-3.0.ttf") format("truetype");font-display:swap}';
  document.head.appendChild(fontStyle);

  var KEY = "sakina-wird";
  var OPTS = [
    {id:"h2", kind:"t", step:16, label:"حزبان في اليوم (ختمة في 30 يوماً)"},
    {id:"h1", kind:"t", step:8,  label:"حزب في اليوم (ختمة في 60 يوماً)"},
    {id:"t4", kind:"t", step:4,  label:"نصف حزب (ختمة في 120 يوماً)"},
    {id:"t2", kind:"t", step:2,  label:"ربع حزب (ختمة في 240 يوماً)"},
    {id:"t1", kind:"t", step:1,  label:"ثُمن حزب (ختمة في 480 يوماً)"},
    {id:"p5", kind:"p", step:5,  label:"5 صفحات"},
    {id:"p1", kind:"p", step:1,  label:"صفحة واحدة"}
  ];
  var DIG = "٠١٢٣٤٥٦٧٨٩";
  function ar(n){ return String(n).replace(/\d/g,function(d){ return DIG[d]; }); }
  function today(){ var d=new Date(); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
  function load(){
    var j={}; try{ j=JSON.parse(localStorage.getItem(KEY)||"{}"); }catch(e){}
    return {opt:j.opt||"h1", cursor:j.cursor||0, khatma:j.khatma||0, doneDay:j.doneDay||"", font:j.font||26, hint:j.hint||""};
  }
  var st = load();
  function updateHint(){
    var el=$("wirdHint"); if(!el) return;
    el.textContent = st.doneDay===today() ? "✓ أتممت اليوم" : (st.hint||"");
  }

  var Q=null, parts=[], preview=false, tset=null, ssset=null;
  var BASMALA="";
  function bsearch(arr,x){
    var lo=0,hi=arr.length-1;
    while(lo<hi){ var m=(lo+hi+1)>>1; if(arr[m]<=x) lo=m; else hi=m-1; }
    return lo;
  }
  function cleanVerse(s){
    return String(s||"").replace(/\s*\(\d+\)\s*$/," ").replace(/۞/g,"").replace(/[\r\n]+/g," ").replace(/\s{2,}/g," ").trim();
  }
  function esc(s){
    return String(s).replace(/[&<>"']/g,function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function buildParts(){
    var o=optOf(st.opt), src=o.kind==="t"?Q.t:Q.p, B=[];
    for(var i=0;i<src.length;i+=o.step) B.push(src[i]);
    B.push(Q.a.length);
    parts=[]; for(var k=0;k<B.length-1;k++) parts.push([B[k],B[k+1]]);
    if(st.cursor>=parts.length) st.cursor=0;
  }
  function optOf(id){ return OPTS.filter(function(o){return o.id===id;})[0]||OPTS[1]; }
  function partTitle(i){
    var o=optOf(st.opt);
    if(o.kind==="p"){
      var a=i*o.step+1, b=Math.min(a+o.step-1,Q.p.length);
      return a===b ? "الصفحة "+a : "الصفحات "+a+" – "+b;
    }
    var idx=i*o.step, hz=Math.floor(idx/8)+1, k=idx%8;
    if(o.step===16) return "الحزبان "+hz+" و"+(hz+1);
    if(o.step===8) return "الحزب "+hz;
    if(o.step===4) return "الحزب "+hz+" — "+(k===0?"النصف الأول":"النصف الثاني");
    if(o.step===2) return "الحزب "+hz+" — الربع "+(k/2+1);
    return "الحزب "+hz+" — الثُمن "+(k+1);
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
      out.push(' <span class="ay">'+ar(a.ayah)+'</span> ');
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
    $("wirdText").style.fontFamily='"KFGQPCHafs","Amiri Quran",serif';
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
    $("wirdSize").innerHTML=OPTS.map(function(o){return '<option value="'+o.id+'">'+o.label+'</option>';}).join("");
    $("wirdSize").value=st.opt;
    var h="";for(var i=1;i<=60;i++)h+='<option value="'+i+'">الحزب '+i+'</option>';
    $("wirdStart").innerHTML=h;
    $("wirdStart").value=String(bsearch(Q.h,parts[st.cursor][0])+1);
  }
  function loadData(){
    if(Q)return Promise.resolve();
    return Promise.all([
      fetch("./data/quran-hafs-rasm_uthmani-rasm_imlai.json").then(function(r){if(!r.ok)throw new Error("quran");return r.json();}),
      fetch("./data/quran-hafs-divisions.json").then(function(r){if(!r.ok)throw new Error("divisions");return r.json();})
    ]).then(function(res){
      var data=res[0],meta=res[1];
      Q={a:[],t:meta.t,p:[],h:[],ss:[],sn:data.surahs.map(function(s){return s.name_ar;}),sb:data.surahs.map(function(s){return s.number!==1&&s.number!==9;})};
      data.surahs.forEach(function(s){
        Q.ss.push(Q.a.length);
        s.ayahs.forEach(function(v){Q.a.push({surah:s.number,ayah:v.ayah,text:v.text,page:v.page,hizb:v.hizb});});
      });
      for(var i=0;i<Q.a.length;i++){
        if(i===0||Q.a[i].page!==Q.a[i-1].page)Q.p.push(i);
        if(i===0||Q.a[i].hizb!==Q.a[i-1].hizb)Q.h.push(i);
      }
      if(Q.a.length!==6236||Q.p.length!==604||Q.h.length!==60||Q.ss.length!==114||Q.t.length!==240)throw new Error("invalid data");
      BASMALA=cleanVerse(Q.a[0].text);
      tset={};Q.t.forEach(function(x){tset[x]=1;});
      ssset={};Q.ss.forEach(function(x,i){ssset[x]=i;});
    });
  }
  function start(){buildParts();fill();preview=false;render();}
  window.openWird=function(){
    window.showView("wird");
    loadData().then(start).catch(function(){
      $("wirdText").innerHTML='<div class="loading">تعذر تحميل المصحف. تحقق من ملفات حفص ثم أعد المحاولة.</div>';
    });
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
                             
