#pragma once
// Settings page served at http://192.168.4.1/settings (see web.cpp).
// THI levels (ON / OFF), the misting cycle (start delay, duration, cooldown,
// zones needed) and (optionally) the THI formula.
// Same look as the dashboard.

#include <pgmspace.h>

static const char SETTINGS_HTML[] PROGMEM = R"HTML(<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#121212">
<title>ChixMist Settings</title>
<script>try{if(localStorage.getItem('theme')=='light')document.documentElement.className='light'}catch(e){}</script>
<style>
:root{--bg:#1c1c1e;--panel:#121212;--panel2:#1f1f22;--line:#2a2a2e;--text:#f2f2f3;--muted:#8e8e96;--accent:#f2f2f3;--accentfg:#121212;
--green:#22c55e;--orange:#f59e0b;--red:#ef4444;--blue:#3b82f6;--bbg:rgba(59,130,246,.12);color-scheme:dark}
html.light{--bg:#f4f5f7;--panel:#fff;--panel2:#f0f1f4;--line:#e2e4e9;--text:#111318;--muted:#6b7280;--accent:#111318;--accentfg:#fff;
--green:#16a34a;--orange:#d97706;--red:#dc2626;--blue:#2563eb;color-scheme:light}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:14px;background:var(--bg);color:var(--text);min-height:100vh;-webkit-tap-highlight-color:transparent}
.top{position:sticky;top:0;z-index:5;height:56px;display:flex;align-items:center;gap:12px;padding:0 16px;background:var(--panel);border-bottom:1px solid var(--line)}
.back{color:var(--muted);text-decoration:none;display:grid;place-items:center}
.back:hover{color:var(--text)}
h1{font-size:14px;font-weight:600}
.wrap{max-width:640px;margin:0 auto;padding:16px 16px 40px}
h2{font-size:12px;font-weight:600;margin:20px 2px 10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:16px}
.how{display:flex;flex-direction:column;gap:10px;font-size:13px;line-height:1.5}
.how div{display:flex;gap:10px;align-items:flex-start}
.how b{color:var(--text);font-weight:600}
.how i{font-style:normal;flex:none;width:20px;height:20px;border-radius:4px;display:grid;place-items:center;font-size:11px;font-weight:600}
.i1{background:var(--bbg);color:var(--blue)}.i2{background:rgba(239,68,68,.1);color:var(--red)}.i3{background:rgba(34,197,94,.1);color:var(--green)}
.i4{background:rgba(245,158,11,.1);color:var(--orange)}
.status{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.pill{display:inline-flex;align-items:center;font-size:11px;font-weight:500;padding:2px 8px;border-radius:999px;border:1px solid var(--line);background:var(--panel2);color:var(--muted)}
.pill.on{background:var(--bbg);color:var(--blue);border-color:rgba(59,130,246,.4)}
.zones{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.z{border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:10px 12px}
.z.hot{border-color:rgba(59,130,246,.6);background:var(--bbg)}
.z.skip{opacity:.5}
.zt{display:flex;justify-content:space-between;font-size:11px;font-weight:500;color:var(--muted)}
.z.hot .zt b{color:var(--blue)}
.zv{font-size:20px;font-weight:600;margin-top:4px}
.zv small{font-size:11px;color:var(--muted);font-weight:500;margin-left:6px}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 0;border-bottom:1px solid var(--line)}
.row:last-of-type{border-bottom:0}
.rl{font-size:13px;font-weight:600}
.rh{font-size:11px;color:var(--muted);margin-top:3px}
.step{display:flex;align-items:center;gap:6px;flex:none}
.step button{width:36px;height:36px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:18px;font-weight:500;cursor:pointer;font-family:inherit}
.step input{width:68px;height:36px;text-align:center;border-radius:6px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:inherit;font-size:15px;font-weight:600;outline:none}
.step input:focus,.fx:focus{border-color:var(--muted)}
.u{width:26px;color:var(--muted);font-size:11px}
.save{width:100%;margin-top:14px;padding:10px;border-radius:6px;border:0;background:var(--accent);color:var(--accentfg);font-weight:600;font-size:13px;cursor:pointer;font-family:inherit}
.save:disabled{opacity:.5;cursor:default}
.reset{width:100%;margin-top:12px;padding:10px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);color:var(--muted);font-weight:500;font-size:12px;cursor:pointer;font-family:inherit}
.hint{font-size:11px;color:var(--muted);line-height:1.5;margin:0 2px 10px}
.outs{display:flex;flex-direction:column;gap:12px;margin-bottom:12px}
.out.on{border-color:rgba(59,130,246,.6)}
.ohead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}
.oname{font-weight:600;font-size:14px}
.kind{font-size:10px;font-weight:500;padding:2px 6px;border-radius:4px;background:var(--panel2);color:var(--muted);margin-left:6px;vertical-align:1px}
.ostat{font-size:11px;color:var(--muted);text-align:right}
.out.on .ostat{color:var(--blue)}
.seg{display:flex;flex-wrap:wrap;background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:2px;gap:2px}
.seg button{flex:1;padding:6px 4px;border:0;border-radius:999px;background:none;color:var(--muted);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.seg button.sel{background:var(--panel);color:var(--text);font-weight:600}
.own{margin-top:6px}
.own[hidden]{display:none}
.lbl{font-size:11px;font-weight:500;color:var(--muted);margin:14px 0 6px}
.lbl:first-child{margin-top:0}
.fx{width:100%;padding:10px 12px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:13px ui-monospace,Menlo,Consolas,monospace;outline:none}
.fx.bad{border-color:var(--red)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.chips button{padding:4px 10px;border-radius:999px;border:1px solid var(--line);background:var(--panel2);color:var(--muted);font:inherit;font-size:11px;cursor:pointer}
.vars{font-size:11px;color:var(--muted);line-height:1.6;margin-top:8px}
.vars code{font:11px ui-monospace,Menlo,Consolas,monospace;color:var(--text)}
.calc{margin-top:10px;padding:10px 12px;border-radius:6px;background:var(--panel2);font:12px/1.65 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.calc i{font-style:normal;color:var(--muted)}
.err{color:var(--red);font-size:12px;margin-top:8px;min-height:1em}
.cls{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px}
.cls div{border-radius:6px;padding:6px 8px;font-size:11px;font-weight:500}
.c1{background:rgba(34,197,94,.1);color:var(--green)}.c2{background:rgba(245,158,11,.1);color:var(--orange)}.c3{background:rgba(239,68,68,.1);color:var(--red)}
.toast{position:fixed;left:16px;right:16px;bottom:16px;max-width:320px;margin-left:auto;background:var(--panel);color:var(--text);border:1px solid var(--line);
padding:12px 16px;border-radius:8px;font-size:13px;font-weight:500;transform:translateY(20px);opacity:0;pointer-events:none;transition:transform .3s,opacity .3s;box-shadow:0 10px 30px rgba(0,0,0,.35);z-index:9}
.toast.show{transform:none;opacity:1}
</style>
</head>
<body>
<header class="top"><a class="back" href="/" aria-label="Back to dashboard"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></a><h1>Misting Settings (THI)</h1></header>
<div class="wrap">

  <section class="card how">
    <div><i class="i1">1</i><p>Every zone's <b>THI</b> (Temperature-Humidity Index) is computed from its temperature and humidity with the <b>THI formula</b> below.</p></div>
    <div><i class="i2">2</i><p>When at least <b id="hZones">--</b> reach <b id="hOn">--</b> and stay there for <b id="hDelay">--</b>, the pumps <b>mist for <span id="hDur">--</span></b>.</p></div>
    <div><i class="i4">3</i><p>Then they <b>rest for <span id="hCool">--</span></b>, even if the THI is still extreme, and mist again while it stays hot.</p></div>
    <div><i class="i3">4</i><p>The hot spell ends when the THI comes down to <b id="hOff">--</b>. A pump can also read <b>one specific zone</b> with its own THI levels under <b>Individual settings</b>.</p></div>
  </section>

  <h2>Right now</h2>
  <section class="card">
    <div class="status"><span class="rh" id="follow" style="margin:0">Waiting for sensors…</span><span class="pill" id="pill">Misting OFF</span></div>
    <div class="zones" id="zones"></div>
  </section>

  <h2>Main setting</h2>
  <section class="card">
    <div class="row"><div><div class="rl">Mist ON at THI</div><div class="rh">Highest zone THI reaches this</div></div>
      <div class="step"><button data-o="m" data-k="on" data-d="-1" aria-label="Lower">&minus;</button><input id="vm_on" data-o="m" data-k="on" type="number" inputmode="decimal" step="0.1"><button data-o="m" data-k="on" data-d="1" aria-label="Higher">+</button><span class="u">THI</span></div></div>
    <div class="row"><div><div class="rl">Mist OFF at THI</div><div class="rh">Every zone's THI down to this</div></div>
      <div class="step"><button data-o="m" data-k="off" data-d="-1" aria-label="Lower">&minus;</button><input id="vm_off" data-o="m" data-k="off" type="number" inputmode="decimal" step="0.1"><button data-o="m" data-k="off" data-d="1" aria-label="Higher">+</button><span class="u">THI</span></div></div>
    <div class="cls" id="cls"></div>
    <button class="save" id="save" disabled>Save THI levels</button>
  </section>

  <h2>Misting cycle</h2>
  <section class="card">
    <div class="row"><div><div class="rl">Start delay</div><div class="rh">THI must stay at the ON level this long first</div></div>
      <div class="step"><button data-c="delay" data-d="-1" aria-label="Lower">&minus;</button><input id="c_delay" data-c="delay" type="number" inputmode="numeric" step="1"><button data-c="delay" data-d="1" aria-label="Higher">+</button><span class="u">sec</span></div></div>
    <div class="row"><div><div class="rl">Misting duration</div><div class="rh">How long one misting runs</div></div>
      <div class="step"><button data-c="dur" data-d="-1" aria-label="Lower">&minus;</button><input id="c_dur" data-c="dur" type="number" inputmode="numeric" step="1"><button data-c="dur" data-d="1" aria-label="Higher">+</button><span class="u">sec</span></div></div>
    <div class="row"><div><div class="rl">Cooldown</div><div class="rh">Rest between mistings, even if the THI is extreme</div></div>
      <div class="step"><button data-c="cool" data-d="-1" aria-label="Lower">&minus;</button><input id="c_cool" data-c="cool" type="number" inputmode="numeric" step="1"><button data-c="cool" data-d="1" aria-label="Higher">+</button><span class="u">sec</span></div></div>
    <div class="row"><div><div class="rl">Zones needed</div><div class="rh">Sensors that must reach the ON THI to start misting</div></div>
      <div class="step"><button data-c="zones" data-d="-1" aria-label="Lower">&minus;</button><input id="c_zones" data-c="zones" type="number" inputmode="numeric" step="1"><button data-c="zones" data-d="1" aria-label="Higher">+</button><span class="u">zones</span></div></div>
    <p class="hint" id="cycleNow" style="margin:10px 0 0"></p>
    <button class="save" id="cSave" disabled>Save misting cycle</button>
  </section>

  <h2>THI formula</h2>
  <section class="card">
    <div class="lbl">THI =</div>
    <input class="fx" id="fx" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80">
    <div class="chips"><button id="fxDef">Use the proposal's formula</button><button id="fxUndo">Undo changes</button></div>
    <div class="vars"><code>T</code> or <code>Tdb</code> = dry-bulb temperature (°C) · <code>RH</code> = humidity as a fraction (0–1) · <code>H</code> = humidity in % · use <code>+ − * / ^ ( ) [ ]</code>. You can write <code>0.31RH</code> or <code>(a)(b)</code> like on paper.</div>
    <div class="lbl">Computation <span id="calcFor"></span></div>
    <div class="calc" id="calc"></div>
    <div class="err" id="fxErr"></div>
    <button class="save" id="fxSave" disabled>Save formula</button>
  </section>

  <h2>Individual settings</h2>
  <p class="hint">Each pump can use the main setting, or its own: pick which zone it reads and its own THI levels. Every pump uses the same misting cycle.</p>
  <div class="outs" id="outs"></div>

  <button class="reset" id="reset">Reset everything to factory values</button>
</div>
<div class="toast" id="toast"></div>
<script>
var $=function(id){return document.getElementById(id)};
var C=null,CSTEP={delay:10,dur:5,cool:30,zones:1};
var D=null,F=null,O=[],FX=null,built=false,toastT=0,STEP={on:.5,off:.5};
function r1(v){return Math.round(v*10)/10}
function toast(m){var t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('show')},2800)}


// ---- THI formula (same rules as the controller): T or Tdb = °C, RH = 0..1, H = % ----
function fxNorm(f){return String(f).replace(/[×·]/g,'*').replace(/[−–]/g,'-')}
function fxEval(f,T,H){
  var s=fxNorm(f),i=0,RH=H/100,u=fxEval.used={};
  function sk(){while(s[i]==' ')i++}
  function starts(){sk();return i<s.length&&/[0-9.A-Za-z(\[]/.test(s[i])}
  function E(){var v=M();for(;;){sk();if(s[i]=='+'){i++;v+=M()}else if(s[i]=='-'){i++;v-=M()}else return v}}
  function M(){var v=U();for(;;){sk();if(s[i]=='*'){i++;v*=U()}else if(s[i]=='/'){i++;v/=U()}else if(starts())v*=P();else return v}}
  function U(){sk();if(s[i]=='-'){i++;return -U()}if(s[i]=='+'){i++;return U()}return P()}
  function P(){var b=R();sk();if(s[i]=='^'){i++;return Math.pow(b,U())}return b}
  function R(){
    sk();var c=s[i],r=s.slice(i),m;
    if(c=='('||c=='['){var cl=c=='('?')':']';i++;var v=E();sk();if(s[i]!=cl)throw 'Missing '+cl;i++;return v}
    if(m=/^(\d+\.?\d*|\.\d+)/.exec(r)){i+=m[0].length;return +m[0]}
    if(m=/^(tdb|rh|t|h)(?![a-z])/i.exec(r)){i+=m[0].length;var n=m[1].toLowerCase();u[n=='rh'||n=='h'?'h':'t']=1;return n=='rh'?RH:n=='h'?H:T}
    throw c==null?'Formula ends too early':'Unknown name (use T, RH or H)';
  }
  var v=E();sk();if(i<s.length)throw "Formula can't be read";return v;
}
function n4(v){var s=String(+v.toFixed(4));return v<0?'('+s+')':s}
function pretty(s){return s.replace(/\s+/g,' ').replace(/\s*\*\s*/g,' × ').replace(/([0-9A-Za-z)\]])\s*-\s*/g,'$1 − ').replace(/-/g,'−').replace(/\s*\+\s*/g,' + ').replace(/\s*\/\s*/g,' / ').trim()}
function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;')}
// Worked computation, like on paper: formula, values put in, brackets worked out, result.
function fxSteps(f,T,H){
  var s=fxNorm(f).replace(/\s+/g,' ').trim(),RH=H/100,lines=[pretty(s)];
  s=s.replace(/(tdb|rh|t|h)(?![a-z])/gi,function(m,n,off,str){
    var k=n.toLowerCase(),v=k=='rh'?String(+RH.toFixed(4)):k=='h'?String(+H.toFixed(2)):String(+T.toFixed(2));
    return (off>0&&/[0-9.)\]]/.test(str[off-1])?'*':'')+v;
  });
  lines.push(pretty(s));
  for(var guard=0;guard<20;guard++){
    var changed=false;
    s=s.replace(/([(\[])([^()\[\]]*)([)\]])/g,function(m,a,inner,b){
      if(/^\s*-?\s*[\d.]+\s*$/.test(inner))return m;
      changed=true;return a+n4(fxEval(inner,T,H))+b;
    });
    if(!changed)break;
    lines.push(pretty(s));
  }
  // Then work out each term (products/divisions) of the top-level sum
  var parts=[],d=0,st=0,prev='';
  for(var k=0;k<s.length;k++){
    var c=s[k];
    if(c=='('||c=='[')d++;else if(c==')'||c==']')d--;
    else if(!d&&(c=='+'||c=='-')&&/[0-9.)\]]/.test(prev)){parts.push(s.slice(st,k));parts.push(c);st=k+1}
    if(c!=' ')prev=c;
  }
  parts.push(s.slice(st));
  var t2=parts.map(function(p,k){return k%2?p:(/^\s*-?[\d.]+\s*$/.test(p)?p.trim():n4(fxEval(p,T,H)))}).join(' ');
  if(parts.length>1)lines.push(pretty(t2));
  var out=[],last='';
  lines.forEach(function(l){if(l!=last)out.push(l);last=l});
  return out;
}
function fxShow(f,t,h,thi){
  try{
    var st=fxSteps(f,t,h),h1='<i>T = '+t.toFixed(2)+' °C   RH = '+h.toFixed(1)+' % = '+(+(h/100).toFixed(4))+'</i>\n';
    return h1+st.map(function(l,k){return (k?'    = ':'THI = ')+esc(l)}).join('\n')+'\n    = <b>'+thi.toFixed(2)+'</b>';
  }catch(e){return 'Formula error: '+esc(String(e))}
}

// Clamp a value and keep OFF below ON. obj is the main form (F) or one output form (O[i]).
function setVal(obj,k,v){
  var L=D.limits;
  if(isNaN(v))v=obj[k];
  v=r1(Math.min(L.max,Math.max(L.min,v)));
  obj[k]=v;
  var gap=r1(obj.on-obj.off);
  if(gap<L.gapMin||gap>L.gapMax){var g=gap<L.gapMin?L.gapMin:L.gapMax;if(k=='off')obj.on=r1(obj.off+g);else obj.off=r1(obj.on-g)}
  render();
}
// Misting cycle: whole numbers within the controller's limits
function setCyc(k,v){var L=D.cycleLim[k];if(isNaN(v))v=C[k];C[k]=Math.round(Math.min(L[1],Math.max(L[0],v)));render()}
function secs(s){var m=s/60|0,r=s%60;return m?(m+' min'+(r?' '+r+' s':'')):s+' s'}
function sameCyc(a,b){return a.delay==b.delay&&a.dur==b.dur&&a.cool==b.cool&&a.zones==b.zones}
function same(a,b){return Math.abs(a.on-b.on)<.05&&Math.abs(a.off-b.off)<.05}
function zoneName(z){return z?'Zone '+z:'Highest THI zone'}

function stepper(o,k,label,hint){
  var a=' data-o="'+o+'" data-k="'+k+'"';
  return '<div class="row"><div><div class="rl">'+label+'</div><div class="rh">'+hint+'</div></div><div class="step">'+
    '<button'+a+' data-d="-1" aria-label="Lower">&minus;</button>'+
    '<input id="v'+o+'_'+k+'"'+a+' type="number" inputmode="decimal" step="0.1">'+
    '<button'+a+' data-d="1" aria-label="Higher">+</button><span class="u">THI</span></div></div>';
}
function build(){
  var h='';
  D.outputs.forEach(function(o,i){
    var zb='<button data-o="'+i+'" data-zone="0">Highest</button>';
    D.zones.forEach(function(z){zb+='<button data-o="'+i+'" data-zone="'+z.id+'">Zone '+z.id+'</button>'});
    h+='<section class="card out" id="oc'+i+'"><div class="ohead"><div class="oname">'+o.name+'<span class="kind">PUMP</span></div><div class="ostat" id="os'+i+'"></div></div>'+
      '<div class="seg" id="om'+i+'"><button data-o="'+i+'" data-mode="0">Main setting</button><button data-o="'+i+'" data-mode="1">Own setting</button></div>'+
      '<div class="own" id="ow'+i+'"><div class="lbl">Reads THI from</div><div class="seg" id="oz'+i+'">'+zb+'</div>'+
      stepper(i,'on','Turn ON at THI','Its zone THI reaches this')+
      stepper(i,'off','Turn OFF at THI','Its zone THI down to this')+
      '</div><button class="save" id="osv'+i+'" data-save="'+i+'" disabled>Save '+o.name+'</button></section>';
  });
  $('outs').innerHTML=h;
  $('cls').innerHTML='<div class="c1">Optimal &lt; '+D.thiLimit+'</div><div class="c2">Caution '+D.thiLimit+'–'+D.thiExtreme+'</div><div class="c3">Extreme &gt; '+D.thiExtreme+'</div>';
  built=true;
}
function fill(o,obj){['on','off'].forEach(function(k){var el=$('v'+o+'_'+k);if(el&&document.activeElement!==el)el.value=obj[k].toFixed(1)})}

// Live computation of the formula being edited, with the highest-THI zone (or a sample reading)
function renderFormula(){
  var el=$('fx');
  if(FX==null)FX=D.fx;
  if(document.activeElement!==el&&el.value!==FX)el.value=FX;
  var z=null;D.zones.forEach(function(q){if(q.id==D.highest)z=q});
  var t=z?z.t:32,h=z?z.h:80,err='';
  $('calcFor').textContent=z?'(Zone '+z.id+' right now)':'(sample: 32 °C, 80 %)';
  try{
    var v=fxEval(FX,t,h);
    if(!fxEval.used.t)throw 'Formula must use T (temperature)';
    if(!fxEval.used.h)throw 'Formula must use RH or H (humidity)';
    if(FX.trim().length>80)throw 'Formula is too long (80 characters max)';
    if(/[^A-Za-z0-9 .+\-*\/^()\[\]]/.test(FX))throw "Formula has a character it can't use";
    if(!isFinite(v))throw 'Formula gives no number (divide by zero?)';
    $('calc').innerHTML=fxShow(FX,t,h,v);
  }catch(e){err=String(e);$('calc').innerHTML='<i>—</i>'}
  $('fxErr').textContent=err;
  el.classList.toggle('bad',!!err);
  $('fxSave').disabled=!!err||FX.trim()==D.fx;
}

function render(){
  if(!built)build();
  // Main setting
  if(!F)F={on:D.on,off:D.off};
  fill('m',F);
  $('hOn').textContent='THI '+F.on.toFixed(1);$('hOff').textContent='THI '+F.off.toFixed(1);
  $('save').disabled=same(F,D);

  // Misting cycle
  if(!C)C={delay:D.cycle.delay,dur:D.cycle.dur,cool:D.cycle.cool,zones:D.cycle.zones};
  ['delay','dur','cool','zones'].forEach(function(k){var el=$('c_'+k);if(document.activeElement!==el)el.value=C[k]});
  $('hZones').textContent=C.zones+' zone'+(C.zones>1?'s':'');$('hDelay').textContent=secs(C.delay);
  $('hDur').textContent=secs(C.dur);$('hCool').textContent=secs(C.cool);
  var cs=D.cycle.state,cl=secs(D.cycle.left);
  $('cycleNow').textContent='Right now: '+(cs=='MISTING'?'misting, '+cl+' left':cs=='COOLDOWN'?'cooldown, '+cl+' left':cs=='STARTING'?'misting starts in '+cl:'waiting for the THI')+
    ' · Mist '+secs(C.dur)+', rest '+secs(C.cool)+', delay '+secs(C.delay);
  $('cSave').disabled=sameCyc(C,D.cycle);

  // Live zones
  var h='',hz=null;
  D.zones.forEach(function(z){
    var hot=z.id==D.highest,why='';
    if(hot)hz=z;
    if(z.t==null)why=z.online?'No data':'Offline';
    else if(!z.online)why='Offline';
    else if(z.error)why='Sensor error';
    h+='<div class="z'+(hot?' hot':'')+(z.counted?'':' skip')+'"><div class="zt"><b>Zone '+z.id+'</b><span>'+(hot?'Highest THI':why)+'</span></div>'+
      '<div class="zv">'+(z.thi==null?'--':'THI '+z.thi.toFixed(1))+'<small>'+(z.t==null?'':z.t.toFixed(1)+'° · '+z.h.toFixed(0)+'%')+'</small></div></div>';
  });
  $('zones').innerHTML=h;
  $('follow').textContent=hz?'Main setting follows Zone '+hz.id+' (THI '+hz.thi.toFixed(2)+')':'No zone has valid data yet';
  var p=$('pill');p.textContent=D.misting?'Misting ON':'Misting OFF';p.classList.toggle('on',D.misting);

  renderFormula();

  // Individual settings
  D.outputs.forEach(function(o,i){
    if(!O[i])O[i]={custom:o.custom,zone:o.zone,on:o.on,off:o.off};
    var f=O[i];
    Array.prototype.forEach.call($('om'+i).children,function(b){b.classList.toggle('sel',(b.dataset.mode=='1')==f.custom)});
    Array.prototype.forEach.call($('oz'+i).children,function(b){b.classList.toggle('sel',+b.dataset.zone==f.zone)});
    $('ow'+i).hidden=!f.custom;
    fill(i,f);
    var reads=o.custom?zoneName(o.zone):'Main setting';
    $('os'+i).textContent=(o.running?(o.auto?'ON':'ON (manual)'):'Off')+' · '+reads+(o.thi==null?' · no data':' · THI '+o.thi.toFixed(1));
    $('oc'+i).classList.toggle('on',o.running);
    var dirty=f.custom!=o.custom||(f.custom&&(f.zone!=o.zone||!same(f,o)));
    $('osv'+i).disabled=!dirty;
  });
}

function formOf(d){return d.o=='m'?F:O[+d.o]}
document.body.addEventListener('click',function(e){
  var d=e.target.dataset;if(!D)return;
  if(d.save!=null)return saveOut(+d.save,e.target);
  if(d.mode!=null){O[+d.o].custom=d.mode=='1';return render()}
  if(d.zone!=null){O[+d.o].zone=+d.zone;return render()}
  if(d.d&&d.k){var f=formOf(d);setVal(f,d.k,f[d.k]+(+d.d)*STEP[d.k])}
  if(d.d&&d.c)setCyc(d.c,C[d.c]+(+d.d)*CSTEP[d.c]);
});
document.body.addEventListener('change',function(e){var d=e.target.dataset;if(D&&d.c&&e.target.tagName=='INPUT')return setCyc(d.c,parseInt(e.target.value,10));if(D&&d.k&&e.target.tagName=='INPUT')setVal(formOf(d),d.k,parseFloat(e.target.value))});
$('fx').addEventListener('input',function(){if(!D)return;FX=fxNorm(this.value);renderFormula()});
$('fxDef').onclick=function(){if(!D)return;FX=D.def.fx;$('fx').value=FX;renderFormula()};
$('fxUndo').onclick=function(){if(!D)return;FX=D.fx;$('fx').value=FX;renderFormula()};

function post(url,msg,btn,after){
  if(btn)btn.disabled=true;
  fetch(url,{method:'POST'}).then(function(r){return r.json()}).then(function(j){
    if(j.ok===false){toast(j.error);if(btn)btn.disabled=false;return}
    D=j;after();render();toast(msg);
  }).catch(function(){toast('Could not reach the controller');if(btn)btn.disabled=false});
}
$('save').onclick=function(){post('/api/settings?on='+F.on+'&off='+F.off,'THI levels saved',this,function(){F=null})};
$('cSave').onclick=function(){post('/api/settings/cycle?delay='+C.delay+'&dur='+C.dur+'&cool='+C.cool+'&zones='+C.zones,'Misting cycle saved',this,function(){C=null})};
$('fxSave').onclick=function(){post('/api/settings/formula?fx='+encodeURIComponent(FX.trim()),'THI formula saved',this,function(){FX=null})};
function saveOut(i,btn){
  var f=O[i],q='i='+i+'&custom='+(f.custom?1:0);
  if(f.custom)q+='&zone='+f.zone+'&on='+f.on+'&off='+f.off;
  post('/api/settings/output?'+q,D.outputs[i].name+' saved',btn,function(){O[i]=null});
}
$('reset').onclick=function(){post('/api/settings/reset','Factory values restored',null,function(){F=null;C=null;O=[];FX=null})};
function poll(){
  fetch('/api/settings',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){D=j;render()})
  .catch(function(){}).then(function(){setTimeout(poll,2000)});
}
poll();
</script>
</body>
</html>
)HTML";
