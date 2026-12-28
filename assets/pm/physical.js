// Existing authenticated pages supply their Supabase client on demand.
function mountPhysical(db,admin){
 const root=document.getElementById('pm-items');
 if(!root||root.dataset.ready)return;
 root.dataset.ready='1';
 const el=(parent,tag,text='')=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node};
 const message=el(root,'p');message.setAttribute('role','status');
 const body=el(root,'div');
 async function api(op,args={}){
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error();
   const r=await fetch('https://pingme-api.pingmeconnect.workers.dev/api/items',{method:'POST',
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({op,...args})});
   const data=await r.json();
   if(!r.ok||data.staging)throw Error();
   return data;
 }
 function button(parent,title,action){
   const btn=el(parent,'button',title);btn.type='button';btn.className='secondary';btn.style.margin='5px';
   btn.onclick=async()=>{
     btn.disabled=true;message.textContent='';
     try{await action()}catch{message.textContent='Unable to confirm. Check permissions, activation code or verified contact. / சரிபார்க்க முடியவில்லை.'}
     finally{btn.disabled=false}
   };
 }
 function field(parent,title,value='',type='text'){
   const label=el(parent,'label',title+' ');label.style.display='block';
   const input=el(label,'input');input.type=type;input.value=value||'';input.autocomplete='off';input.style.maxWidth='100%';return input;
 }
 function select(parent,title,opts){
   const label=el(parent,'label',title+' '),s=el(label,'select');
   for(const [value,name] of Object.entries(opts))el(s,'option',name).value=value;
   return s;
 }
 function print(rows,privateCodes=false){
   const popup=window.open('','_blank');
   if(!popup)throw Error();
   const page=popup.document;
   el(page.head,'style','body{display:flex;flex-wrap:wrap;font:14px sans-serif}section{padding:8mm;break-inside:avoid;text-align:center}img{margin:auto}');
   for(const row of rows){
     const card=el(page.body,'section');
     if(privateCodes)el(card,'p','PRIVATE · '+row.claim);
     else new QRCode(el(card,'div'),{text:'https://pingmeconnect.in/scan/?t='+row.code,width:180,height:180,correctLevel:QRCode.CorrectLevel.M});
     el(card,'p','PM-'+row.serial+' · '+row.product);
   }
   popup.focus();popup.print();
 }
 async function adminView(){
   const product=select(body,'Product',{bike:'Bike',car:'Car',small:'Small sticker',keychain:'Keychain',luggage:'Luggage tag'});
   const batch=field(body,'Batch'),count=field(body,'Quantity (1–100)','1','number');
   const result=el(body,'div'),inventory=el(body,'div');
   let unsaved=false;
   button(body,'Generate batch',async()=>{
     if(unsaved&&!confirm('The private codes from the last batch will be lost. Continue?'))return;
     const rows=await api('generate',{product:product.value,batch:batch.value,count:count.valueAsNumber});
     result.replaceChildren();unsaved=true;
     el(result,'p','Keep private activation codes separate from public labels. They cannot be retrieved later.');
     button(result,'Print private activation slips',()=>print(rows,true));
     button(result,'Print QR sheet',()=>print(rows));
     await load();
   });
   async function load(before){
     const rows=await api('inventory',{before});inventory.replaceChildren();
     for(const r of rows){
       const line=el(inventory,'p','PM-'+r.serial+' · '+r.batch+' · '+r.product+' · '+r.state);
       if(r.state==='stock')button(line,'Print QR',()=>print([r]));
     }
     if(rows.length===100)button(inventory,'Older tags',()=>load(rows.at(-1).serial));
     if(before)button(inventory,'Newest',()=>load());
   }
   await load();
 }
 async function account(){
   const data=await api('list');body.replaceChildren();
   const claim=field(body,'Private activation code / செயல்படுத்தும் குறியீடு','','password');
   const change=async(op,args)=>{await api(op,args);await account();message.textContent='Saved / சேமிக்கப்பட்டது'};
   button(body,'Activate / செயல்படுத்து',()=>change('activate',{claim:claim.value}));
   const mode=select(body,'Alert routing / அறிவிப்புகள்',{primary:'Owner only / உரிமையாளர்',both:'Both now / இருவருக்கும்','60':'Family after 60s / 60 வினாடி','90':'Family after 90s / 90 வினாடி'});
   mode.value=data.mode;
   el(body,'small',' Verify the second number in alert settings first. Each accepted WhatsApp alert uses one credit.');
   button(body,'Save routing / சேமி',()=>change('family',{mode:mode.value}));
   for(const x of data.items){
     const panel=el(body,'details');panel.style.padding='12px 0';
     el(panel,'summary','PM-'+x.serial+' · '+x.product+' · '+x.state+(x.lost?' · Lost / தொலைந்தது':''));
     if(x.state!=='replaced'){
       const act=(op,args={})=>change(op,{serial:x.serial,...args});
       const paused=x.state==='paused';
       button(panel,paused?'Resume / தொடரவும்':'Pause / நிறுத்து',()=>act(paused?'resume':'pause'));
       button(panel,'Replace / மாற்று',()=>{if(claim.value&&confirm('Deactivate PM-'+x.serial+' permanently and use the new activation code above?'))return act('replace',{claim:claim.value})});
       el(panel,'p','Visible to anyone scanning. Never include phone numbers or private addresses. / தனிப்பட்ட விவரங்களைப் பகிர வேண்டாம்.');
       const instructions=field(panel,'Recovery instructions / மீட்பு வழிமுறை',x.instructions);
       const reward=field(panel,'Reward (optional) / சன்மானம்',x.reward);
       const handover=field(panel,'Safe public handover / பாதுகாப்பான பொது இடம்',x.handover);
       button(panel,'Save Lost Mode / தொலைந்தது',()=>act('lost',{instructions:instructions.value,reward:reward.value,handover:handover.value}));
       if(x.lost){button(panel,'Off / அணை',()=>act('off'));button(panel,'Recovered / கிடைத்தது',()=>act('recovered'))}
     }
     for(const h of x.history||[])el(panel,'p',new Date(h.at).toLocaleString()+' · '+h.action);
   }
 }
 button(root,admin?'Open inventory':'Manage tags / நிர்வகி',async()=>{if(admin){body.replaceChildren();await adminView()}else await account()});
}
