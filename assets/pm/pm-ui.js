/* PingMe shared UI layer: English/Tamil switch and optional sound toggle.
   Works by translating visible text on top of each page; page scripts, APIs and data are not touched.
   Language is stored in localStorage "pmLang" (same key as the homepage). Sound is stored in "pmSound" (default off). */
(function(){
  "use strict";
  var KEY="pmLang",SKEY="pmSound",D=window.PM_TA||{},R=window.PM_TA_RE||[];
  var SKIP={SCRIPT:1,STYLE:1,CODE:1,PRE:1,TEXTAREA:1,NOSCRIPT:1,SVG:1,CANVAS:1,OPTION:0};
  var BLOCK=/^(DIV|P|SECTION|UL|OL|LI|TABLE|TR|TD|TH|H[1-6]|FORM|HEADER|FOOTER|MAIN|ARTICLE|NAV|ASIDE|BUTTON|SELECT|DETAILS)$/;
  var lang="en",busy=false,mo=null,textOrig=new WeakMap(),elOrig=new WeakMap(),attrOrig=new WeakMap();
  function norm(s){return String(s).replace(/\s+/g," ").trim()}
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){}return null}
  function tr(s){var n=norm(s);if(!n)return null;if(Object.prototype.hasOwnProperty.call(D,n))return D[n];
    for(var i=0;i<R.length;i++){var m=n.match(R[i][0]);if(m)return R[i][1].replace(/\$(\d)/g,function(_,d){return m[+d]||""})}
    var pm=n.match(/^([^:]{3,60}:)\s*(.*)$/);if(pm&&pm[2]&&Object.prototype.hasOwnProperty.call(D,pm[1])){return D[pm[1]]+" "+pm[2]}
    return null}
  function lead(s){return s.match(/^\s*/)[0]}function trail(s){return s.match(/\s*$/)[0]}
  function inlineOnly(el){for(var c=el.firstElementChild;c;c=c.nextElementSibling){if(BLOCK.test(c.tagName)||SKIP[c.tagName])return false}return true}
  function doAttrs(el){["placeholder","title","aria-label","alt"].forEach(function(a){
    if(!el.hasAttribute||!el.hasAttribute(a))return;var cur=el.getAttribute(a),m=attrOrig.get(el)||{};
    var en=(a in m&&m[a].ta===cur)?m[a].en:cur,t=tr(en);
    if(t&&t!==cur){m[a]={en:en,ta:t};attrOrig.set(el,m);el.setAttribute(a,t)}})}
  function walk(root){
    if(!root||root.nodeType!==1)return;if(SKIP[root.tagName])return;if(root.closest&&root.closest(".pm-dock,[data-pm-notr]"))return;
    doAttrs(root);
    var txt=norm(root.textContent||"");
    if(txt&&root.children.length&&inlineOnly(root)&&!root.querySelector("input,select,textarea,img,svg,canvas,video,iframe,button")){
      var cur=root.innerHTML,o=elOrig.get(root),fresh=!(o&&o.ta===cur),en=fresh?cur:o.en,key=fresh?txt:o.k,t=tr(key);
      if(t){if(cur!==t){elOrig.set(root,{en:en,ta:t,k:key});root.innerHTML=t}return}
    }
    for(var n=root.firstChild;n;n=n.nextSibling){
      if(n.nodeType===3){var v=n.nodeValue,o2=textOrig.get(n),en2=(o2&&o2.ta===v)?o2.en:v,t2=tr(en2);
        if(t2){var nv=lead(en2)+t2+trail(en2);if(nv!==v){textOrig.set(n,{en:en2,ta:nv});n.nodeValue=nv}}}
      else if(n.nodeType===1)walk(n)}
  }
  function restore(root){
    var all=[root].concat([].slice.call(root.querySelectorAll("*")));
    all.forEach(function(el){var o=elOrig.get(el);if(o&&el.innerHTML===o.ta){el.innerHTML=o.en}elOrig.delete(el);
      var m=attrOrig.get(el);if(m){Object.keys(m).forEach(function(a){if(el.getAttribute(a)===m[a].ta)el.setAttribute(a,m[a].en)});attrOrig.delete(el)}
      for(var n=el.firstChild;n;n=n.nextSibling){if(n.nodeType===3){var q=textOrig.get(n);if(q&&n.nodeValue===q.ta){n.nodeValue=q.en}textOrig.delete(n)}}})}
  function run(root){if(lang!=="ta"||busy)return;busy=true;if(mo)mo.disconnect();try{walk(root||document.body)}catch(e){}busy=false;if(mo)observe()}
  function observe(){mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["placeholder","title","aria-label"]})}
  var pend=null;
  function onMut(list){if(lang!=="ta")return;var set=[];list.forEach(function(m){var t=m.target.nodeType===3?m.target.parentNode:m.target;if(t&&set.indexOf(t)<0)set.push(t)});
    clearTimeout(pend);pend=setTimeout(function(){set.forEach(function(t){if(document.contains(t))run(t)})},30)}
  function setLang(l,persist){
    lang=l==="ta"?"ta":"en";if(persist!==false)ls(KEY,lang);document.documentElement.lang=lang;
    var b=document.getElementById("pmLangSw");if(b){b.setAttribute("aria-checked",lang==="ta"?"true":"false");b.querySelector("span").textContent=lang==="ta"?"தமிழ் ✓":"English"}
    if(lang==="ta")run(document.body);else{if(mo)mo.disconnect();restore(document.body);observe()}
    window.dispatchEvent(new CustomEvent("pmlang",{detail:lang}))}
  /* sound */
  var Sound={on:function(){return ls(SKEY)==="1"},
    set:function(v){ls(SKEY,v?"1":"0");var b=document.getElementById("pmSoundSw");if(b){b.setAttribute("aria-checked",v?"true":"false");b.querySelector("span").textContent=v?(lang==="ta"?"ஒலி ஆன்":"Sound on"):(lang==="ta"?"ஒலி ஆஃப்":"Sound off")}
      window.dispatchEvent(new CustomEvent("pmsound",{detail:!!v}))},
    speak:function(){try{if(!("speechSynthesis" in window))return;speechSynthesis.cancel();var t=(document.documentElement.lang||lang)==="ta",u=new SpeechSynthesisUtterance(t?"வணக்கம்! பிங்மீக்கு வரவேற்கிறோம்.":"Vanakkam! Welcome to PingMe.");u.lang=t?"ta-IN":"en-IN";u.rate=.95;speechSynthesis.speak(u)}catch(e){}}};
  window.PMSound=Sound;
  function mk(id,label,onclick){var b=document.createElement("button");b.type="button";b.id=id;b.className="pm-sw";b.setAttribute("role","switch");b.setAttribute("aria-checked","false");b.innerHTML="<i></i><span>"+label+"</span>";b.addEventListener("click",onclick);return b}
  function dock(opts){
    var d=document.createElement("div");d.className="pm-dock";
    if(opts.lang!==false)d.appendChild(mk("pmLangSw","English",function(){setLang(lang==="ta"?"en":"ta")}));
    if(opts.sound){d.appendChild(mk("pmSoundSw","Sound off",function(){var v=!Sound.on();Sound.set(v);if(v)Sound.speak()}))}
    document.body.appendChild(d);if(opts.sound)Sound.set(Sound.on())}
  function init(){
    var h=document.documentElement,page=h.getAttribute("data-pm")||"";
    var only=h.hasAttribute("data-pm-soundonly");
    if(only){dock({sound:true,lang:false});if(!/^((www\.)?pingmeconnect\.in|pingme-web-dhb\.pages\.dev)$/.test(location.hostname)){var s0=document.createElement("div");s0.className="pm-staging";s0.textContent="STAGING PREVIEW · alerts and WhatsApp messages are simulated";document.body.appendChild(s0)}return}
    if(page==="order"){[].forEach.call(document.querySelectorAll(".ta"),function(e){e.remove()})}
    if(!document.getElementById("pmLangSw"))dock({sound:h.hasAttribute("data-pm-sound")});
    mo=new MutationObserver(onMut);
    var saved=ls(KEY),pref=saved||((navigator.language||"").toLowerCase().indexOf("ta")===0?"ta":"en");
    setLang(pref,false);observe();
    /* staging banner: shown on every host except production */
    if(!/^((www\.)?pingmeconnect\.in|pingme-web-dhb\.pages\.dev)$/.test(location.hostname)){var s=document.createElement("div");s.className="pm-staging";s.textContent="STAGING PREVIEW · alerts and WhatsApp messages are simulated";document.body.appendChild(s);document.body.style.paddingTop="26px"}
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
