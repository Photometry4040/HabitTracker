const fs = require('fs'), vm = require('vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../prototypes/Family_Value_Review_v0.13.html'),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
let doc, root;
let now=0;const released=[];class El {
 scrollIntoView(){} querySelectorAll(){return []}
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.listeners={};this.classList={add(){},remove(){}};this.open=false;this._text='';this.id='';this.isConnected=true;}
 set innerHTML(v){this.raw=v;this._text=v.replace(/<[^>]+>/g,'');this.children=[];}
 get innerHTML(){return this._text}
 set textContent(v){this._text=v;this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 setAttribute(k,v){this.attrs[k]=v}
 append(...cs){this.children.push(...cs)}
 replaceChildren(...cs){this.children.forEach(c=>c.isConnected=false);this.children=cs;this._text=''}
 addEventListener(e,fn){(this.listeners[e]??=[]).push(fn)}
 emit(e){for(const f of this.listeners[e]||[])f({currentTarget:this})}
 click(){this.emit('click')}
 focus(){doc.activeElement=this}
 showModal(){this.open=true}
 close(){this.open=false;this.emit('close')}
 all(){return this.children.flatMap(c=>[c,...c.all()])}
 querySelector(s){if(s==='h1')return new El();if(s==='button')return this.all().find(x=>x.tag==='button');const m=s.match(/\[data-id="(.*?)"\] button/);if(m)return this.all().find(x=>x.dataset.id===m[1])?.querySelector('button');return undefined;}
}
function boot(){
 const ids=Object.fromEntries(["practice","listing","sizeMode","reset", "today", "record-count", "action-list", "today-value", "week-value", "wallet-value", "growth", "range", "toggle", "metric", "bars", "chartHelp", "detailTitle", "all", "records", "wallet", "balance", "why", "reason", "estimate", "count", "history", "story", "jump", "scene", "prev", "next", "led", "budget", "trade", "nav-today", "toast", "announcement", "dialog", "dialog-title", "dialog-message", "dialog-actions"].map(id=>[id,Object.assign(new El(),{id})]));
 const tabs=Array.from(html.matchAll(/data-upcoming="(growth|wallet|more)"/g),m=>m[1]).map(s=>Object.assign(new El('button'),{dataset:{upcoming:s}}));
 doc={};ids.trade.contains=()=>true;ids.trade.querySelector=()=>new El();doc={activeElement:null,getElementById:id=>ids[id]||(ids[id]=new El()),createElement:t=>new El(t),querySelectorAll:s=>[],querySelector:s=>new El()};
 root=ids['action-list'];
 vm.runInNewContext(source.replace("      render();\n    })();","      render();document.api={replay,meet,trade:()=>t,issueMint,xinit,xmove,xsum,db:()=>xdb,rev:()=>xrev,role:i=>{xrole=i;xpaint()},cAction,coachReset,activeCard,coachPaint,graphSource,roll,analytics,select:(i,p)=>{lens=i;period=p;segment=-1;growth()},quizAction,enterQuiz,leaveQuiz,parseTopic,question,missing,session:()=>session,notes,go,growth,purse,set:(h,p,k,v,f)=>{held=h;period=p;picked=k;hide=v;filter=f;growth();purse()}};\n    })();"),{document:doc,window:{scrollTo(){}},matchMedia:()=>({matches:false}),performance:{now:()=>now},URL:{createObjectURL:()=>"blob:test",revokeObjectURL:u=>released.push(u)},setInterval(){},setTimeout:()=>1,clearTimeout(){},console});
 ids.quizBox.querySelector=()=>new El();return {ids,tabs};
}
let {ids,tabs}=boot();
function hit(op,confirm=true){
 const b=new El('button');b.textContent=op;b.dataset.tr=op;b.closest=()=>b;
 ids.trade.listeners.click[0]({target:b});
 console.log(ids.dialog.open,ids.trade.textContent.slice(0,155));if(ids.dialog.open)ids['dialog-actions'].children[confirm?1:0].click();
}
function see(s){assert(ids.trade.raw.includes(s),s)}
see('동의하고 제안 보내기');hit('send',false);see('동의하고 제안 보내기');
for(const op of ['send','switch1','agree','switch3','review','switch0','lock','switch1','finish','switch0','finish']){see('data-tr="'+op+'"');hit(op)}
see('정산 완료');see('20</td>');see('40</td>');hit('again');hit('art');see('그림 그리기 알려주기');see('value="5"');hit('restart');see('거래 1');console.log('UI mock flow OK')
const rec=doc.api.notes,pr=ids.practice,click=(id,action='complete')=>root.children.find(c=>c.dataset.id===id).all().find(c=>c.dataset.action===action).click();
function pc(op){assert(pr.raw.includes('data-pc="'+op+'"'),op);pr.listeners.click[0]({target:{closest:()=>({dataset:{pc:op}})}})}
const input=(field,value)=>pr.listeners.input[0]({target:{dataset:{field},value}});
const mark=i=>pr.listeners.change[0]({target:{dataset:{check:i},checked:true}});
const confirm=()=>ids['dialog-actions'].children[1].click();
function bal(n){assert.equal(ids['today-value'].textContent,n+'VP');assert.equal(ids['wallet-value'].textContent,'30FC')}
click('study');pc('begin');assert(ids.flowError.textContent);pc('sample');input('correct','16');pc('review');assert(ids.flowError.textContent.includes('넘을'));input('correct','12');pc('review');assert(pr.raw.includes('다시 볼 문제 3개'));pc('suggest');input('memo','<img src=x>');pc('save');bal('15,000');assert(rec.get('study').next);assert(root.children[0].all().some(el=>el.raw?.includes('&lt;img')));doc.api.growth();assert(ids.metric.textContent.includes('60,000'));
click('study','edit');pc('back');input('minutes','35');pc('review');pc('save');bal('0');click('study','edit');pc('back');input('minutes','60');input('correct','0');pc('review');pc('save');bal('15,000');
click('desk');pc('review');assert(ids.flowError.textContent.includes('끝낸'));mark(0);pc('review');pc('save');bal('15,000');click('desk','edit');pc('back');mark(1);pc('review');pr.listeners.change[0]({target:{id:'photoFile',dataset:{},files:[{type:'image/jpeg',size:120}]}});pc('save');bal('18,000');
click('meal');pc('meal');bal('20,000');click('desk','edit');pc('rest');confirm();bal('17,000');assert(released.includes('blob:test'));click('meal','edit');pc('erase');confirm();bal('15,000');
ids.reset.click();ids['dialog-actions'].children[0].click();bal('0');assert(!rec.size);
click('study');input('goal','함수');input('target','1');pc('begin');pc('tick');now=3600000;pc('use');input('count','1');pc('review');pc('save');bal('15,000');assert.equal(rec.get('study').source,'타이머');
console.log('P03A tests passed')
for(const id of ['qText','qPlan'])doc.getElementById(id);
const api=doc.api, qact=api.quizAction, curr=api.session;
const startQuiz=(v)=>{api.enterQuiz();ids.qText.value=v;qact('make');assert.equal(curr().page,'solve')};
const answerQ=(ok)=>{
 const q=curr(),i=q.index,idx=q.queue[i].choices.findIndex(v=>v.ok===ok),n=q.history[q.queue[i].id].length;
 qact('opt'+idx);qact('grade');qact('grade');assert.equal(q.history[q.queue[i].id].length,n+1);qact('next')
}
const newQ=()=>{qact('again');confirm()};
api.enterQuiz();assert.equal(curr().text,'함수');ids.qText.value='이차함수';qact('make');assert.equal(curr().page,'input');qact('eg0');qact('make');
qact('grade');assert(!curr().feedback);qact('hint');answerQ(false);qact('leave');api.enterQuiz();assert.equal(curr().index,1);answerQ(true);answerQ(false);
assert.equal(curr().page,'result');assert.equal(api.missing(curr()).length,2);qact('retry');assert.equal(curr().queue.length,2);answerQ(true);answerQ(false);qact('retry');assert.equal(curr().queue.length,1);answerQ(true);assert.deepEqual([...curr().first],[false,true,false]);assert.equal(api.missing(curr()).length,0);ids.qPlan.value='내일 복습';qact('savePlan');qact('leave');assert(ids.quizDesc.textContent.includes('내일'));bal('15,000');
api.enterQuiz();newQ();qact('eg1');qact('make');answerQ(true);answerQ(true);answerQ(true);qact('retry');assert.equal(curr().page,'result');assert.equal(curr().round,0);newQ();qact('eg2');qact('make');answerQ(false);answerQ(false);answerQ(false);qact('retry');assert.equal(curr().queue.length,3);answerQ(true);answerQ(true);answerQ(true);bal('15,000');
newQ();startQuiz('A = 가\nB = 나\nC = 다');answerQ(true);answerQ(true);answerQ(false);qact('retry');assert(curr().queue[0].prompt.includes('다'));answerQ(true);
for(const raw of ['','a=b','A=a\na=b\nB=c','y=0x+2','x+2','y=3x+1.3','y=4x+100','y=21x+3\ny=7x','y=1x+4 junk'])assert.throws(()=>api.parseTopic(raw));
let checked=0;
for(let a=-99;a<=99;a++)if(a)for(let b of [-99,-3,-1,0,1,3,99])for(let r of [0,1,2])for(let i=0;i<3;i++){
 let item=api.question(api.parseTopic('y='+a+'x'+(b<0?'':'+')+b),i,r);
 assert.equal(new Set(item.choices.map(v=>v.label)).size,3);assert.equal(item.choices.filter(v=>v.ok).length,1);
 assert.equal(+item.answer,[(a+Math.sign(a)*r),b+r,(a+Math.sign(a)*r)*(r+2)+b+r][i]);checked++
}
qact('leave');click('study','edit');pc('erase');confirm();assert.equal(curr(),null);bal('0');
console.log('P03B passed, math items',checked)
startQuiz('y=2x+3');for(const n of ['3','3','7','3']){const q=curr();if(q.page==='result'){assert.equal(api.missing(q).length,1);qact('retry')}const hit=q.queue[q.index].choices.findIndex(c=>c.label===n);assert(hit>=0);qact('opt'+hit);qact('grade');qact('next')}assert.deepEqual([...curr().first],[false,true,true]);assert.equal(api.missing(curr()).length,0);bal('0');console.log('walkthrough OK')
const periodRoll=(a,b)=>api.roll(api.graphSource(),a,b);
let today=periodRoll(25,25);assert.equal(today.hits,2);assert.equal(today.fixed.length,1);assert.equal(today.firstPct,67);assert.equal(today.pct,100);
for(const p of ['day','week','month'])for(let i=0;i<5;i++){api.select(i,p);assert.equal(ids.insights.hidden,i===4)}
api.select(2,'day');assert(ids.insights.raw.includes('오답 → 정답'));ids.compare.onclick();assert(!ids.insights.raw.includes('class="previous"'));
ids.reset.click();ids['dialog-actions'].children[0].click();
today=periodRoll(25,25);assert.equal(today.pct,null);assert.equal(today.days,0);
let w=periodRoll(21,25);assert.equal(w.days,2);assert.equal(w.mins,120);assert.equal(w.volume,33);assert.equal(w.hits,3);assert.equal(w.quiz.length,6);assert.equal(w.fixed.length,2);assert.equal(w.completed,6);assert.equal(periodRoll(14,18).mins,60);assert.equal(periodRoll(1,25).mins,360);assert.equal(periodRoll(-29,-5).mins,420);
click('study');pc('sample');input('minutes','35');pc('review');pc('save');assert.equal(periodRoll(21,25).mins,155);bal('0');
click('study','edit');pc('back');input('minutes','60');pc('review');pc('save');assert.equal(periodRoll(21,25).mins,180);bal('15,000');
click('meal','rest');click('desk');mark(0);pc('review');pc('save');assert.equal(periodRoll(25,25).rest,1);assert.equal(periodRoll(25,25).partial,1);
console.log('P03C OK: 15 views, previous, quiz recovery, empty, history, partial study, edits, habits')
const co=ids.coach,act=(...a)=>a.forEach(k=>{assert(co.raw.includes('data-co="'+k+'"'),k);co.listeners.click[0]({target:{closest:()=>({dataset:{co:k}})}})}),hasC=t=>assert(co.textContent.includes(t),t),noC=t=>assert(!co.textContent.includes(t),t);
co.querySelector=()=>new El();api.coachReset();api.go('coach');act('sample','preview','role1');hasC('아직 도착');noC('첫 단계'); 
act('role0','edit','preview','send','role2');noC('첫 단계');act('role1');hasC('첫 단계');noC('180분');act('example','plan1','reply','role0','adjust','role1','example','plan2','reply','role0','accept','finish0','role1');hasC('도움이 됐어요');act('role0','revoke');ids['dialog-actions'].children[0].click();hasC('도움이 됐어요');act('revoke');ids['dialog-actions'].children[1].click();act('role1');noC('첫 단계');noC('도움이 됐어요');act('role0','c_to1','topic1');
co.listeners.input[0]({target:{dataset:{write:'note'},value:'<img>비밀'}});act('preview','send','role1');noC('비밀');act('role2');hasC('비밀');assert(!co.raw.includes('<img>'));hasC('포함하지');act('example','reply','role0','stop','c_to0','period2');co.listeners.change[0]({target:{dataset:{field:0},checked:true}});act('preview','send','role1');hasC('학습량');noC('비밀');api.coachReset();console.log('P03D OK')
const runX=(i,k,id=2,v=0,ok=true)=>{api.role(i);assert.equal(api.xmove(k,id,v),ok,k);assert(api.xsum(api.db(),0).ok)},sx=()=>api.xsum(api.db(),0);
api.go('cash');api.xinit();
for(const q of [0,-1,31,1.5,NaN])runX(0,'apply',0,q,false);
runX(3,'apply',0,20,false);runX(0,'apply',0,30);assert.equal(sx().held,30);runX(0,'apply',0,1,false);runX(3,'approve');runX(4,'claim');assert.equal(sx().res,30);runX(3,'claim',2,0,false);runX(3,'pay',2,0,false);runX(0,'cancel',2,0,false);const staleX=api.rev();runX(4,'pay');assert(!api.xmove('pay',2,0,staleX));assert.equal(sx().held,30);assert.equal(sx().spent,30);runX(4,'pay',2,0,false);runX(1,'ack',2,0,false);runX(0,'ack');assert.equal(sx().held,0);assert.equal(sx().free,0);runX(0,'ack',2,0,false);
api.xinit(true);runX(0,'apply',0,20,false);runX(0,'apply',0,10);runX(3,'approve',3);runX(3,'claim',3);assert.equal(sx().left,0);runX(3,'uncertain',3);runX(3,'unpaid',3,0,false);runX(4,'unpaid',3);assert.equal(sx().left,10);runX(0,'cancel',3);assert.equal(sx().free,30);
api.xinit();runX(0,'apply',0,20);runX(3,'adjust',2,10);assert.equal(sx().free,30);runX(0,'apply',0,10);runX(3,'approve',3);runX(3,'claim',3);runX(3,'uncertain',3);runX(4,'verified',3);runX(0,'dispute',3);runX(0,'ack',3,0,false);runX(4,'resolve',3);runX(0,'ack',3);assert.equal(sx().free,20);
api.xinit();runX(0,'apply',0,20);runX(3,'reject');runX(0,'apply',0,20);runX(1,'apply',0,30);runX(2,'apply',0,15);runX(4,'approve',4);runX(4,'claim',4);runX(4,'incident',4);runX(4,'pay',4,0,false);assert.equal(sx().res,30);
api.meet.reset();api.xinit();const hitX=(k,id=0)=>{assert(ids.cash.raw.includes('data-x="'+k+'"'),k);ids.cash.listeners.click[0]({target:{closest:()=>({dataset:{x:k,r:id,ver:api.rev()},textContent:k})}});if(ids.dialog.open)ids['dialog-actions'].children[1].click()};
hitX('apply');hitX('role3');hitX('approve',2);hitX('claim',2);hitX('pay',2);hitX('role0');hitX('ack',2);assert.equal(sx().free,10);hitX('month11');assert(ids.cash.textContent.includes('1,000원'));console.log('P04 OK')
api.xinit()
function golden(i){
 const z=sx(),d=api.db(),all=[0,1,2,3,4].map(j=>api.xsum(d,j)),q=all.reduce((s,v)=>s+v.free+v.held,0),p=d.req.filter(r=>['P','D'].includes(r.s)).reduce((s,r)=>s+r.q,0);
 assert.equal(JSON.stringify([z.free,z.held,all[1].free,q,p,z.back*100,z.res*100,z.spent*100]),JSON.stringify(api.replay[i].slice(3)));assert(z.ok);assert.equal(all[2].free,30)
}
golden(0);for(const op of ['send','switch1','agree','switch3','review','switch0','lock'])hit(op);golden(1);runX(0,'apply',0,21,false);for(const op of ['switch1','finish','switch0','finish'])hit(op);golden(2);runX(0,'apply',0,20);golden(3);runX(3,'approve');runX(3,'claim');golden(4);runX(3,'pay');golden(5);runX(0,'ack');golden(6);
api.xinit();assert(api.issueMint('one',0,15));assert(!api.issueMint('one',0,15));assert.equal(sx().free,45);
api.xinit();for(const op of ['send','switch1','agree','switch3','review','switch0'])hit(op);runX(0,'apply',0,25);hit('lock');assert.equal(api.trade().stage,3);assert.equal(sx().free,5);runX(0,'cancel');hit('lock');assert.equal(api.trade().stage,4);hit('dispute');assert.equal(sx().held,10);hit('switch3');hit('release');hit('switch0');hit('yes');hit('switch1');hit('yes');assert.equal(sx().free,30);
api.xinit();for(const i of [0,1])assert(api.issueMint('x'+i,i,100));assert(!api.issueMint('too',0,20));assert(api.issueMint('ok',0,10));assert.equal(sx().mint,300);assert(!api.issueMint('extra',1,1));api.meet.freeze();runX(0,'apply',0,1,false);assert(!api.issueMint('x',0,1));console.log('P06 7/7, disputed cancellation, dual hold conflict, mint OK')
