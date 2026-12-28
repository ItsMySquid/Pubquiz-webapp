const B='http://localhost:3000',K={'x-admin-key':'pubquiz-admin','Content-Type':'application/json'};
const J=r=>r.json();const post=(p,b,a)=>fetch(B+p,{method:'POST',headers:a?K:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(J);
const get=p=>fetch(B+p).then(J);
const quiz=await post('/api/admin/quizzes',{title:'T2'},1);
const act=a=>post(`/api/admin/quiz/${quiz.id}/${a}`,{},1);
const ps=[];for(const n of['A','B'])ps.push(await post('/api/join',{code:quiz.code,name:n}));
const r=await post(`/api/admin/quiz/${quiz.id}/rounds`,{type:'top10',title:'T'},1);
await post(`/api/admin/round/${r.id}/questions`,{payload:{category:'X',count:3},answer:{items:[{rank:1,text:'een'},{rank:2,text:'twee'},{rank:3,text:'drie'}]}},1);
await act('lobby');await act('start');await act('next');
const guess=(i,g)=>post('/api/answer',{token:ps[i].token,payload:{guess:g}});
await guess(0,'x');await guess(1,'x');await guess(0,'x'); // 3 teamfouten -> verloren
let s=await get(`/api/state/${quiz.code}`);
console.log('3 teamfouten -> lives:',s.top10.lives,'done:',s.top10.done,'won:',s.top10.won,'(verwacht 0/true/false)');
await fetch(`${B}/api/admin/quiz/${quiz.id}`,{method:'DELETE',headers:K});
// win-scenario
const quiz2=await post('/api/admin/quizzes',{title:'T3'},1);
const act2=a=>post(`/api/admin/quiz/${quiz2.id}/${a}`,{},1);
const p2=await post('/api/join',{code:quiz2.code,name:'A'});
const r2=await post(`/api/admin/quiz/${quiz2.id}/rounds`,{type:'top10',title:'T'},1);
await post(`/api/admin/round/${r2.id}/questions`,{payload:{category:'X',count:2},answer:{items:[{rank:1,text:'een'},{rank:2,text:'twee'}]}},1);
await act2('lobby');await act2('start');await act2('next');
await post('/api/answer',{token:p2.token,payload:{guess:'een'}});
await post('/api/answer',{token:p2.token,payload:{guess:'twee'}});
s=await get(`/api/state/${quiz2.code}`);
console.log('2 gevonden -> done:',s.top10.done,'won:',s.top10.won,'open:',s.question_open,'(verwacht true/true/false)');
await fetch(`${B}/api/admin/quiz/${quiz2.id}`,{method:'DELETE',headers:K});
console.log('opgeruimd');
