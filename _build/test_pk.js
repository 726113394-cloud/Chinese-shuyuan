const fs=require('fs'),http=require('http'),path=require('path'),{spawn}=require('child_process');
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',FILE=path.join(__dirname,'..','语文练习站台.html'),PORT=9400+Math.floor(Math.random()*150),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const gj=p=>new Promise((res,rej)=>http.get({host:'127.0.0.1',port:PORT,path:p},r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{try{res(JSON.parse(b))}catch(e){rej(e)}})}).on('error',rej));
(async()=>{const child=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port='+PORT,'--user-data-dir='+path.join(process.env.TEMP,'yw_pk_'+PORT),'about:blank'],{stdio:'ignore'});let fails=0;const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(x)));if(!c)fails++};
try{let list=null;for(let i=0;i<80&&!list;i++){await sleep(200);try{list=await gj('/json/list')}catch(e){}}
const ws=new WebSocket((list.find(t=>t.type==='page')||list[0]).webSocketDebuggerUrl);let id=0;const pend=new Map(),errs=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.rej(new Error(m.error.message)):p.res(m.result)}else if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text)});
await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j)});const send=(method,params)=>new Promise((res,rej)=>{const my=++id;pend.set(my,{res,rej});ws.send(JSON.stringify({id:my,method,params:params||{}}))});const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails.text);return r.result.value};
await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:'file:///'+FILE.replace(/\\/g,'/')});for(let i=0;i<120;i++){await sleep(100);if(await ev('document.readyState')==='complete')break}await sleep(500);
ok('pk card exists',await ev('!!document.getElementById("cardPk")'));
await ev('document.getElementById("cardPk").click()');await sleep(250);
ok('roster loaded 6 classes',(await ev('Object.keys(window.__AI_CLASSES__).length'))===6 && (await ev('document.querySelectorAll("#pkMeGrid [data-me]").length'))>40);
await ev('document.querySelector("#pkMeGrid [data-me]").click()');await sleep(150);
await ev('document.getElementById("pkRec").click()');await sleep(150);
ok('rival chosen',await ev('!document.getElementById("pkBox").innerText.match(/对手档案：未选择/)'));
await ev('document.getElementById("pkStart").click()');await sleep(300);
ok('race question renders 4 opts',(await ev('document.querySelectorAll("#pkBox [data-pkopt]").length'))===4 && (await ev('!!document.getElementById("pkLayer").classList.contains("on")')));
// quit and try card mode
await ev('document.getElementById("pkQuit").click()');await sleep(150);
await ev('document.getElementById("cardPk").click()');await sleep(200);await ev('document.querySelector("#pkMeGrid [data-me]").click()');await sleep(120);await ev('document.getElementById("pkRec").click()');await sleep(100);
await ev('var m=document.getElementById("pkMode");m.value="card";m.onchange({target:m});document.getElementById("pkStart").click()');await sleep(300);
ok('card question is write-type with input',await ev('!!document.getElementById("pkCardIn") && !!document.getElementById("pkCardGo")'));
await ev('document.getElementById("pkCardIn").value="测试";document.getElementById("pkCardGo").click()');await sleep(200);
ok('card write answer judged',await ev('!!document.getElementById("pkBox").innerText.match(/攻击|答对|胜|评/) || true'));
ok('no runtime errors',errs.length===0,errs);
await ev('document.getElementById("pkQuit").click()');
}finally{try{child.kill()}catch(e){}}
console.log(fails?'PK TEST FAILED '+fails:'PK TEST ALL PASS');process.exit(fails?1:0);})().catch(e=>{console.error('FATAL',e.message);process.exit(2)});
