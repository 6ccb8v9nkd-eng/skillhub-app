/* SkillHub mixed-product training programmes — 2026-12-16.
   Adds a programme option to the existing single-assignment composer.
   Child assignments remain regular assignments; existing completion logic is kept.
*/
(function(){
  'use strict';
  if(window.__shMixedProgramV1)return;
  window.__shMixedProgramV1=true;
  const originals={
    open:window.openAssignmentEditor,
    pick:window.shAssignPick,
    save:window.saveAssignment,
    assignmentHtml:window.assignmentHtml
  };
  if(typeof originals.open!=='function'||typeof originals.pick!=='function'||typeof originals.save!=='function'){
    console.warn('SkillHub: programme module needs the assignment composer');
    return;
  }
  let mode='single',selected=[],saving=false;
  const list=x=>Array.isArray(x)?x:[];
  const norm=x=>String(x||'').trim().toLowerCase();
  const safe=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const identity=x=>[x.section,x.topic,x.content_id,x.kind].join('|');
  const label=s=>s==='soft'?'Soft Skills':s==='hard'?'Hard Skills':s==='typing'?'Скорость печати':s==='needs'?'Потребность':s;
  function rowsOfScope(){
    try{if(typeof assignmentScopeEmployees==='function')return list(assignmentScopeEmployees()).filter(x=>x&&x.active!==false&&x.role==='employee')}catch(_){}
    const rows=list(S?.allowed).filter(x=>x&&x.active!==false&&x.role==='employee'),role=S?.profile?.role||'';
    if(role==='mentor')return rows.filter(x=>x.manager_login===S.profile.login);
    if(role==='rs')return rows.filter(x=>x.sector_name===S.profile.sector_name);
    return rows;
  }
  function programmePreview(){
    const out=document.getElementById('shMixSelected'),btn=document.getElementById('shAsSave');
    if(!out)return;
    const bundle=mode==='program';
    document.querySelectorAll('[data-sh-mix-mode]').forEach(x=>{const on=x.dataset.shMixMode===mode;x.classList.toggle('is-active',on);x.setAttribute('aria-pressed',String(on))});
    const p=document.getElementById('shMixPanel');if(p)p.hidden=!bundle;
    const orig=document.getElementById('shAsSelected');if(orig)orig.hidden=bundle;
    const stepper=document.querySelector('.sh-as-picker');
    if(stepper)stepper.classList.toggle('sh-mix-picking',bundle);
    const chosenKeys=new Set(selected.map(identity));
    document.querySelectorAll('.sh-as-item').forEach(el=>{
      if(!bundle)return;
      const itemId=el.getAttribute('data-sh-as-id'),kind=el.getAttribute('data-sh-as-kind');
      const found=selected.some(x=>itemId?String(x.content_id)===itemId:x.kind===kind);
      el.classList.toggle('selected',found);
    });
    document.querySelectorAll('.sh-as-whole').forEach(el=>{el.textContent=bundle?'＋ Добавить всю тему':'Назначить всю тему'});
    out.innerHTML=selected.length?
      '<div class="sh-mix-count"><b>Состав программы</b><span>'+selected.length+' / 30</span></div><ol>'+
      selected.map((x,i)=>'<li><span><b>'+safe(x.title)+'</b><small>'+safe(label(x.section))+(x.topic?' · '+safe(x.topic):'')+'</small></span><button type="button" aria-label="Убрать из программы" onclick="shMixedRemove('+i+')">×</button></li>').join('')+'</ol>':
      '<div class="sh-mix-empty">Выбирайте отдельные задания из разных банковских продуктов, Hard, Soft и скорости печати. Для программы нужно минимум два.</div>';
    if(btn){
      btn.disabled=saving||(bundle?selected.length<2:!String(document.getElementById('asTitle')?.value||'').trim());
      if(bundle)btn.textContent=saving?'Сохраняем программу…':'Назначить всю программу';
      else btn.textContent='Назначить и уведомить';
    }
    const target=document.getElementById('asTarget'),hint=document.getElementById('shAsTargetHint');
    if(bundle&&target){target.disabled=false;if(Number(target.value)<=0)target.value='90'}
    if(hint&&bundle)hint.textContent='Процент применяется к тестам и скорости печати. Для ИИ и ручных ответов он не требуется.';
  }
  function setMode(next){
    if(next!=='single'&&next!=='program')return;
    if(next==='program'&&mode==='single'){
      const id=document.getElementById('asContent')?.value||'';
      const sec=document.getElementById('asSec')?.value||'',topic=document.getElementById('asTopic')?.value||'';
      const title=document.getElementById('asTitle')?.value||'';
      if(title&&sec){
        const kind=sec==='typing'?'typing':sec==='soft'?(topic.includes('ИИ')?'ai':'manual'):sec;
        const x={section:sec,topic,content_id:id,title,kind};if(!selected.some(y=>identity(y)===identity(x)))selected.push(x);
      }
    }
    mode=next;
    programmePreview();
  }
  window.shMixedMode=setMode;
  window.shMixedRemove=function(i){
    const index=Number(i);if(!Number.isInteger(index)||index<0||index>=selected.length)return;
    selected.splice(index,1);programmePreview();
  };
  window.shAssignPick=function(section,topic,contentId,title,kind){
    if(mode!=='program')return originals.pick.apply(this,arguments);
    const x={section:String(section||''),topic:String(topic||''),content_id:String(contentId||''),title:String(title||'Тренировка'),kind:String(kind||section||'hard')};
    const at=selected.findIndex(y=>identity(y)===identity(x));
    if(at>=0)selected.splice(at,1);
    else if(selected.length>=30){toast('Максимум 30 тренировок в программе');return}
    else selected.push(x);
    programmePreview();
  };
  try{shAssignPick=window.shAssignPick}catch(_){}
  window.openAssignmentEditor=function(prefill={}){
    mode='single';selected=[];saving=false;
    const r=originals.open.apply(this,arguments);
    const head=document.querySelector('.modal-head');
    if(!head||!document.getElementById('shAsSave'))return r;
    head.insertAdjacentHTML('afterend','<div class="sh-mix-modes" role="group" aria-label="Способ назначения"><button type="button" data-sh-mix-mode="single" onclick="shMixedMode('+"'single'"+')">Отдельное задание</button><button type="button" data-sh-mix-mode="program" onclick="shMixedMode('+"'program'"+')">Программа из разных продуктов</button></div>');
    document.getElementById('shAsSelected').insertAdjacentHTML('afterend','<div id="shMixPanel" class="sh-mix-panel" hidden><label class="sh-mix-title">Название программы<input id="shMixTitle" maxlength="120" value="Комплексная тренировка" placeholder="Например, Практика банковских продуктов"></label><div id="shMixSelected"></div></div>');
    if(prefill?.mode==='program')setMode('program');else programmePreview();
    return r;
  };
  try{openAssignmentEditor=window.openAssignmentEditor}catch(_){}
  function makeUUID(){
    if(!window.crypto?.getRandomValues)throw new Error('Создание программы доступно только по HTTPS');
    if(window.crypto.randomUUID)return window.crypto.randomUUID();
    const arr=new Uint8Array(16);window.crypto.getRandomValues(arr);
    arr[6]=(arr[6]&15)|64;arr[8]=(arr[8]&63)|128;
    const x=[...arr].map(n=>n.toString(16).padStart(2,'0')).join('');
    return x.slice(0,8)+'-'+x.slice(8,12)+'-'+x.slice(12,16)+'-'+x.slice(16,20)+'-'+x.slice(20);
  }
  window.saveAssignment=async function(){
    if(mode!=='program')return originals.save.apply(this,arguments);
    if(saving)return;
    if(selected.length<2){toast('Выберите минимум два задания');return}
    if(!['mentor','rs','tech_admin'].includes(S?.profile?.role)){toast('Нет доступа к назначениям');return}
    const title=String(document.getElementById('shMixTitle')?.value||'').trim();
    if(!title){toast('Введите название программы');return}
    const available=rowsOfScope();
    let recipients=String(document.getElementById('asUsers')?.value||'').split(',').map(norm).filter(Boolean);
    if(!recipients.length){toast('Выберите сотрудника или группу');return}
    if(recipients.includes('all')&&S.profile.role!=='tech_admin')recipients=available.map(x=>norm(x.login)).filter(Boolean);
    else recipients=recipients.map(x=>x==='all'?'ALL':x);
    recipients=[...new Set(recipients)];
    if(!recipients.length){toast('В доступной группе нет сотрудников');return}
    if(S.profile.role!=='tech_admin'){
      const allowed=new Set(available.map(x=>norm(x.login)));
      if(recipients.some(x=>!allowed.has(x))){toast('Можно назначать только сотрудникам своей команды или сектора');return}
    }
    const target=Number(document.getElementById('asTarget')?.value||90);
    if(!Number.isInteger(target)||target<0||target>100){toast('Порог должен быть от 0 до 100%');return}
    const due=document.getElementById('asDue')?.value||null;
    let group;
    try{group=makeUUID()}catch(e){toast(e.message);return}
    const items=selected.map((x,i)=>({
      title:x.title,section:x.section,topic:x.topic,content_id:x.content_id||null,
      target:['manual','ai'].includes(x.kind)?0:target,due,status:'active',
      recipients,created_by:S.user.id,group_id:group,group_title:title,group_order:i+1
    }));
    saving=true;programmePreview();
    try{
      const {error}=await S.sb.from('assignments').insert(items);
      if(error)throw error;
      try{if(typeof notifyRecipients==='function')await notifyRecipients('Назначена программа',title+' · '+items.length+' заданий'+(due?' · до '+due:''),recipients,'assignment')}catch(e){console.warn('SkillHub: programme notification',e)}
      closeModal();
      if(typeof syncAll==='function')await syncAll();
      if(typeof renderAssignments==='function')renderAssignments();
      toast('Программа из '+items.length+' заданий назначена');
    }catch(e){console.warn('SkillHub programme save:',e);toast('Не удалось сохранить программу: '+String(e?.message||'ошибка'))}
    finally{saving=false;programmePreview()}
  };
  try{saveAssignment=window.saveAssignment}catch(_){}
  window.assignmentHtml=function(x){
    const base=typeof originals.assignmentHtml==='function'?originals.assignmentHtml(x):
      '<div class="assignment"><b>'+safe(x.title)+'</b></div>';
    if(!x?.group_id)return base;
    const group=list(S?.assignments).filter(a=>a.group_id===x.group_id&&a.status==='active').sort((a,b)=>(a.group_order||0)-(b.group_order||0));
    const first=group[0];if(!first||String(first.id)!==String(x.id))return base;
    const login=S?.profile?.login||'';
    const done=group.filter(a=>{try{return typeof window.assignmentCompletedForUser==='function'&&window.assignmentCompletedForUser(a,login)}catch(_){return false}}).length;
    return '<div class="sh-mix-employee-progress"><b>📚 '+safe(x.group_title||'Программа обучения')+'</b><span>Выполнено '+done+' из '+group.length+'</span><div class="sh-mix-track"><i style="width:'+(group.length?done/group.length*100:0)+'%"></i></div></div>'+base;
  };
  try{assignmentHtml=window.assignmentHtml}catch(_){}
  const style=document.createElement('style');style.id='shMixedProgrammeStyle';style.textContent=
    '.sh-mix-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 15px}.sh-mix-modes button{min-height:45px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font-weight:780;cursor:pointer}.sh-mix-modes button.is-active{background:color-mix(in srgb,var(--primary) 12%,var(--panel));border-color:var(--primary);box-shadow:inset 0 0 0 1px var(--primary)}'+
    '.sh-mix-panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:13px;margin:12px 0}.sh-mix-panel[hidden]{display:none}.sh-mix-title{display:grid;gap:6px;font-size:13px;font-weight:780;margin-bottom:12px}.sh-mix-title input{padding:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:10px;max-width:100%}'+
    '.sh-mix-count{display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:8px}.sh-mix-count span{color:var(--muted)}.sh-mix-panel ol{padding:0;margin:0;display:grid;gap:7px;list-style:none;max-height:210px;overflow:auto}.sh-mix-panel li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px;border:1px solid var(--line);background:var(--bg);border-radius:10px}.sh-mix-panel li span{display:grid;gap:3px;min-width:0}.sh-mix-panel li b{font-size:13px;overflow-wrap:anywhere}.sh-mix-panel li small{font-size:11px;color:var(--muted)}.sh-mix-panel li button{border:0;background:#f43c4433;color:var(--ink);font-size:22px;border-radius:7px;cursor:pointer;min-width:32px;min-height:32px}.sh-mix-empty{font-size:12px;line-height:1.55;color:var(--muted)}'+
    '.sh-mix-employee-progress{padding:15px 13px;border:1px solid var(--primary);border-radius:13px;background:color-mix(in srgb,var(--primary) 7%,var(--panel));display:grid;gap:7px;margin:10px 0}.sh-mix-employee-progress>b{font-size:14px}.sh-mix-employee-progress>span{font-size:12px;color:var(--muted)}.sh-mix-track{height:7px;background:var(--line);border-radius:20px;overflow:hidden}.sh-mix-track i{height:100%;display:block;background:var(--primary);border-radius:20px}'+
    '@media(max-width:600px){.sh-mix-modes{grid-template-columns:1fr}.sh-mix-modes button{min-height:42px}}';
  document.head.appendChild(style);
  console.info('SkillHub: single + multi-product programme assignment enabled');
})();