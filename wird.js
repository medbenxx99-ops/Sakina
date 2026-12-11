/* ورد القرآن اليومي — مصحف رواية ورش عن نافع (KFGQPC) */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var KEY = "sakina-wird";
  var OPTS = [
    {id:"h2", kind:"t", step:16, label:"حزبان في اليوم (ختمة في 30 يوماً)"},
    {id:"h1", kind:"t", step:8,  label:"حزب في اليوم (ختمة في 60 يوماً)"},
    {id:"t4", kind:"t", step:4,  label:"نصف حزب (ختمة في 120 يوماً)"},
    {id:"t2", kind:"t", step:2,  label:"ربع حزب (ختمة في 240 يوماً)"},
    {id:"t1", kind:"t", step:1,  label:"ثُمن حزب (ختمة في 480 يوماً)"},
    {id:"p5", kind:"p", step:5,  label:"5 صفحات (ختمة في 121 يوماً)"},
    {id:"p1", kind:"p", step:1,  label:"صفحة واحدة (ختمة في 604 أيام)"}
  ];
  var DIG = "٠١٢٣٤٥٦٧٨٩";
  function ar(n){ return String(n).replace(/\d/g,function(d){ return DIG[d]; }); }
  function today(){ var d=new Date(); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
  function load(){
    var j={}; try{ j=JSON.parse(localStorage.getItem(KEY)||"{}"); }catch(e){}
    return {opt:j.opt||"h1", cursor:j.cursor||0, khatma:j.khatma||0, doneDay:j.doneDay||"", font:j.font||26, hint:j.hint||""};
  }
  var st = load();
  function save(){ try{ localStorage.setItem(KEY,JSON.stringify(st)); }catch(e){} updateHint(); }
  function optOf(id){ return OPTS.filter(function(o){return o.id===id;})[0]||OPTS[1]; }

  function updateHint(){
    var el=$("wirdHint"); if(!el) return;
    el.textContent = st.doneDay===today() ? "✓ أتممت اليوم" : (st.hint||"");
  }

  var Q=null, parts=[], preview=false, shown=0;
  function bsearch(arr,x){ var lo=0,hi=arr.length-1; while(lo<hi){ var m=(lo+hi+1)>>1; if(arr[m]<=x) lo=m; else hi=m-1; } return lo; }

  function buildParts(){
    var o=optOf(st.opt), src=o.kind==="t"?Q.t:Q.p, B=[];
    for(var i=0;i<src.length;i+=o.step) B.push(src[i]);
    B.push(Q.w.length);
    parts=[]; for(var k=0;k<B.length-1;k++) parts.push([B[k],B[k+1]]);
    if(st.cursor>=parts.length) st.cursor=0;
  }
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
    var sa=Q.sn[bsearch(Q.ss,s)], sb=Q.sn[bsearch(Q.ss,e)];
    var pa=bsearch(Q.p,s)+1, pb=bsearch(Q.p,e)+1;
    return "من سورة "+sa+(sa!==sb?" إلى سورة "+sb:"")+" · "+(pa===pb?"ص "+pa:"ص "+pa+" – "+pb);
  }
  var tset=null, ssset=null;
  function renderText(i){
    var s=parts[i][0], e=parts[i][1], out=[];
    for(var w=s;w<e;w++){
      if(ssset[w]!==undefined){
        var sn=ssset[w];
        out.push('<div class="w-surah">سورة '+Q.sn[sn]+'</div>');
        if(sn!==0 && Q.sb[sn]) out.push('<div class="w-bsm">'+Q.w.slice(0,4).join(" ")+'</div>');
      }
      if(w>0 && tset[w]) out.push('<span class="w-mark">۞</span> ');
      out.push(Q.w[w]);
      if(Q.ae[w]) out.push(' <span class="ay">'+ar(Q.ae[w])+'</span>');
      out.push(" ");
    }
    return out.join("");
  }
  function render(){
    if(!Q) return;
    shown = preview ? Math.min(st.cursor, parts.length-1) : st.cursor;
    var isDone = st.doneDay===today() && !preview;
    var idx = shown;
    $("wirdTitle").textContent = partTitle(idx);
    $("wirdRange").textContent = rangeText(idx);
    $("wirdDay").textContent = "الورد "+(idx+1)+" من "+parts.length;
    $("wirdKhatma").textContent = "ختمات مكتملة: "+st.khatma;
    $("wirdBar").style.width = ((idx)/parts.length*100)+"%";
    $("wirdText").style.fontSize = st.font+"px";
    if(isDone){
      $("wirdTitle").textContent = "ورد الغد: "+partTitle(idx);
      $("wirdText").innerHTML = '<div class="wird-done">✓<br>أتممت ورد اليوم<br><small>تقبّل الله منك. يمكنك قراءة الورد التالي الآن إن شئت.</small></div>';
    } else $("wirdText").innerHTML = renderText(idx);
    $("wirdPrev").disabled = idx<=0;
    $("wirdNext").disabled = idx>=parts.length-1;
    var d=$("wirdDone");
    if(isDone){ d.textContent="✓ أتممت ورد اليوم — اقرأ الورد التالي"; d.dataset.mode="more"; }
    else { d.textContent="أتممت ورد اليوم ✓"; d.dataset.mode="done"; }
    st.hint = "اليوم: "+partTitle(st.cursor); updateHint();
    try{ localStorage.setItem(KEY,JSON.stringify(st)); }catch(e){}
  }
  function fill(){
    $("wirdSize").innerHTML = OPTS.map(function(o){ return '<option value="'+o.id+'">'+o.label+'</option>'; }).join("");
    $("wirdSize").value = st.opt;
    var h=""; for(var i=1;i<=60;i++) h+='<option value="'+i+'">الحزب '+i+'</option>';
    $("wirdStart").innerHTML = h;
    $("wirdStart").value = String(Math.floor(parts[st.cursor][0] ? bsearch(Q.h,parts[st.cursor][0])+1 : 1));
  }
  function loadData(){
    if(Q) return Promise.resolve();
    return fetch("./data/quran-warsh.json").then(function(r){
      if(!r.ok) throw new Error("http");
      return r.json();
    }).then(function(j){
      Q=j; tset={}; Q.t.forEach(function(x){ tset[x]=1; });
      ssset={}; Q.ss.forEach(function(x,i){ ssset[x]=i; });
      Q.ae = Q.ae || {};
    });
  }
  function start(){
    buildParts(); fill(); preview=false; render();
  }
  window.openWird = function(){
    window.showView("wird");
    loadData().then(start).catch(function(){
      $("wirdText").innerHTML='<div class="loading">تعذر تحميل المصحف. تحقق من الاتصال ثم أعد المحاولة.</div>';
    });
  };
  function done(){
    if($("wirdDone").dataset.mode==="more"){ preview=true; if(st.cursor<parts.length) render(); window.scrollTo({top:0}); return; }
    st.doneDay=today(); st.cursor++;
    if(st.cursor>=parts.length){ st.cursor=0; st.khatma++; if(window.toast) window.toast("ما شاء الله — ختمتَ المصحف، تقبّل الله"); }
    else if(window.toast) window.toast("تقبّل الله منك — أتممت ورد اليوم ✓");
    preview=false; render(); window.scrollTo({top:0});
    try{ navigator.vibrate&&navigator.vibrate([30,40,30]); }catch(e){}
  }
  function init(){
    updateHint();
    if(!$("wirdDone")) return;
    $("wirdBack").addEventListener("click",function(){ window.showView("home"); });
    $("wirdDone").addEventListener("click",done);
    $("wirdBigger").addEventListener("click",function(){ st.font=Math.min(48,st.font+2); render(); });
    $("wirdSmaller").addEventListener("click",function(){ st.font=Math.max(18,st.font-2); render(); });
    $("wirdPrev").addEventListener("click",function(){ if(st.cursor>0){ st.cursor--; preview=false; render(); window.scrollTo({top:0}); } });
    $("wirdNext").addEventListener("click",function(){ if(st.cursor<parts.length-1){ st.cursor++; preview=false; render(); window.scrollTo({top:0}); } });
    $("wirdSize").addEventListener("change",function(e){
      var firstWord = parts.length ? parts[st.cursor][0] : 0;
      st.opt=e.target.value; buildParts();
      st.cursor = Math.max(0,bsearch(parts.map(function(p){return p[0];}),firstWord));
      fill(); preview=false; render();
    });
    $("wirdStart").addEventListener("change",function(e){
      var w=Q.h[Number(e.target.value)-1];
      st.cursor = Math.max(0,bsearch(parts.map(function(p){return p[0];}),w));
      preview=false; render(); window.scrollTo({top:0});
    });
    $("wirdReset").addEventListener("click",function(){
      if(!confirm("العودة إلى بداية المصحف وتصفير الختمات؟")) return;
      st.cursor=0; st.khatma=0; st.doneDay=""; preview=false; fill(); render();
    });
  }
  window.toast = window.toast || null;
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init();
})();
