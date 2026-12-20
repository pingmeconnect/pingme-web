(()=>{
const d=document.querySelector('#film'),c=d.querySelector('canvas'),ctx=c.getContext('2d'),btn=d.querySelector('#pauseFilm'),seek=d.querySelector('input')
let time=0,playing=false,ta=false,start=0,frame,images=[],pending
const phrase=(en,t)=>ta?t:en
const load=()=>pending??=Promise.all(['cinema-car.webp','cinema-keys.webp','cinema-bag.webp','cinema-kit.webp','ping-night.svg'].map(async(n,i)=>{const im=new Image();im.src='/assets/'+n;await im.decode();images[i]=im}))
function box(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
function line(s,y,size,color='#fff',weight=750,x=360,max=640){ctx.fillStyle=color;ctx.font=weight+' '+size+'px "Segoe UI","Nirmala UI",sans-serif';ctx.textAlign='center';ctx.fillText(s,x,y,max)}
function draw(t){
const scene=[4,8,12,16,20,24,30].findIndex(x=>t<x),i=scene<0?6:scene,u=t-[0,4,8,12,16,20,24][i]
const text=[
['Car blocking your way?','கார் வழியை மறைக்கிறதா?','Look for the PingMe tag.','PingMe டேக்கைப் பாருங்கள்.'],
['Scan the QR code','QR குறியீட்டை ஸ்கேன் செய்யுங்கள்','Use your phone camera. No app needed.','போன் கேமரா போதும். தனி ஆப் தேவையில்லை.'],
['Choose a reason','காரணத்தைத் தேர்ந்தெடுங்கள்','Tap Send alert to contact the owner.','அலர்ட் அனுப்பு என்பதைத் தட்டுங்கள்.'],
['The owner gets a ping','உரிமையாளருக்குத் தகவல்','Their number stays private.','அவர்களின் எண் உங்களுக்குத் தெரியாது.'],
['Found someone’s keys?','சாவி கிடைத்ததா?','Scan the keychain to let them know.','கீசெயினை ஸ்கேன் செய்து தகவல் அனுப்புங்கள்.'],
['A bag left behind?','யாரோ பையை விட்டுச் சென்றுவிட்டார்களா?','Share a photo or location if you choose.','விரும்பினால் படம் அல்லது இடத்தைப் பகிரலாம்.'],
['PingMe Starter Kit','PingMe ஸ்டார்டர் கிட்','26 pieces  •  ₹599','26 பொருட்கள்  •  ₹599']][i]
ctx.fillStyle='#04132b';ctx.fillRect(0,0,720,1280)
let im=images[i===6?3:i===5?2:i===4?1:0],h=i===6?480:760,w=h*im.width/im.height
ctx.drawImage(im,(720-w)/2,i===6?250:146,w,h)
const g=ctx.createLinearGradient(0,146,0,906);g.addColorStop(0,'#04132b');g.addColorStop(.24,'#04132b12');g.addColorStop(.7,'#04132b00');g.addColorStop(1,'#04132b');ctx.fillStyle=g;ctx.fillRect(0,146,720,760)
ctx.drawImage(images[4],226,60,268,67)
if(i===1||i===2){
ctx.save();ctx.translate(360,516);ctx.scale(Math.min(1,.9+u*.22),1)
ctx.strokeStyle='#a7c3db';ctx.lineWidth=7;ctx.beginPath();ctx.roundRect(-186,-302,372,604,42);ctx.stroke()
box(-183,-299,366,598,39,i===1?'#00112530':'#061b36');box(-58,-281,116,19,11,'#010712')
if(i===1){ctx.strokeStyle='#00cfff';ctx.lineWidth=4;ctx.strokeRect(-108,-110,216,218);ctx.shadowColor='#00ddff';ctx.shadowBlur=18;box(-110,-102+200*Math.abs(Math.sin(u*1.5)),220,6,2,'#75faff');line(phrase('Camera','கேமரா'),243,26)}
else{line('PingMe',-182,38);[phrase('Blocking my way','வழியை மறைக்கிறது'),phrase('Lights on','விளக்கு எரிகிறது'),phrase('Parking issue','பார்க்கிங் சிக்கல்')].forEach((v,j)=>{box(-157,-116+j*80,314,65,13,j===0?'#8fe2ff':'white');line(v,-74+j*80,24,'#05214c',700,0,284)});box(-155,162,310,74,24,u>2.7?'#0546ac':'#086eff');line(phrase('Send alert','அலர்ட் அனுப்பு'),210,26);if(u>2.35&&u<3.4){ctx.strokeStyle='white';ctx.beginPath();ctx.arc(95,210,8+(u-2.35)*23,0,7);ctx.stroke()}}
ctx.restore()}
if(i===3){let y=380+70*Math.min(u*2,1);box(45,y,630,163,30,'#f7fbff');line('WhatsApp   ·   PingMe',y+59,32,'#00754f');line(phrase('Could you move your car?','காரை நகர்த்த முடியுமா?'),y+114,34,'#06152c',650,360,580)}
line(phrase(text[0],text[1]),i===6?790:936,52);line(phrase(text[2],text[3]),i===6?867:1010,i===6?52:31,'#56c6ff',650)
if(i===6){line(phrase('360 alerts in year one','முதல் வருடம் 360 அலர்ட்கள்'),940,32);line(phrase('Renew for ₹99/year thereafter','அடுத்து ஆண்டுக்கு ₹99 புதுப்பிப்பு'),994,30);line(phrase('Concept packaging','மாதிரிப் படம்'),1060,23,'#b6c9df')}
else line(phrase('DEMO   /   NO MESSAGE SENT','மாதிரி மட்டும் • தகவல் அனுப்பப்படவில்லை'),1098,20,'#bbcbe1')
line('pingmeconnect.in',1180,32)
for(let j=0;j<7;j++)box(52+j*89,1232,80,6,3,j<=i?'#18adff':'#345476')
}
function stop(){cancelAnimationFrame(frame);playing=false;btn.textContent=phrase('Play','இயக்கு')}
function tick(){time=Math.min(30,(performance.now()-start)/1000);draw(time);seek.value=time;if(time>=30)stop();else frame=requestAnimationFrame(tick)}
function play(){if(time>=30)time=0;playing=true;btn.textContent=phrase('Pause','நிறுத்து');start=performance.now()-time*1000;tick()}
btn.onclick=()=>playing?stop():play()
seek.oninput=()=>{time=+seek.value;start=performance.now()-time*1000;draw(time)}
d.onclose=stop
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
document.querySelector('#watch').onclick=async()=>{ta=document.documentElement.lang==='ta';time=0;d.showModal();btn.disabled=seek.disabled=true;try{await load();if(!d.open)return;btn.disabled=seek.disabled=false;play()}catch{btn.textContent=phrase('Reload page to retry','மீண்டும் முயலவும்');pending=null}}
d.querySelector('a').onclick=()=>d.close()
})()
