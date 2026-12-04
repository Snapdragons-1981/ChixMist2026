#pragma once
// Dashboard page served at http://192.168.4.1/ (see web.cpp).
// Self-contained: no external fonts or scripts, because the access point has no internet.
// Same look as the web dashboard (web/src/app/globals.css): dark by default,
// light/dark toggle remembered on the phone.

#include <pgmspace.h>

static const char INDEX_HTML[] PROGMEM = R"HTML(<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#121212">
<title>ChixMist</title>
<script>try{if(localStorage.getItem('theme')=='light')document.documentElement.className='light'}catch(e){}</script>
<style>
:root{--bg:#1c1c1e;--panel:#121212;--panel2:#1f1f22;--line:#2a2a2e;--text:#f2f2f3;--muted:#8e8e96;--accent:#f2f2f3;--accentfg:#121212;
--green:#22c55e;--orange:#f59e0b;--red:#ef4444;--blue:#3b82f6;
--gbg:rgba(34,197,94,.1);--obg:rgba(245,158,11,.1);--rbg:rgba(239,68,68,.1);--bbg:rgba(59,130,246,.12);color-scheme:dark}
html.light{--bg:#f4f5f7;--panel:#fff;--panel2:#f0f1f4;--line:#e2e4e9;--text:#111318;--muted:#6b7280;--accent:#111318;--accentfg:#fff;
--green:#16a34a;--orange:#d97706;--red:#dc2626;--blue:#2563eb;color-scheme:light}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:14px;background:var(--bg);color:var(--text);
min-height:100vh;-webkit-tap-highlight-color:transparent}
.top{position:sticky;top:0;z-index:5;height:56px;display:flex;align-items:center;gap:12px;padding:0 16px;background:var(--panel);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;letter-spacing:.06em}
.brand small{font-weight:500;letter-spacing:0;color:var(--muted);font-size:12px}
.hright{margin-left:auto;display:flex;align-items:center;gap:14px}
.ib{color:var(--muted);display:grid;place-items:center;background:none;border:0;cursor:pointer;text-decoration:none}
.ib:hover{color:var(--text)}
.live{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(34,197,94,.4);background:var(--gbg);color:var(--green);border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500}
.dot{width:6px;height:6px;border-radius:50%;background:var(--green);animation:pulse 2s infinite}
.live.off{border-color:var(--line);background:var(--panel2);color:var(--muted)}
.live.off .dot{background:var(--muted);animation:none}
@keyframes pulse{50%{opacity:.35}}
.wrap{max-width:1100px;margin:0 auto;padding:16px 16px 40px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px}
.hero{padding:16px;--st:var(--green)}
.hero[data-s=ORANGE]{--st:var(--orange)}.hero[data-s=RED]{--st:var(--red)}
.hero-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.label{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:500}
.status{font-size:28px;font-weight:600;color:var(--st);line-height:1.1;margin-top:6px;transition:color .4s}
.sub{color:var(--muted);font-size:11px;margin-top:8px}
.ring{position:relative;width:96px;height:96px;flex:none}
.ring svg{transform:rotate(-90deg)}
.ring circle{fill:none;stroke-width:7}
.ring .track{stroke:var(--line)}
.ring .prog{stroke:var(--green);stroke-linecap:round;transition:stroke-dashoffset 1s linear,stroke .4s}
.ring[data-m=MISTING] .prog{stroke:var(--blue)}.ring[data-m=COOLDOWN] .prog{stroke:var(--orange)}
.ring-in{position:absolute;inset:0;display:grid;place-content:center;text-align:center}
.ring-in b{font-size:17px;font-weight:600}
.ring-in span{font-size:10px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.06em;margin-top:2px}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:14px}
.chip{display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;background:var(--panel2);border:1px solid var(--line);font-size:11px;font-weight:500;color:var(--muted)}
.chip i{width:6px;height:6px;border-radius:50%;background:var(--muted)}
.chip.ok{color:var(--green);background:var(--gbg);border-color:rgba(34,197,94,.4)}.chip.ok i{background:var(--green)}
.chip.bad{color:var(--red);background:var(--rbg);border-color:rgba(239,68,68,.4)}.chip.bad i{background:var(--red)}
.chip.warn{color:var(--orange);background:var(--obg);border-color:rgba(245,158,11,.4)}.chip.warn i{background:var(--orange)}
.chip.info{color:var(--blue);background:var(--bbg);border-color:rgba(59,130,246,.4)}.chip.info i{background:var(--blue)}
h2{font-size:12px;font-weight:600;margin:20px 2px 10px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
h2 small{font-weight:400;color:var(--muted);font-size:11px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.zone{position:relative;overflow:hidden;padding:14px 14px 12px 17px;transition:opacity .4s}
.zone:after{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--zc,var(--line));transition:background .4s}
.zone[data-c=Optimal]{--zc:var(--green)}.zone[data-c=Caution]{--zc:var(--orange)}.zone[data-c=Extreme]{--zc:var(--red)}
.zone.dim{opacity:.55}
.zhead{display:flex;justify-content:space-between;align-items:center}
.zname{font-weight:600;font-size:13px}
.tag{font-size:10px;font-weight:500;padding:2px 6px;border-radius:4px;background:var(--panel2);color:var(--muted)}
.tag.Optimal{background:var(--gbg);color:var(--green)}.tag.Caution{background:var(--obg);color:var(--orange)}
.tag.Extreme,.tag.err{background:var(--rbg);color:var(--red)}
.readings{display:flex;gap:22px;margin:12px 0}
.rlabel{font-size:10px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}
.big{font-size:24px;font-weight:600;line-height:1}
.big small{font-size:12px;color:var(--muted);font-weight:500;margin-left:2px}
.thi{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:8px}
.thi b{color:var(--text);font-size:13px;font-weight:600}
.bar{position:relative;height:6px;border-radius:99px}
.pin{position:absolute;top:50%;width:14px;height:14px;border-radius:50%;background:var(--panel);border:3px solid var(--text);transform:translate(-50%,-50%);transition:left .8s cubic-bezier(.2,.8,.2,1)}
.meta{font-size:11px;color:var(--muted);margin-top:10px;display:flex;justify-content:space-between}
.hot{color:var(--red);font-weight:600}
.calc{margin-top:10px;border-top:1px solid var(--line);padding-top:8px}
.calc summary{font-size:11px;color:var(--muted);cursor:pointer;list-style:none;user-select:none}
.calc summary::-webkit-details-marker{display:none}
.calc summary:before{content:"+ "}.calc[open] summary:before{content:"− "}
.calc pre{margin-top:8px;padding:8px 10px;border-radius:6px;background:var(--panel2);font:11px/1.6 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word;color:var(--text)}
.calc pre i{font-style:normal;color:var(--muted)}
.ctl{display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer;user-select:none;transition:border-color .3s}
.ctl:active{opacity:.85}
.ctl.on{border-color:rgba(59,130,246,.6)}
.ico{width:36px;height:36px;border-radius:6px;display:grid;place-items:center;background:var(--panel2);color:var(--muted);transition:background .3s,color .3s;flex:none}
.ico svg{width:20px;height:20px}
.ctl.on .ico{background:var(--bbg);color:var(--blue)}
.ctl.on.pump .ico svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.cinfo{flex:1;min-width:0}
.cname{font-weight:600;font-size:13px;display:flex;align-items:center;gap:6px}
.badge{font-size:10px;font-weight:500;padding:1px 6px;border-radius:999px;border:1px solid rgba(59,130,246,.4);background:var(--bbg);color:var(--blue)}
.cstate{font-size:11px;color:var(--muted);margin-top:3px}
.ctl.on .cstate{color:var(--blue)}
.sw{width:40px;height:22px;border-radius:99px;background:var(--line);position:relative;transition:background .25s;flex:none}
.sw:after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .25s;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.ctl.on .sw{background:var(--blue)}.ctl.on .sw:after{left:20px}
.badge.off{border-color:rgba(239,68,68,.4);background:rgba(239,68,68,.1);color:var(--red)}
.ctl.busy{opacity:.6;pointer-events:none}
.stop{width:100%;margin-top:12px;padding:10px;border-radius:6px;border:0;background:var(--red);color:#fff;font-weight:600;font-size:13px;cursor:pointer;font-family:inherit}
.stop:active{opacity:.9}
.note{font-size:11px;color:var(--muted);margin:10px 2px 0;line-height:1.5}
footer{text-align:center;color:var(--muted);font-size:10px;margin-top:24px}
.toast{position:fixed;left:16px;right:16px;bottom:16px;max-width:320px;margin-left:auto;background:var(--panel);color:var(--text);border:1px solid var(--line);
padding:12px 16px;border-radius:8px;font-size:13px;font-weight:500;transform:translateY(20px);opacity:0;pointer-events:none;transition:transform .3s,opacity .3s;box-shadow:0 10px 30px rgba(0,0,0,.35);z-index:9}
.toast.show{transform:none;opacity:1}
.offline-banner{display:none;background:var(--rbg);color:var(--red);border:1px solid rgba(239,68,68,.4);padding:8px 12px;border-radius:8px;font-size:12px;font-weight:500;margin-bottom:12px}
body.lost .offline-banner{display:block}
</style>
</head>
<body>
<header class="top">
  <div class="brand"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>CHIXMIST <small>Controller</small></div>
  <div class="hright">
    <div class="live" id="live"><span class="dot"></span><span id="liveText">Connecting…</span></div>
    <button class="ib" onclick="theme()" aria-label="Toggle theme"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg></button>
    <a class="ib" href="/settings" aria-label="Settings"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></a>
  </div>
</header>
<div class="wrap">
  <div class="offline-banner">Lost connection to the controller. Check you're still on the ChixMist Wi-Fi.</div>

  <section class="card hero" id="hero" data-s="GREEN">
    <div class="hero-row">
      <div>
        <div class="label">Truck status</div>
        <div class="status" id="status">--</div>
        <div class="sub" id="statusSub">Waiting for data…</div>
      </div>
      <div class="ring" id="ring" data-m="IDLE">
        <svg width="96" height="96" viewBox="0 0 118 118"><circle class="track" cx="59" cy="59" r="50"/><circle class="prog" id="ringProg" cx="59" cy="59" r="50"/></svg>
        <div class="ring-in"><b id="ringTime">--</b><span id="ringLabel">Mist</span></div>
      </div>
    </div>
    <div class="chips">
      <span class="chip" id="chipSys"><i></i><span>System</span></span>
      <span class="chip" id="chipSd"><i></i><span>SD card</span></span>
      <span class="chip info" id="chipUp"><i></i><span>Uptime</span></span>
    </div>
  </section>

  <h2>Zones <small id="zonesSub"></small></h2>
  <div class="grid" id="zones"></div>

  <h2>Misting controls <small>Manual</small></h2>
  <div class="grid" id="outputs"></div>
  <button class="stop" id="allOff">Turn everything off</button>
  <p class="note" id="note"></p>

  <footer>ChixMist controller · 192.168.4.1</footer>
</div>
<div class="toast" id="toast"></div>

<script>
var $=function(id){return document.getElementById(id)};
var S=null,built=false,toastT=0,RING=2*Math.PI*50;
var ICON_PUMP='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C11.5 5.5 13.5 3 16.3 4.3 18.6 5.4 16 9.7 12 9.6M14.4 12c4.1-.5 6.6 1.5 5.3 4.3-1.1 2.3-5.4-.3-5.3-4.3M12 14.4c.5 4.1-1.5 6.6-4.3 5.3C5.4 18.6 8 14.3 12 14.4M9.6 12c-4.1.5-6.6-1.5-5.3-4.3C5.4 5.4 9.7 8 9.6 12"/></svg>';

function theme(){var l=document.documentElement.classList.toggle('light');try{localStorage.setItem('theme',l?'light':'dark')}catch(e){}}
function fmt(s){s=Math.max(0,s|0);return (s/60|0)+':'+('0'+s%60).slice(-2)}
function dur(s){var d=s/86400|0,h=s/3600%24|0,m=s/60%60|0;return d?d+'d '+h+'h':h?h+'h '+m+'m':m+'m '+(s%60)+'s'}
function ago(s){return s<0?'never':s<5?'just now':s<60?s+'s ago':(s/60|0)+'m ago'}
function num(v,d){return v==null?'--':v.toFixed(d)}
function setChip(id,cls,text){var c=$(id);c.className='chip '+cls;c.lastChild.textContent=text}
function toast(msg){var t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('show')},2800)}

function build(){
  var zh='',oh='';
  S.zones.forEach(function(z,i){
    zh+='<div class="card zone" id="z'+i+'"><div class="zhead"><span class="zname">Zone '+z.id+'</span><span class="tag" id="zt'+i+'"></span></div>'+
      '<div class="readings"><div><div class="rlabel">Temp</div><div class="big"><span id="zT'+i+'">--</span><small>°C</small></div></div>'+
      '<div><div class="rlabel">Humidity</div><div class="big"><span id="zH'+i+'">--</span><small>%</small></div></div></div>'+
      '<div class="thi"><span>THI <b id="zI'+i+'">--</b></span><span id="zx'+i+'"></span></div>'+
      '<div class="bar" id="zb'+i+'"><div class="pin" id="zp'+i+'"></div></div>'+
      '<div class="meta"><span id="zm'+i+'"></span><span id="zs'+i+'"></span></div>'+
      '<details class="calc"><summary>Show THI computation</summary><pre id="zc'+i+'"></pre></details></div>';
  });
  S.outputs.forEach(function(o,i){
    oh+='<div class="card ctl pump" id="o'+i+'" onclick="toggle('+i+')">'+
      '<div class="ico">'+ICON_PUMP+'</div>'+
      '<div class="cinfo"><div class="cname">'+o.name+' <span class="badge" id="ob'+i+'" hidden>AUTO</span></div><div class="cstate" id="os'+i+'">Off</div></div>'+
      '<div class="sw"></div></div>';
  });
  $('zones').innerHTML=zh;$('outputs').innerHTML=oh;
  built=true;
}

// THI bar spans 20..32; colour bands follow the controller's own thresholds
function pos(v){return Math.min(100,Math.max(0,(v-20)/12*100))}

function render(){
  if(!built)build();
  var hero=$('hero');hero.dataset.s=S.status;
  $('status').textContent=S.status;
  var n=S.zones.length;
  $('statusSub').textContent=S.hot+' of '+n+' zones hot · '+S.online+' online';

  // Ring: the misting cycle countdown (misting / cooldown / start delay),
  // otherwise the highest zone THI against the Mist ON level.
  var m=S.mist,mx=S.maxThi,frac,time,label;
  function part(left,total){return total>0?Math.min(1,Math.max(0,left/total)):0}
  if(m.state=='MISTING'){frac=part(m.left,m.dur);time=fmt(m.left);label='Misting'}
  else if(m.state=='COOLDOWN'){frac=part(m.left,m.cool);time=fmt(m.left);label='Cooldown'}
  else if(m.state=='STARTING'){frac=1-part(m.left,m.delay);time=fmt(m.left);label='Mist in'}
  else{frac=mx==null?0:Math.min(1,Math.max(0,mx/S.thiOn));time=num(mx,1);label='Max THI'}
  $('ring').dataset.m=m.state;
  var p=$('ringProg');p.style.strokeDasharray=RING;p.style.strokeDashoffset=RING*(1-frac);
  $('ringTime').textContent=time;
  $('ringLabel').textContent=label;

  setChip('chipSys',S.system?'ok':'bad',S.system?'System ON':'System OFF');
  setChip('chipSd',S.sd?'ok':'warn',S.sd?'SD card OK':'SD card missing');
  setChip('chipUp','info','Up '+dur(S.uptime));
  $('zonesSub').textContent='Mist when '+S.mist.zones+'+ zone'+(S.mist.zones>1?'s':'')+' reach THI '+S.thiOn.toFixed(1)+' · OFF at '+S.thiOff.toFixed(1);

  var a=pos(S.thiLimit),b=pos(S.thiExtreme);
  var grad='linear-gradient(90deg,var(--green) 0 '+a+'%,var(--orange) '+a+'% '+b+'%,var(--red) '+b+'%)';

  S.zones.forEach(function(z,i){
    var card=$('z'+i),tag=$('zt'+i),tagText,tagCls;
    if(z.ago<0){tagText='Waiting';tagCls=''}
    else if(!z.online){tagText='Offline';tagCls='err'}
    else if(z.error){tagText='Sensor error';tagCls='err'}
    else{tagText=z.cls;tagCls=z.cls}
    tag.textContent=tagText;tag.className='tag '+tagCls;
    card.dataset.c=(z.online&&!z.error&&z.cls)?z.cls:'';
    card.classList.toggle('dim',!z.online);
    $('zT'+i).textContent=num(z.t,1);
    $('zH'+i).textContent=num(z.h,0);
    $('zI'+i).textContent=num(z.thi,1);
    $('zx'+i).innerHTML=z.hot?'<span class="hot">Over limit</span>':'';
    $('zb'+i).style.background=grad;
    var pin=$('zp'+i);pin.style.left=(z.thi==null?0:pos(z.thi))+'%';pin.style.display=z.thi==null?'none':'';
    $('zm'+i).textContent=z.ago<0?'No data yet':z.online?'Updated '+ago(z.ago):'Last seen '+ago(z.ago);
    $('zs'+i).textContent=S.maxZone==z.id&&z.online&&!z.error?'Highest THI':'';
    var pre=$('zc'+i);
    if(pre.parentNode.open)pre.innerHTML=z.t==null?'No reading yet':fxShow(S.formula,z.t,z.h,z.thi);
  });

  var any=false;
  S.outputs.forEach(function(o,i){
    var c=$('o'+i),txt,b=$('ob'+i);
    if(o.on||o.manual||o.forcedOff)any=true;
    c.classList.toggle('on',o.on);c.classList.toggle('man',o.manual);
    b.hidden=!(o.auto||o.manual||o.forcedOff);
    b.textContent=o.forcedOff?'MANUAL OFF':o.manual?'MANUAL':'AUTO';
    b.classList.toggle('off',o.forcedOff);
    var thi=o.thi==null?'':' · THI '+o.thi.toFixed(1);
    if(o.manual&&o.on)txt='Running · manual, until THI ≤ '+o.offThi.toFixed(1);
    else if(o.manual)txt='Starting…';
    else if(o.forcedOff)txt='Off · auto resumes when THI ≤ '+o.offThi.toFixed(1);
    else if(o.on)txt='Misting · '+fmt(o.left)+' left'+thi;
    else if(o.state=='COOLDOWN')txt='Cooldown · '+fmt(o.left)+' left'+thi;
    else if(o.state=='STARTING')txt='Starts in '+fmt(o.left)+thi;
    else txt='Off'+thi+(o.thi==null?'':' (ON at '+o.onThi.toFixed(1)+')');
    $('os'+i).textContent=txt;
  });
  $('allOff').style.opacity=any?1:.6;
  $('note').textContent='When '+m.zones+'+ zone'+(m.zones>1?'s':'')+' reach THI '+S.thiOn.toFixed(1)+' for '+dur(m.delay)+
    ', the pumps mist for '+dur(m.dur)+', then rest '+dur(m.cool)+' (even if the THI is still extreme), and repeat while it stays hot. '+
    'Tap a pump to switch it ON or OFF by hand: OFF works even during automatic misting (auto takes over again once the THI falls to '+S.thiOff.toFixed(1)+'). Change the times on the Settings page.';
}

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

function setLive(ok){
  $('live').classList.toggle('off',!ok);
  $('liveText').textContent=ok?'Online':'Offline';
  document.body.classList.toggle('lost',!ok);
}

var fails=0;
function poll(){
  fetch('/api/state',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
    S=j;fails=0;render();setLive(true);
  }).catch(function(){if(++fails>=3)setLive(false)}).then(function(){setTimeout(poll,1000)});
}

function post(url,el){
  if(el)el.classList.add('busy');
  fetch(url,{method:'POST'}).then(function(r){return r.json()}).then(function(j){
    if(j.ok===false)toast(j.error);else{S=j;render()}
  }).catch(function(){toast('Could not reach the controller')}).then(function(){if(el)el.classList.remove('busy')});
}

function toggle(i){
  if(!S)return;
  var o=S.outputs[i];
  // Running (auto or manual) -> OFF; off -> manual ON
  post('/api/output?i='+i+'&on='+(o.on||o.manual?0:1),$('o'+i));
}
$('allOff').onclick=function(){post('/api/alloff');toast('All pumps off')};
document.addEventListener('toggle',function(){if(S)render()},true);
poll();
</script>
</body>
</html>
)HTML";
