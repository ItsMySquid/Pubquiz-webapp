const B='http://localhost:3000',K={'x-admin-key':'pubquiz-admin','Content-Type':'application/json'};
const J=r=>r.json();const post=(p,b,a)=>fetch(B+p,{method:'POST',headers:a?K:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(J);
const get=p=>fetch(B+p).then(J);
const quiz=await post('/api/admin/quizzes',{title:'H'},1);
const act=a=>post(`/api/admin/quiz/${quiz.id}/${a}`,{},1);
const ps=[];for(const n of['A','B'])ps.push(await post('/api/join',{code:quiz.code,name:n}));
const r=await post(`/api/admin/quiz/${quiz.id}/rounds`,{type:'hitster',title:'H'},1);
const Q=(p,a)=>post(`/api/admin/round/${r.id}/questions`,{payload:p,answer:a},1);
await Q({starter:true},{title:'Old1',artist:'x',year:1980});
await Q({starter:true},{title:'Old2',artist:'x',year:1990});
await Q({},{title:'New',artist:'y',year:1985});
await Q({},{title:'Newer',artist:'y',year:2000});
await act('lobby');await act('start');
let s=await get(`/api/state/${quiz.code}`);
console.log('intro tl:',s.timeline.length,'kaarten');
await act('next'); // open first playable (should be New, idx2)
s=await get(`/api/state/${quiz.code}`);
console.log('phase',s.phase,'qnum',s.question_num,'/',s.question_count,'vraag:',s.question.answer===undefined?'verborgen':'zichtbaar!');
await post('/api/answer',{token:ps[0].token,payload:{position:1}}); // between 1980 and 1990 -> correct
await post('/api/answer',{token:ps[1].token,payload:{position:1}}); // also correct -> only ONE card added
await act('next');await act('next'); // close->reveal
s=await get(`/api/state/${quiz.code}`);
console.log('na reveal tl:',s.timeline.length,'kaarten',JSON.stringify(s.timeline.map(c=>c.year)));
await act('next'); // next playable (Newer)
s=await get(`/api/state/${quiz.code}`);
console.log('phase',s.phase,'qnum',s.question_num);
await post('/api/answer',{token:ps[0].token,payload:{position:3}});
await act('next');await act('next');
s=await get(`/api/state/${quiz.code}`);
console.log('final tl:',s.timeline.length,'won:',s.hitster_won,'target:',s.hitster_target);
// opruimen: testquiz verwijderen
await fetch(`${B}/api/admin/quiz/${quiz.id}`,{method:'DELETE',headers:K});
console.log('testquiz verwijderd');
