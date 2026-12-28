const B='http://localhost:3000', K={'x-admin-key':'pubquiz-admin','Content-Type':'application/json'};
const J=r=>r.json();
const post=(p,b,admin)=>fetch(B+p,{method:'POST',headers:admin?K:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(J);
const get=p=>fetch(B+p).then(J);
const quiz=await post('/api/admin/quizzes',{title:'E2E'},1);
const act=a=>post(`/api/admin/quiz/${quiz.id}/${a}`,{},1);
const ps=[]; for(const n of ['A','B','C']) ps.push(await post('/api/join',{code:quiz.code,name:n}));
const rounds=[
 {t:'general',q:[{payload:{kind:'open',text:'2+2?',points:10},answer:{text:'4',aliases:['vier']}}]},
 {t:'funda',q:[{payload:{title:'Huis'},answer:{price:500000}}]},
 {t:'hitster',q:[{payload:{},answer:{title:'S1',artist:'X',year:1990}},{payload:{},answer:{title:'S2',artist:'Y',year:2000}}]},
 {t:'quotes',q:[{payload:{quote:'ha'},answer:{sender:'A'}}]},
 {t:'moments',q:[{payload:{category:'C',nominees:[{title:'m1'},{title:'m2'},{title:'m3'},{title:'m4'}]},answer:{}}]},
 {t:'top10',q:[{payload:{category:'T',count:3},answer:{items:[{rank:1,text:'een'},{rank:2,text:'twee'},{rank:3,text:'drie'}]}}]},
];
const answerFor=(ri,qi,pi)=>{
 const ans=[
  ()=>({text:['4','vier','5'][pi]}),
  ()=>({amount:[500000,510000,400000][pi]}),
  ()=>qi===0?{position:0}:{position:pi===2?0:1},
  ()=>({sender:['A','B','A'][pi]}),
  ()=>({choice:pi===2?1:0}),
  ()=>({guesses:[['een','drie'],['twee','x'],[]][pi]}),
 ]; return ans[ri](); };
for(const r of rounds){
 const rr=await post(`/api/admin/quiz/${quiz.id}/rounds`,{type:r.t,title:r.t},1);
 for(const q of r.q) await post(`/api/admin/round/${rr.id}/questions`,q,1);
}
await act('lobby'); await act('start');
let guard=0;
while(guard++<60){
 const st=await get(`/api/state/${quiz.code}`);
 if(st.status==='finished') break;
 if(st.phase==='round_intro'||st.phase==='round_end'||st.phase==='scoreboard'){await act('next');continue;}
 if(st.phase==='question'&&st.question_open){
   const p=answerFor(st.round_idx,st.question_idx,0);
   for(let i=0;i<3;i++){const pl=answerFor(st.round_idx,st.question_idx,i); if(pl) await post('/api/answer',{token:ps[i].token,payload:pl});}
   await act('next'); // close
   continue;
 }
 if(st.phase==='question'&&!st.question_open){await act('next');continue;}
 if(st.phase==='reveal'){
   const det=await get(`/api/state/${quiz.code}?token=${ps[0].token}`);
   console.log(`R${st.round_idx}Q${st.question_idx} scores:`,st.scores.map(s=>`${s.name}:${s.score}`).join(' '));
   await act('next'); continue;
 }
 await act('next');
}
const fin=await get(`/api/state/${quiz.code}`);
console.log('FINAL',fin.status,fin.scores.map(s=>`${s.name}:${s.score}(#${s.rank})`).join(' '));
const tl=await get(`/api/state/${quiz.code}?token=${ps[0].token}`);
console.log('A timeline:',JSON.stringify(tl.me.timeline));
// opruimen: testquiz verwijderen
await fetch(`${B}/api/admin/quiz/${quiz.id}`,{method:'DELETE',headers:K});
console.log('testquiz verwijderd');
