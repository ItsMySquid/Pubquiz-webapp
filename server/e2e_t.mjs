const B='http://localhost:3000',K={'x-admin-key':'pubquiz-admin','Content-Type':'application/json'};
const J=r=>r.json();const post=(p,b,a)=>fetch(B+p,{method:'POST',headers:a?K:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(J);
const get=p=>fetch(B+p).then(J);
const quiz=await post('/api/admin/quizzes',{title:'T'},1);
const act=a=>post(`/api/admin/quiz/${quiz.id}/${a}`,{},1);
const ps=[];for(const n of['A','B','C'])ps.push(await post('/api/join',{code:quiz.code,name:n}));
const r=await post(`/api/admin/quiz/${quiz.id}/rounds`,{type:'top10',title:'T'},1);
await post(`/api/admin/round/${r.id}/questions`,{payload:{category:'X',count:3},answer:{items:[{rank:1,text:'een'},{rank:2,text:'twee'},{rank:3,text:'drie'}]}},1);
// geef A punten zodat A bovenaan staat? volgorde = ranking; iedereen 0 -> join-volgorde
await act('lobby');await act('start');await act('next'); // round_intro->question init top10
let s=await get(`/api/state/${quiz.code}`);
console.log('beurt:',s.top10.order.map(o=>o.name+':'+o.lives).join(' '),'| aan zet:',s.top10.turn_player_id);
const turn=()=>get(`/api/state/${quiz.code}`).then(x=>x.top10);
const guess=async(tok,g)=>post('/api/answer',{token:tok,payload:{guess:g}});
// A aan zet: fout -> leven -1, beurt->B
let r1=await guess(ps[0].token,'fout');let t=await turn();
console.log('A fout:',r1.hit,'lives:',JSON.stringify(t.order.map(o=>o.lives)),'turn:',t.order[t.turn===undefined?0:0],t.turn_player_id);
// niet-beurt poging door A (beurt is B)
let rr=await guess(ps[0].token,'een');console.log('A uit beurt:',rr.error);
let r2=await guess(ps[1].token,'een');t=await turn();
console.log('B "een":',r2.hit,r2.pts,'found:',t.found,'next:',t.turn_player_id);
// C fout x3 -> levens op
await guess(ps[2].token,'x');await guess(ps[0].token,'x');await guess(ps[1].token,'x');
await guess(ps[2].token,'x');await guess(ps[0].token,'x');await guess(ps[1].token,'x');
await guess(ps[2].token,'x');
t=await turn();
console.log('C levens:',t.order.find(o=>o.name==='C').lives,'| turn:',t.order.find(o=>o.id===t.turn_player_id).name,'done:',t.done);
// A+B fout -> iedereen dood -> verloren
await guess(ps[0].token,'x');await guess(ps[1].token,'x');await guess(ps[0].token,'x');await guess(ps[1].token,'x');
await guess(ps[0].token,'x');await guess(ps[1].token,'x');
t=await turn();
console.log('done:',t.done,'won:',t.won,'found:',t.found);
await fetch(`${B}/api/admin/quiz/${quiz.id}`,{method:'DELETE',headers:K});console.log('opgeruimd');
