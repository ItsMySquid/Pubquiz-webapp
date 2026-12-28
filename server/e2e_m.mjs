const B='http://localhost:3000',K={'x-admin-key':'pubquiz-admin','Content-Type':'application/json'};
const J=r=>r.json();const post=(p,b,a)=>fetch(B+p,{method:'POST',headers:a?K:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(J);
const get=p=>fetch(B+p).then(J);
const quiz=await post('/api/admin/quizzes',{title:'M'},1);
const act=a=>post(`/api/admin/quiz/${quiz.id}/${a}`,{},1);
const ps=[];for(const n of['A','B','C'])ps.push(await post('/api/join',{code:quiz.code,name:n}));
const r=await post(`/api/admin/quiz/${quiz.id}/rounds`,{type:'hitster',title:'M'},1);
const Q=(p,a)=>post(`/api/admin/round/${r.id}/questions`,{payload:p,answer:a},1);
await Q({starter:true},{title:'S1',year:1980,artist:'x'});
await Q({starter:true},{title:'S2',year:1990,artist:'x'});
await Q({},{title:'N1',year:1985,artist:'y'});
await Q({},{title:'N2',year:2000,artist:'y'});
await act('lobby');await act('start');await act('next');
// Q1: A goed(1), B fout(3: na 1990), C niets -> goed1 vs fout+leeg 2 -> NIET toegevoegd
await post('/api/answer',{token:ps[0].token,payload:{position:1}});
await post('/api/answer',{token:ps[1].token,payload:{position:3}});
await act('next');await act('next');
let s=await get(`/api/state/${quiz.code}`);
console.log('Q1 (meerderheid fout): tl =',s.timeline.length,'(verwacht 2)');
await act('next');
// Q2: A+B goed(3), C niets -> 2 vs 1 -> WEL toegevoegd
await post('/api/answer',{token:ps[0].token,payload:{position:2}});
await post('/api/answer',{token:ps[1].token,payload:{position:2}});
await act('next');await act('next');
s=await get(`/api/state/${quiz.code}`);
console.log('Q2 (meerderheid goed): tl =',s.timeline.length,'(verwacht 3)',JSON.stringify(s.timeline.map(c=>c.year)));
await fetch(`${B}/api/admin/quiz/${quiz.id}`,{method:'DELETE',headers:K});
console.log('opgeruimd');
