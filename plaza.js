// 题目广场、投稿、个人中心、审核后台
(()=>{
const baseHome=home, picked=new Set(), own=new Set();
const cats=['日常生活','兴趣爱好','相处与关系','思维与认知','趣味脑洞','记忆与了解'];
const names={pending:'待审核',approved:'审核通过',rejected:'审核未通过'};
const opts=cats.map((c,i)=>`<option value="${i+1}">${c}</option>`).join('');
const head=t=>`<button class="ghost" onclick="go('')">返回首页</button><h1>${t}</h1>`;
const needProfile=async()=>{if(!profile){await ok(db.rpc('save_profile',{p_name:'访客',p_avatar:'🌙'}));profile={nickname:'访客',avatar:'🌙'}}};

async function list(box,fav,admin){
  let offset=0,seq=0;
  box.innerHTML=(fav?'':`<input id="kw" placeholder="搜索问题"><div class="row"><select id="cat"><option value="">全部分类</option>${opts}</select><select id="sort"><option value="">最新</option><option value="1">最热门</option></select></div>`)+'<div id="items" style="display:grid;gap:12px"></div><button class="ghost" id="more">加载更多</button>';
  async function load(reset){
    const my=++seq; if(reset)offset=0;
    const rows=await ok(db.rpc('list_questions',{p_cat:fav?null:+$('cat').value||null,p_search:fav?'':$('kw').value.trim(),p_hot:!fav&&!!$('sort').value,p_offset:offset,p_fav:fav}));
    if(my!==seq||!box.isConnected)return;
    if(reset)$('items').innerHTML='';
    offset+=rows.length;$('more').hidden=rows.length<20;
    if(!offset)$('items').innerHTML=`<p>${fav?'还没有收藏的题目':'没有找到题目'}</p>`;
    for(const q of rows){
      const el=document.createElement('section');
      const draw=()=>{el.innerHTML=`<b>${esc(q.content)}</b><small>${cats[q.category_id-1]||''}，${esc(q.author_name)}，${new Date(q.created_at).toLocaleDateString('zh-CN')}，使用 ${q.use_count} 次</small>
        <div class="row"><button class="ghost" data-a="like">${q.liked?'♥':'♡'} ${q.likes}</button><button class="ghost" data-a="fav">${q.faved?'已收藏':'收藏'}</button><button class="ghost" data-a="pick">${picked.has(q.id)?'已加入':'加入挑战'}</button></div>${admin?'<button class="ghost" data-a="del">下架此题</button>':''}`};
      draw();
      el.onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;run(b,async()=>{
        const a=b.dataset.a;
        if(a==='pick'){picked.has(q.id)?picked.delete(q.id):picked.add(q.id)}
        else if(a==='del'){if(!confirm('确定下架？'))return;await ok(db.rpc('admin_remove',{p_q:q.id}));el.remove();return}
        else{
          await needProfile();
          const table=a==='like'?'question_likes':'question_favorites', on=a==='like'?q.liked:q.faved;
          const {error}=on?await db.from(table).delete().eq('question_id',q.id).eq('user_id',me):await db.from(table).insert({question_id:q.id,user_id:me});
          if(error&&error.code!=='23505')throw error;
          if(a==='like'){q.liked=!on;q.likes=+q.likes+(on?-1:1)}else q.faved=!on;
        }
        draw();
      })};
      $('items').append(el);
    }
  }
  const safe=r=>load(r).catch(e=>toast(e.message));
  $('more').onclick=()=>safe(false);
  if(!fav){let t;$('kw').oninput=()=>{clearTimeout(t);t=setTimeout(()=>safe(true),300)};$('cat').onchange=$('sort').onchange=()=>safe(true)}
  await load(true);
}

const pages={
  async plaza(){
    const admin=await ok(db.rpc('is_admin'));
    app.innerHTML=head('题目广场')+'<div id="box" style="display:grid;gap:12px"></div>';
    await list($('box'),false,admin);
  },
  async submit(){
    app.innerHTML=head('我要投稿')+`<section><textarea id="q" rows="3" maxlength="200" placeholder="问题内容（2 到 200 字）"></textarea><select id="c">${opts}</select><input id="nick" maxlength="16" placeholder="投稿昵称" value="${esc(profile?.nickname||'')}"><label class="row"><input type="checkbox" id="anon" style="width:auto">匿名展示</label><button id="send">提交审核</button></section>`;
    $('send').onclick=e=>run(e.target,async()=>{
      const content=$('q').value.trim(),nickname=$('nick').value.trim();
      if(content.length<2)throw Error('请填写问题内容');
      if(!nickname&&!$('anon').checked)throw Error('请填写昵称，或选择匿名');
      await needProfile();
      await ok(db.from('submissions').insert({user_id:me,category_id:+$('c').value,content,nickname,anonymous:$('anon').checked}));
      toast('已提交，等待审核');go('?p=mine');
    });
  },
  async mine(){
    const [subs,admin]=await Promise.all([ok(db.from('submissions').select('id,content,status').eq('user_id',me).order('created_at',{ascending:false})),ok(db.rpc('is_admin'))]);
    app.innerHTML=head('个人中心')+(admin?'<button onclick="go(\'?p=admin\')">审核后台</button>':'')+
    `<section><h2>我的投稿</h2>${subs.map(s=>`<div>${esc(s.content)} <small>${names[s.status]}</small>${s.status==='pending'?` <button class="ghost" data-use="${s.id}">${own.has(s.content)?'已加入，点此取消':'用在我的挑战'}</button>`:''}</div>`).join('')||'<p>还没有投稿</p>'}</section>
    <h2>我的收藏</h2><div id="box" style="display:grid;gap:12px"></div><small>我的 ID：${esc(me)}</small>`;
    app.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{
      const t=subs.find(x=>x.id===b.dataset.use).content;
      own.has(t)?own.delete(t):own.add(t);
      b.textContent=own.has(t)?'已加入，点此取消':'用在我的挑战';
    });
    await list($('box'),true,false);
  },
  async admin(){
    app.innerHTML=head('审核后台')+'<input id="kw" placeholder="搜索投稿"><div id="items" style="display:grid;gap:12px"></div>';
    const load=async()=>{
      const rows=await ok(db.rpc('admin_list',{p_search:$('kw').value.trim()}));
      $('items').innerHTML=rows.map(s=>`<section><b>${esc(s.content)}</b><small>${esc(s.nickname||'未填昵称')}${s.anonymous?'（匿名展示）':''}，投稿者 ${esc(s.user_id.slice(0,8))}，${new Date(s.created_at).toLocaleString('zh-CN')}，${names[s.status]}</small>${s.status==='pending'?`<div class="row"><button data-id="${s.id}" data-ok="1">通过</button><button class="ghost" data-id="${s.id}">拒绝</button></div>`:s.status==='approved'&&s.question_id?`<button class="ghost" data-del="${s.question_id}">下架</button>`:''}</section>`).join('')||'<p>没有投稿</p>';
    };
    $('items').onclick=e=>{const b=e.target.closest('button');if(b)run(b,async()=>{
      await ok(b.dataset.del?db.rpc('admin_remove',{p_q:b.dataset.del}):db.rpc('admin_review',{p_id:b.dataset.id,p_ok:!!b.dataset.ok}));await load();
    })};
    $('kw').onchange=()=>load().catch(e=>toast(e.message));
    await load();
  }
};

home=async invite=>{
  const p=pages[new URLSearchParams(location.search).get('p')];
  if(p)return p();
  await baseHome(invite);
  app.insertAdjacentHTML('beforeend',`<div class="row">${[['plaza','题目广场'],['submit','我要投稿'],['mine','个人中心']].map(([k,t])=>`<button class="ghost" onclick="go('?p=${k}')">${t}</button>`).join('')}</div>`);
  $('custom').insertAdjacentHTML('beforebegin',`<select id="fill" aria-label="随机题目来源"><option value="official">随机题来自官方题库</option><option value="community">随机题来自社区题库</option><option value="fav">随机题来自我的收藏</option></select>${picked.size?`<p id="sel">已手选 ${picked.size} 题 <button class="ghost" id="clear">清空</button></p>`:''}`);
  $('custom').value=[...own].map(t=>t.replace(/\s*\n\s*/g,' ')).join('\n');
  if($('clear'))$('clear').onclick=()=>{picked.clear();$('sel').remove()};
  $('create').onclick=e=>run(e.target,async()=>{
    const custom=$('custom').value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(custom.some(s=>s.length<2||s.length>200))throw Error('每道自定义题目需为 2 到 200 字');
    await saveProfile();
    const code=await ok(db.rpc('create_mix',{p_count:+$('count').value,p_ids:[...picked],p_custom:custom,p_fill:$('fill').value}));
    picked.clear();own.clear();go('?code='+code);
  });
};
})();
