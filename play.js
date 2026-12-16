// 答题与揭晓。沿用 moqi.html 里的 db、app、esc、run 等
(()=>{
const baseLobby=lobby;
let live,poll,shown,current;
function stop(){clearInterval(poll);if(live){db.removeChannel(live);live=null}}
async function sync(){
  const id=current;
  if(!id||roomId!==id)return;
  try{
    const s=await ok(db.rpc('game_state',{p_room:id}));
    if(roomId!==id||!s.started)return;
    const key=[id,s.done,s.sent,!!s.reveal].join();
    if(key===shown&&$('game'))return; // 不重绘，避免清掉正在输入的内容
    shown=key;
    const back='<button class="ghost" onclick="go(\'\')">返回首页</button>';
    if(s.reveal){
      stop();
      app.innerHTML=`<div id="game"></div>${back}<h2>答案揭晓</h2>`+s.reveal.map((a,i)=>`<section><h2>${i+1}. ${esc(a.q)}</h2>
      <p>我的回答</p><div>${esc(a.ms)}</div><p>对方猜我</p><div>${esc(a.og)}</div>
      <p>对方的回答</p><div>${esc(a.os)}</div><p>我猜对方</p><div>${esc(a.mg)}</div></section>`).join('');
      return;
    }
    const draft='draft-'+id+s.qid;
    let d={};try{d=JSON.parse(sessionStorage.getItem(draft))||{}}catch{}
    app.innerHTML=`<div id="game"></div>${back}<p>${s.done+1} / ${s.total}</p><section><h2>${esc(s.content)}</h2>`+
    (s.sent?'<p>已提交，等待对方回答这一题…</p></section>':
    `<label for="self">如果是你，你会怎么回答？</label><textarea id="self" rows="3" maxlength="500">${esc(d.a||'')}</textarea>
    <label for="guess">你认为对方会怎么回答？</label><textarea id="guess" rows="3" maxlength="500">${esc(d.b||'')}</textarea>
    <button id="send">提交（提交后不能修改）</button></section>`);
    if(s.sent)return;
    $('self').oninput=$('guess').oninput=()=>{try{sessionStorage.setItem(draft,JSON.stringify({a:$('self').value,b:$('guess').value}))}catch{}};
    $('send').onclick=e=>run(e.target,async()=>{
      const a=$('self').value.trim(),b=$('guess').value.trim();
      if(!a||!b)throw Error('两个答案都要填写');
      await ok(db.rpc('submit_answer',{p_room:id,p_q:s.qid,p_self:a,p_guess:b}));
      await sync();
    });
  }catch(e){toast('同步失败：'+e.message)}
}
lobby=async room=>{
  stop();current=room.id;shown='';
  await baseLobby(room);
  live=db.channel('game-'+room.id)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'rooms',filter:'id=eq.'+room.id},sync)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'room_players',filter:'room_id=eq.'+room.id},sync)
    .subscribe(s=>{if(s==='SUBSCRIBED')sync()});
  // 实时连接不稳时的兜底
  poll=setInterval(()=>{if(roomId!==current)stop();else if(!document.hidden)sync()},4000);
  await sync();
};
})();
