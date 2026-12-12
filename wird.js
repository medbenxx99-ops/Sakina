/* الورد اليومي — حفص عن عاصم / ورش عن نافع (KFGQPC) — القارئ يختار الرواية
   العرض صفحات تتقلب كالمصحف: كل ورد يُقسَّم إلى صفحات بحجم الشاشة، تُقلَّب بالسحب أو الأزرار أو الأسهم. */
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
    return {ed:(j.ed==="warsh"?"warsh":"hafs"), opt:j.opt||"h1", cursor:j.cursor||0, khatma:j.khatma||0, doneDay:j.doneDay||"", font:j.font||24, hint:j.hint||"",
      pos:(typeof j.pos==="number"?j.pos:null), view:(j.view==="reflow"?"reflow":"mushaf")};
  }
  var st = load();
  function updateHint(){
    var el=$("wirdHint"); if(!el) return;
    el.textContent = st.doneDay===today() ? "✓ أتممت اليوم" : (st.hint||"");
  }
  function save(){ try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){} }

  var Q=null, QED="", parts=[], preview=false, tset=null, ssset=null, refMap=null;
  var BASMALA="";
  // حالة صفحات القراءة: pg الصفحة الحالية، pages عددها، start[p] أول آية تبدأ في الصفحة p (نسبةً إلى بداية الورد)
  var BK={pg:0,pages:1,step:0,s:0,start:[],cur:null,tok:0,W:0,H:0};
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
  // كل آية داخل span ليمكن قياس الصفحة التي تقع فيها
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
      out.push('<span class="av">'+esc(cleanVerse(a.text)));
      if(a.ayah>0) out.push(' <span class="ay">'+ar(a.ayah)+'</span>');
      out.push('</span> ');
    }
    return out.join("");
  }

  /* ========== تقسيم الورد إلى صفحات بحجم الشاشة ========== */
  // يضع نصاً عادياً (تحميل/خطأ/إتمام) بلا أعمدة ولا إزاحة
  function plainText(html){
    var t=$("wirdText"); t.removeAttribute("style"); $("wirdView").style.height=""; $("wirdView").style.width=""; $("wirdView").style.margin="";
    t.innerHTML=html;
  }
  function curIdx(){ return preview?Math.min(st.cursor,parts.length-1):st.cursor; }
  function rMetrics(){
    var view=$("wirdView"), book=$("wirdBook");
    var vw=view.clientWidth; if(!vw) return null;
    var fs=st.font, lh=Math.round(fs*2.05);
    var vh=window.innerHeight||document.documentElement.clientHeight||700;
    var top=book.getBoundingClientRect().top+(window.pageYOffset||0);
    var pager=($("wirdPager").offsetHeight||44)+10;
    var nav=document.querySelector(".bottom-nav");
    var navH=nav?nav.offsetHeight+24:92;
    var chrome=book.offsetHeight-view.offsetHeight;
    var avail=vh-top-pager-navH-chrome-6;
    // عدد الأسطر الكاملة التي تتسع، ثم نوزّع الفراغ المتبقي على ارتفاع السطر لتمتلئ الصفحة كصفحة المصحف
    var n=Math.max(4,Math.floor(avail/lh));
    if(avail>=lh*4) lh=Math.max(lh,Math.floor(avail/n));
    return {vw:vw, fs:fs, lh:lh, G:28, H:n*lh};
  }
  function applyDims(m){
    var t=$("wirdText");
    $("wirdView").style.height=m.H+"px";
    t.style.cssText='width:'+m.vw+'px;height:'+m.H+'px;column-width:'+m.vw+'px;column-gap:'+m.G+'px;'+
      'font-size:'+m.fs+'px;line-height:'+m.lh+'px;font-family:"'+EDS[st.ed].font+'","Amiri Quran",serif;'+
      'transition:none;transform:none;visibility:hidden';
  }
  function ensureFont(){
    if(!document.fonts||!document.fonts.load) return Promise.resolve();
    var f=EDS[st.ed].font;
    return Promise.race([
      document.fonts.load(st.font+'px "'+f+'"',"بسم الله الرحمن الرحيم"),
      new Promise(function(r){ setTimeout(r,2500); })
    ]).catch(function(){});
  }
  // يقيس العمود الذي تقع فيه كل آية (النص يتدفق في أعمدة من اليمين إلى اليسار، العمود = صفحة)
  function measure(m){
    var t=$("wirdText"), spans=t.querySelectorAll(".av");
    var R=t.getBoundingClientRect().right, step=m.vw+m.G;
    function col(r){ return Math.max(0,Math.floor((R-(r.left+r.right)/2)/step)); }
    var fc=[], lc=[], maxc=0, k, c;
    for(k=0;k<spans.length;k++){
      var rs=spans[k].getClientRects();
      if(!rs.length){ fc.push(k?lc[k-1]:0); lc.push(fc[k]); continue; }
      var a=col(rs[0]), b=col(rs[rs.length-1]); if(b<a) b=a;
      fc.push(a); lc.push(b); if(b>maxc) maxc=b;
    }
    var pages=maxc+1, start=[], cover=[];
    for(k=0;k<spans.length;k++){
      if(start[fc[k]]===undefined) start[fc[k]]=k;
      for(c=fc[k];c<=lc[k];c++) if(cover[c]===undefined) cover[c]=k;
    }
    for(c=0;c<pages;c++){
      if(start[c]===undefined) start[c]=(cover[c]!==undefined?cover[c]:(c?start[c-1]:0));
    }
    BK.pages=pages; BK.start=start; BK.step=step; BK.W=m.vw; BK.H=m.H;
  }
  function pageOf(ayah){
    var k=ayah-BK.s, p=0;
    for(var c=0;c<BK.pages;c++){ if(BK.start[c]<=k) p=c; else break; }
    return p;
  }
  function rLayout(anchor){
    var idx=curIdx(), tok=++BK.tok, m=rMetrics();
    if(!m) return;
    BK.mode="r"; BK.s=parts[idx][0];
    $("wirdView").style.width=""; $("wirdView").style.margin="";
    applyDims(m);
    ensureFont().then(function(){
      if(tok!==BK.tok) return;
      var m2=rMetrics()||m;
      if(m2.vw!==m.vw||m2.H!==m.H){ applyDims(m2); m=m2; }
      measure(m);
      show(anchor!=null?pageOf(anchor):0,false);
      $("wirdText").style.visibility="visible";
    });
  }
  /* ========== وضع المصحف: صفحة المصحف المدني كاملة (15 سطراً) ==========
     كل صفحة تحتوي آياتها الحقيقية كما في المصحف (حقل page في البيانات)، ويُضبط حجم الخط
     ليملأ النص 15 سطراً بعرض الشاشة. آيات الصفحة الواقعة خارج الورد تُعرض باهتة. */
  var MFIT={}, mEl=null;
  function innerW(el){ var cs=getComputedStyle(el); return el.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight); }
  function mMetrics(){
    var view=$("wirdView"), book=$("wirdBook");
    var bw=Math.floor(innerW(book)); if(!bw||bw<120) return null;
    var vh=window.innerHeight||document.documentElement.clientHeight||700;
    var top=book.getBoundingClientRect().top+(window.pageYOffset||0);
    var pager=($("wirdPager").offsetHeight||44)+10;
    var nav=document.querySelector(".bottom-nav");
    var navH=nav?nav.offsetHeight+24:92;
    var chrome=book.offsetHeight-view.offsetHeight;
    var avail=vh-top-pager-navH-chrome-6;
    var lh=Math.max(24,Math.floor(avail/15)), H=lh*15;
    return {vw:Math.min(bw,Math.floor(H*0.68)), H:H, lh:lh, G:16};
  }
  function banner(sn){
    return '<div class="w-surah"><span class="sx"><small>ترتيبها</small><b>'+ar(sn+1)+'</b></span>'+
      '<span class="snm">سورة '+esc(Q.sn[sn])+'</span>'+
      '<span class="sx"><small>آياتها</small><b>'+ar(Q.nc[sn])+'</b></span></div>';
  }
  function pageHTML(N){
    var a0=Q.p[N-1], a1=(N<Q.p.length?Q.p[N]:Q.a.length), out=[];
    for(var n=a0;n<a1;n++){
      var a=Q.a[n];
      if(ssset[n]!==undefined){
        var sn=ssset[n];
        out.push(banner(sn));
        if(sn!==0 && Q.sb[sn]) out.push('<div class="w-bsm">'+esc(BASMALA)+'</div>');
      }
      if(n>0 && tset[n]) out.push('<span class="w-mark">۞</span> ');
      out.push('<span class="av'+((n<BK.rs||n>=BK.re)?' out':'')+'">'+esc(cleanVerse(a.text)));
      if(a.ayah>0) out.push(' <span class="ay">'+ar(a.ayah)+'</span>');
      out.push('</span> ');
    }
    return out.join("");
  }
  function mMeasureEl(){
    if(!mEl){
      mEl=document.createElement("div"); mEl.className="mp mp-measure";
      mEl.setAttribute("aria-hidden","true"); mEl.setAttribute("dir","rtl"); mEl.setAttribute("lang","ar");
      document.body.appendChild(mEl);
    }
    return mEl;
  }
  // أكبر خط يتسع معه نص الصفحة في عدد أسطرها (15، وللصفحتين الأوليين 8)
  function mFit(N,m){
    var key=st.ed+"|"+m.vw+"|"+m.H+"|"+N, c=MFIT[key]; if(c) return c;
    var T=N<=2?8:15, lhp=m.H/T, el=mMeasureEl();
    el.style.cssText='width:'+m.vw+'px;--lh:'+lhp+'px;font-family:"'+EDS[st.ed].font+'","Amiri Quran",serif;';
    el.innerHTML=pageHTML(N);
    var lo=8, hi=Math.min(lhp*(N<=2?0.95:0.62),m.vw*0.14), best=lo;
    for(var i=0;i<10;i++){
      var mid=(lo+hi)/2; el.style.fontSize=mid+"px";
      if(el.getBoundingClientRect().height<=T*lhp+0.5){ best=mid; lo=mid; } else hi=mid;
    }
    best=Math.floor(best*10)/10; el.style.fontSize=best+"px";
    var avs=el.querySelectorAll(".av"), fill=1;
    if(avs.length){
      var rs=avs[avs.length-1].getClientRects(), r=rs[rs.length-1];
      if(r) fill=(el.getBoundingClientRect().right-r.left)/m.vw;
    }
    c={f:best, lh:lhp, last:fill>=0.7?"justify":"center"};
    MFIT[key]=c; return c;
  }
  function mFill(i){
    if(i<0||i>=BK.pages) return;
    var node=$("wirdText").children[i]; if(!node||node.dataset.ok) return;
    var m=BK.m, N=BK.pa+i, c=mFit(N,m);
    node.style.cssText='flex:0 0 '+m.vw+'px;width:'+m.vw+'px;height:'+m.H+'px;--lh:'+c.lh+'px;font-size:'+c.f+'px;text-align-last:'+c.last+
      ';font-family:"'+EDS[st.ed].font+'","Amiri Quran",serif';
    node.innerHTML=pageHTML(N); node.dataset.ok="1";
  }
  function mLayout(anchor){
    var idx=curIdx(), tok=++BK.tok, m=mMetrics();
    if(!m) return;
    BK.mode="m"; BK.rs=parts[idx][0]; BK.re=parts[idx][1];
    BK.pa=Q.a[BK.rs].page; BK.pages=Q.a[BK.re-1].page-BK.pa+1;
    var h=[]; for(var i=0;i<BK.pages;i++) h.push('<section class="mp" data-n="'+(BK.pa+i)+'"></section>');
    mApply(m);
    $("wirdText").innerHTML=h.join("");
    ensureFont().then(function(){
      if(tok!==BK.tok) return;
      var m2=mMetrics()||m;
      if(m2.vw!==m.vw||m2.H!==m.H){ mApply(m2); m=m2; }
      BK.m=m; BK.step=m.vw+m.G; BK.W=m.vw; BK.H=m.H;
      show(anchor!=null?Q.a[anchor].page-BK.pa:0,false);
      $("wirdText").style.visibility="visible";
    });
  }
  function mApply(m){
    var v=$("wirdView"), t=$("wirdText");
    v.style.height=m.H+"px"; v.style.width=m.vw+"px"; v.style.margin="0 auto";
    t.style.cssText='display:flex;gap:'+m.G+'px;width:'+m.vw+'px;height:'+m.H+'px;line-height:normal;transition:none;transform:none;visibility:hidden';
  }
  function metrics(){ return st.view==="reflow"?rMetrics():mMetrics(); }
  function layout(anchor){ return st.view==="reflow"?rLayout(anchor):mLayout(anchor); }
  function updatePager(){
    var last=BK.pg>=BK.pages-1, nx=$("pgNext");
    $("pgPrev").disabled=BK.pg<=0;
    nx.textContent=last?"أتممت الورد ✓":"التالي ‹";
    nx.classList.toggle("go-done",last);
  }
  function show(p,anim){
    p=Math.max(0,Math.min(BK.pages-1,p)); BK.pg=p;
    var t=$("wirdText");
    t.style.transition=anim?"transform .32s cubic-bezier(.22,.7,.2,1)":"none";
    t.style.transform="translateX("+(p*BK.step)+"px)";
    var n;
    if(BK.mode==="m"){ mFill(p-1); mFill(p); mFill(p+1); n=Math.max(BK.rs,Q.p[BK.pa+p-1]); }
    else n=BK.s+BK.start[p];
    var a=Q.a[n];
    BK.cur=n; st.pos=n;
    $("wbSurah").textContent="سورة "+Q.sn[a.surah-1];
    $("wbJuz").textContent="الجزء "+ar(Math.ceil(a.hizb/2))+" · ص "+ar(a.page);
    $("pgInfo").textContent="صفحة "+ar(p+1)+" من "+ar(BK.pages);
    $("wirdBar").style.width=((p+1)/BK.pages*100)+"%";
    updatePager(); save();
  }
  function turn(d){
    var p=BK.pg+d;
    if(p<0||p>BK.pages-1) return;
    show(p,true);
  }
  // سحب الصفحة بالإصبع/الفأرة: السحب نحو اليمين = الصفحة التالية (كالمصحف)
  function initDrag(){
    var v=$("wirdView"), d=null;
    v.addEventListener("pointerdown",function(e){
      if(e.pointerType==="mouse"&&e.button!==0) return;
      if(!BK.step||$("wirdBook").dataset.mode!=="read") return;
      d={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),dx:0,on:false};
    });
    v.addEventListener("pointermove",function(e){
      if(!d||e.pointerId!==d.id) return;
      var dx=e.clientX-d.x, dy=e.clientY-d.y;
      if(!d.on){
        if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy)) return;
        d.on=true; try{v.setPointerCapture(e.pointerId);}catch(x){}
        $("wirdText").style.transition="none";
      }
      var edge=(BK.pg===0&&dx<0)||(BK.pg>=BK.pages-1&&dx>0);
      d.dx=edge?dx*0.25:dx;
      $("wirdText").style.transform="translateX("+(BK.pg*BK.step+d.dx)+"px)";
    });
    function end(e){
      if(!d||e.pointerId!==d.id) return;
      var was=d; d=null;
      if(!was.on) return;
      var dt=Math.max(1,Date.now()-was.t), vel=was.dx/dt;
      var th=Math.min(80,BK.W*0.2);
      if(was.dx>th||vel>0.5&&was.dx>20) turn(1);
      else if(was.dx<-th||vel<-0.5&&was.dx<-20) turn(-1);
      show(BK.pg,true);
    }
    v.addEventListener("pointerup",end);
    v.addEventListener("pointercancel",end);
  }

  function render(){
    if(!Q) return;
    var idx=curIdx();
    var isDone=st.doneDay===today()&&!preview;
    $("wirdTitle").textContent=partTitle(idx);
    $("wirdRange").textContent=rangeText(idx);
    $("wirdDay").textContent="الورد "+(idx+1)+" من "+parts.length;
    $("wirdKhatma").textContent="ختمات مكتملة: "+st.khatma;
    $("wirdEyebrow").textContent=EDS[st.ed].eyebrow;
    $("wirdCredit").textContent=EDS[st.ed].credit;
    var chips=document.querySelectorAll("#wirdEd .t-chip");
    for(var c=0;c<chips.length;c++){ var on=chips[c].dataset.ed===st.ed; chips[c].classList.toggle("active",on); chips[c].setAttribute("aria-pressed",on?"true":"false"); }
    $("wirdBook").dataset.mode=isDone?"done":"read";
    $("wirdBook").dataset.view=st.view; $("view-wird").dataset.view=st.view;
    $("wirdPager").classList.toggle("is-done",isDone);
    if(isDone){
      BK.tok++; BK.step=0;
      $("wirdTitle").textContent="ورد الغد: "+partTitle(idx);
      $("wirdBar").style.width="100%";
      plainText('<div class="wird-done">✓<br>أتممت ورد اليوم<br><small>تقبّل الله منك. يمكنك قراءة الورد التالي الآن إن شئت.</small></div>');
      $("wirdDone").textContent="✓ أتممت ورد اليوم — اقرأ الورد التالي";
    } else {
      var p=parts[idx], anchor=(st.pos!=null&&st.pos>=p[0]&&st.pos<p[1])?st.pos:null;
      if(st.view==="reflow") $("wirdText").innerHTML=renderText(idx);
      layout(anchor);
    }
    st.hint="اليوم: "+partTitle(st.cursor); updateHint();
    save();
  }
  function fill(){
    $("wirdSize").innerHTML=availOpts().map(function(o){return '<option value="'+o.id+'">'+o.label+'</option>';}).join("");
    st.opt=optOf(st.opt).id; $("wirdSize").value=st.opt; $("wirdMode").value=st.view;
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
      var data=res[0],meta=res[1], q={a:[],t:meta.t,per:meta.per||4,p:[],h:[],ss:[],sn:data.surahs.map(function(s){return s.name_ar;}),sb:data.surahs.map(function(s){return s.number!==1&&s.number!==9;}),nc:data.surahs.map(function(s){return s.ayahs.filter(function(v){return v.ayah>0;}).length;})};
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
    var ref=(Q&&parts.length)?hafsRef(BK.cur!=null?BK.cur:parts[st.cursor][0]):null;
    st.ed=ed; BK.tok++;
    plainText('<div class="loading">جارٍ تحميل المصحف...</div>');
    loadData().then(function(){
      buildParts();
      st.pos=null;
      if(ref&&refMap[ref]!==undefined){
        var a=refMap[ref];
        st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),a));
        st.pos=a;
      } else st.cursor=0;
      fill();preview=false;render();window.scrollTo({top:0});
    }).catch(loadFail);
  }
  function loadFail(){
    BK.tok++;
    plainText('<div class="loading">تعذر تحميل المصحف. تحقق من الاتصال ثم أعد المحاولة.</div>');
  }
  function start(){buildParts();fill();preview=false;render();}
  window.openWird=function(){
    window.showView("wird");
    loadData().then(start).catch(loadFail);
  };
  function done(){
    if(st.doneDay===today()&&!preview){ // وضع «اقرأ الورد التالي»
      preview=true; st.pos=null; render(); window.scrollTo({top:0}); return;
    }
    st.doneDay=today();st.cursor++;st.pos=null;
    if(st.cursor>=parts.length){st.cursor=0;st.khatma++;if(window.toast)window.toast("ما شاء الله — ختمتَ المصحف، تقبّل الله");}
    else if(window.toast)window.toast("تقبّل الله منك — أتممت ورد اليوم ✓");
    preview=false;render();window.scrollTo({top:0});
    try{navigator.vibrate&&navigator.vibrate([30,40,30]);}catch(e){}
  }
  function goPart(d){
    var c=st.cursor+d;
    if(c<0||c>=parts.length) return;
    st.cursor=c; st.pos=null; preview=false; render(); window.scrollTo({top:0});
  }
  function changeFont(d){
    var f=Math.max(18,Math.min(48,st.font+d));
    if(f===st.font) return;
    st.font=f; render();
  }
  function init(){
    updateHint();
    if(!$("wirdDone"))return;
    $("wirdBack").addEventListener("click",function(){window.showView("home");});
    $("wirdDone").addEventListener("click",done);
    Array.prototype.forEach.call(document.querySelectorAll("#wirdEd .t-chip"),function(b){
      b.addEventListener("click",function(){ setEdition(b.dataset.ed); });
    });
    $("wirdBigger").addEventListener("click",function(){changeFont(2);});
    $("wirdSmaller").addEventListener("click",function(){changeFont(-2);});
    // يمين المصحف = الصفحة السابقة، يسار المصحف = التالية
    $("pgPrev").addEventListener("click",function(){turn(-1);});
    $("pgNext").addEventListener("click",function(){
      if(BK.pg>=BK.pages-1) done(); else turn(1);
    });
    $("wirdPrev").addEventListener("click",function(){goPart(-1);});
    $("wirdNext").addEventListener("click",function(){goPart(1);});
    initDrag();
    document.addEventListener("keydown",function(e){
      var v=$("view-wird"); if(!v||v.hidden||$("wirdBook").dataset.mode!=="read") return;
      var tg=e.target&&e.target.tagName; if(tg==="SELECT"||tg==="INPUT"||tg==="TEXTAREA") return;
      if(e.key==="ArrowLeft"){ turn(1); e.preventDefault(); }
      else if(e.key==="ArrowRight"){ turn(-1); e.preventDefault(); }
    });
    var rz;
    window.addEventListener("resize",function(){
      clearTimeout(rz);
      rz=setTimeout(function(){
        var v=$("view-wird");
        if(!Q||!v||v.hidden||$("wirdBook").dataset.mode!=="read"||!BK.step) return;
        var m=metrics();
        if(m&&(m.vw!==BK.W||m.H!==BK.H)) layout(BK.cur);
      },180);
    });
    $("wirdMode").addEventListener("change",function(e){
      st.view=e.target.value==="reflow"?"reflow":"mushaf"; render();
    });
    $("wirdSize").addEventListener("change",function(e){
      var firstAyah=parts.length?parts[st.cursor][0]:0;
      st.opt=e.target.value;buildParts();
      st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),firstAyah));
      st.pos=null;
      fill();preview=false;render();
    });
    $("wirdStart").addEventListener("change",function(e){
      var a=Q.h[Number(e.target.value)-1];
      st.cursor=Math.max(0,bsearch(parts.map(function(p){return p[0];}),a));
      st.pos=null;
      preview=false;render();window.scrollTo({top:0});
    });
    $("wirdReset").addEventListener("click",function(){
      if(!confirm("العودة إلى بداية المصحف وتصفير الختمات؟"))return;
      st.cursor=0;st.khatma=0;st.doneDay="";st.pos=null;preview=false;fill();render();
    });
  }
  window.toast=window.toast||null;
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
