/* STAGING SAFETY GUARD. Active on every host except the production hosts (pingmeconnect.in, www, pingme-web-dhb.pages.dev); does nothing in production.
   On a preview, every request that would WRITE to the live backend (pingme-api Worker or Supabase) is answered with a
   harmless simulated success, so testing cannot send WhatsApp alerts, create orders, change credits or edit customers.
   Reads and sign-in calls pass through, so real logins can be tested safely. */
(function(){
  if(/^((www\.)?pingmeconnect\.in|pingme-web-dhb\.pages\.dev)$/.test(location.hostname)||!window.fetch)return; /* production hosts are exempt; every other host (previews, local, embeds) is guarded */
  var real=window.fetch.bind(window);
  var ALLOW=/\/auth\/v1\/(token|recover|user|logout)|\/api\/customer\/(login|secondary-verify)\b|\/api\/session\b|\/api\/prices|\/api\/payment-options|\/api\/ads|\/api\/ad-event/;
  var polls=0;
  window.fetch=function(input,init){
    try{
      var u0=typeof input==="string"?input:(input&&input.url)||"";
      if(/\/api\/session\?id=STAGING-SIM/.test(u0)){polls++;
        var body=polls>3?{session:{session_status:"replied",owner_reply:"Coming right now, 2 minutes! (simulated reply on staging)",owner_reply_ta:"இப்போதே வருகிறேன், 2 நிமிடங்களில்! (சோதனை பதில்)"}}:{session:{session_status:"waiting"}};
        return Promise.resolve(new Response(JSON.stringify(body),{status:200,headers:{"Content-Type":"application/json"}}))}
    }catch(e){}
    try{
      var url=typeof input==="string"?input:(input&&input.url)||"",method=((init&&init.method)||(input&&input.method)||"GET").toUpperCase();
      var live=/pingme-api\.pingmeconnect\.workers\.dev|\.supabase\.co/.test(url);
      if(live&&method!=="GET"&&method!=="HEAD"&&method!=="OPTIONS"&&!ALLOW.test(url)){
        console.info("[staging] simulated",method,url.replace(/\?.*/,""));
        return Promise.resolve(new Response(JSON.stringify({success:true,ok:true,staging:true,session_id:"STAGING-SIM",order_no:"STAGING-0000"}),{status:200,headers:{"Content-Type":"application/json"}}));
      }
    }catch(e){}
    return real(input,init);
  };
})();
