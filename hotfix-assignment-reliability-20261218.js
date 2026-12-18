/* SkillHub reliability fix — 18 Dec 2026.
   Recover queued attempts without deleting source rows; make manual assignment
   submissions robust; navigate within an assigned programme, not an entire topic.
*/
(function(){
  'use strict';
  if(window.__shProgramReliability20261218)return;
  window.__shProgramReliability20261218=true;
  const arr=x=>Array.isArray(x)?x:[];
  const baseRecord=window.recordAttempt;
  const baseManual=window.startManualContent;
  const baseNext=window.nextManualContent;
  const baseStart=window.startAssignment;
  const baseSubmit=window.submitManualAnswer;
  const baseAssignmentHtml=window.assignmentHtml;
  const msg=e=>String(e?.message||e?.error_description||e||'Неизвестная ошибка');
  const currentUser=()=>S?.profile?.login||'';
  const formDraft=id=>'sh_manual_draft_v2_'+currentUser()+'_'+id;
  let activeAssignmentId=null,flushing=null,sendingManual=false;
  function persistedQueue(){
    try{localStorage.setItem('sh7_queue',JSON.stringify(arr(S.queue)))}catch(e){console.warn('SkillHub: queue backup failed',e)}
    if(typeof window.updateNetwork==='function')try{window.updateNetwork()}catch(_){}
  }
  function validRow(r){return r&&r.id&&r.user_id&&r.login&&r.created_at&&r.section&&r.type&&Number.isFinite(Number(r.score))}
  function normalized(r){
    return {...r,details:arr(r.details)};
  }
  async function sendBatch(rows){
    return S.sb.from('attempts').insert(rows);
  }
  async function tryRow(row){
    try{
      const result=await sendBatch([row]);
      if(!result?.error)return true;
      if(String(result.error.code||'')==='23505'){
        // Remove from offline queue only when the server confirms the ID exists.
        const q=await S.sb.from('attempts').select('id').eq('id',row.id).maybeSingle();
        return !q.error&&!!q.data?.id;
      }
      console.warn('SkillHub: unsynced result preserved',result.error);
    }catch(e){console.warn('SkillHub: pending result kept for another attempt',e)}
    return false;
  }
  window.flushQueue=async function(){
    if(flushing)return flushing;
    if(!S?.sb||!S?.user||!navigator.onLine||!arr(S.queue).length)return;
    const myLogin=currentUser(),myUid=String(S.user.id||'');
    const original=arr(S.queue).filter(r=>r&&r.login===myLogin&&String(r.user_id)===myUid);
    if(!original.length)return;
    flushing=(async()=>{
      const saved=new Set(),usable=original.filter(validRow).map(normalized);
      if(usable.length){
        try{
          const answer=await sendBatch(usable);
          if(!answer?.error)usable.forEach(r=>saved.add(r.id));
          else{
            console.warn('SkillHub: trying queued attempts individually after batch error',answer.error);
            for(const row of usable){if(await tryRow(row))saved.add(row.id)}
          }
        }catch(e){console.warn('SkillHub: server unavailable, queued attempts retained',e)}
      }
      if(saved.size){
        S.queue=arr(S.queue).filter(r=>!(r&&r.login===myLogin&&String(r.user_id)===myUid&&saved.has(r.id)));
        persistedQueue();
        if(typeof window.syncAll==='function')Promise.resolve(window.syncAll()).catch(()=>{});
      }
      return {saved:saved.size,remaining:arr(S.queue).filter(r=>r?.login===myLogin).length};
    })();
    try{return await flushing}finally{flushing=null}
  };
  try{flushQueue=window.flushQueue}catch(_){}
  if(typeof baseRecord==='function'){
    window.recordAttempt=function(data){
      return baseRecord.call(this,{...(data||{}),details:arr(data?.details)});
    };
    try{recordAttempt=window.recordAttempt}catch(_){}
  }
  window.shSyncMyResults=function(){
    Promise.resolve(window.flushQueue()).then(x=>{
      if(typeof toast==='function')toast(x?.remaining?('Синхронизировано '+(x.saved||0)+'. Ещё '+x.remaining+' попыток ждут соединения.'):'Результаты синхронизированы');
    }).catch(e=>{if(typeof toast==='function')toast('Не удалось синхронизировать. Результаты остаются на устройстве.')});
  };
  function renderQueueBanner(){
    const h=document.getElementById('page-home');if(!h||!S?.profile||S.profile.role!=='employee')return;
    const n=arr(S.queue).filter(r=>r?.login===currentUser()).length;
    const old=h.querySelector('#shPendingResultBanner');
    if(old)old.remove();
    if(n)h.insertAdjacentHTML('afterbegin','<div id="shPendingResultBanner" class="sh-safe-banner"><div><b>Есть несохранённые результаты: '+n+'</b><small>Они пока находятся в этом браузере. Не очищайте данные сайта.</small></div><button type="button" class="btn primary" onclick="shSyncMyResults()">Синхронизировать</button></div>');
  }
  const baseHome=window.renderHome;
  if(typeof baseHome==='function'){
    window.renderHome=function(){const x=baseHome.apply(this,arguments);renderQueueBanner();return x};
    try{renderHome=window.renderHome}catch(_){}
  }
  if(typeof baseStart==='function'){
    window.startAssignment=function(id){activeAssignmentId=String(id);return baseStart.apply(this,arguments)};
    try{startAssignment=window.startAssignment}catch(_){}
  }
  if(typeof baseNext==='function'){
    window.nextManualContent=function(id){
      const current=arr(S?.assignments).find(x=>String(x.id)===activeAssignmentId);
      if(current?.content_id&&String(current.content_id)===String(id)&&current.group_id){
        const ordered=arr(S.assignments).filter(x=>x.group_id===current.group_id&&x.status==='active'&&arr(x.recipients).some(r=>r==='ALL'||r===currentUser())).sort((a,b)=>Number(a.group_order||0)-Number(b.group_order||0));
        const i=ordered.findIndex(x=>String(x.id)===String(current.id));
        if(i>=0&&i<ordered.length-1)return window.startAssignment(ordered[i+1].id);
        activeAssignmentId=null;
        if(typeof go==='function')go('home');
        if(typeof toast==='function')toast('Последнее назначенное задание программы завершено');
        return;
      }
      activeAssignmentId=null;
      return baseNext.apply(this,arguments);
    };
    try{nextManualContent=window.nextManualContent}catch(_){}
  }
  if(typeof baseManual==='function'){
    window.startManualContent=function(id){
      const r=baseManual.apply(this,arguments),textarea=document.getElementById('manualAnswerInput');
      if(textarea&&String(id)){
        let draft='';try{draft=localStorage.getItem(formDraft(id))||''}catch(_){}
        if(draft&&!textarea.value)textarea.value=draft;
      }
      return r;
    };
    try{startManualContent=window.startManualContent}catch(_){}
  }
  document.addEventListener('input',e=>{
    if(e.target?.id==='manualAnswerInput'){
      const id=e.target.closest('[data-sh-manual-content]')?.dataset?.shManualContent;
      const assignment=arr(S?.assignments).find(x=>String(x.id)===activeAssignmentId);
      const contentId=id||assignment?.content_id;
      if(contentId)try{localStorage.setItem(formDraft(contentId),e.target.value)}catch(_){}
    }
  });
  async function withDeadline(promise,limit=22000){
    let timer;
    try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('TIMEOUT')),limit)})])}
    finally{clearTimeout(timer)}
  }
  async function refreshAuth(){
    if(!S?.sb?.auth?.refreshSession)return false;
    try{const r=await S.sb.auth.refreshSession();return !r?.error&&!!r?.data?.session}catch(_){return false}
  }
  function submitFailureText(e){
    const t=msg(e),code=Number(e?.status)||0;
    if(/ALREADY_PENDING/i.test(t))return 'Этот ответ уже отправлен руководителю на проверку.';
    if(/ALREADY_ACCEPTED/i.test(t))return 'Этот ответ уже принят.';
    if(/MANAGER_NOT_ASSIGNED/i.test(t))return 'У сотрудника не указан руководитель группы.';
    if(code===401||/JWT|unauthoriz|token.*expir/i.test(t))return 'Сессия входа истекла. Ответ сохранён как черновик. Войдите заново и отправьте его.';
    if(t==='TIMEOUT')return 'Сервер не подтвердил отправку. Ответ сохранён как черновик. Проверьте статус перед повторной отправкой.';
    return 'Не удалось отправить ответ: '+t+'. Черновик сохранён в этом браузере.';
  }
  window.submitManualAnswer=async function(id){
    if(sendingManual)return;
    const field=document.getElementById('manualAnswerInput');
    const answer=String(field?.value||'').trim();
    if(answer.length<3){if(typeof toast==='function')toast('Введите ответ из нескольких слов');return}
    const draft=formDraft(id);
    try{localStorage.setItem(draft,answer)}catch(_){}
    const btn=document.querySelector('[onclick="submitManualAnswer(\''+id+'\')"]');
    const before=btn?.textContent||'Отправить на проверку';
    sendingManual=true;
    if(btn){btn.disabled=true;btn.textContent='Отправляем ответ…'}
    try{
      if(!navigator.onLine)throw new Error('Нет соединения с интернетом');
      let result=await withDeadline(S.sb.rpc('submit_manual_answer',{p_content_id:id,p_answer:answer}));
      if(result?.error&&(Number(result.error.status)===401||/JWT|unauthoriz|token.*expir/i.test(msg(result.error)))){
        if(await refreshAuth())result=await withDeadline(S.sb.rpc('submit_manual_answer',{p_content_id:id,p_answer:answer}));
      }
      if(result?.error)throw result.error;
      try{localStorage.removeItem(draft)}catch(_){}
      // Server RPC returned success. Reloading the entire app must not block the UI.
      try{await withDeadline(Promise.resolve(typeof syncAll==='function'?syncAll():null),8500)}catch(e){console.warn('SkillHub: post-save refresh delayed',e)}
      const panel=document.getElementById('page-run');
      if(panel)panel.innerHTML='<div class="card" style="max-width:680px;margin:auto;padding:28px"><div style="font-size:30px">✓</div><h2>Ответ сохранён</h2><p>Задание отправлено руководителю группы. Оценка появится после проверки.</p><div class="actions"><button type="button" class="btn primary" onclick="nextManualContent(\''+String(id).replace(/[^0-9a-f-]/gi,'')+'\')">Следующее задание →</button><button type="button" class="btn secondary" onclick="go(\'home\')">К заданиям</button></div></div>';
      if(typeof toast==='function')toast('Ответ сохранён на сервере');
    }catch(e){
      console.warn('SkillHub: manual answer not confirmed',e);
      if(typeof toast==='function')toast(submitFailureText(e));
      if(btn){btn.disabled=false;btn.textContent=before}
    }finally{sendingManual=false}
  };
  try{submitManualAnswer=window.submitManualAnswer}catch(_){}
  if(typeof baseAssignmentHtml==='function'){
    window.assignmentHtml=function(a){
      let html=baseAssignmentHtml.apply(this,arguments);
      const content=a?.content_id&&arr(S?.content).find(x=>x.id===a.content_id);
      if(content?.type==='manual'){
        const rows=arr(S?.manualAnswers).filter(x=>x.content_id===a.content_id&&x.login===currentUser()).sort((x,y)=>Date.parse(y.updated_at||y.created_at)-Date.parse(x.updated_at||x.created_at));
        if(rows.length){
          const status=rows[0].status;
          const note=status==='submitted'?'Ответ отправлен, на проверке у РГ':status==='accepted'?'Ответ принят РГ':status==='revision_requested'?'Требуется доработка':'';
          if(note)html='<div class="sh-safe-item-status">'+note+'</div>'+html;
        }
      }
      return html;
    };
    try{assignmentHtml=window.assignmentHtml}catch(_){}
  }

  // AI outcomes are stored in soft_ai_sessions, not in attempts.
  // Read actual completed sessions (RLS-scoped) rather than inventing a score.
  const aiSessions=new Map();
  const baseCompleted=window.assignmentCompletedForUser;
  let aiLastRead=0,aiBusy=null;
  window.assignmentCompletedForUser=function(a,login,attemptRows){
    if(a?.section==='soft'&&String(a.topic||'').includes('ИИ')){
      const since=Date.parse(a.created_at||0);
      return arr(aiSessions.get(String(login))).some(t=>Number.isFinite(since)&&Date.parse(t.completed_at||0)>=since&&String(t.topic||'').includes('негатив'));
    }
    return typeof baseCompleted==='function'?baseCompleted.apply(this,arguments):false;
  };
  try{assignmentCompletedForUser=window.assignmentCompletedForUser}catch(_){}
  async function loadAISessions(){
    if(!S?.sb||!S?.user||!navigator.onLine)return;
    const now=Date.now();
    if(aiBusy)return aiBusy;
    if(now-aiLastRead<20000)return;
    aiLastRead=now;
    aiBusy=(async()=>{
      try{
        const {data,error}=await S.sb.from('soft_ai_sessions')
          .select('login,topic,created_at,completed_at')
          .not('completed_at','is',null).order('completed_at',{ascending:false}).limit(300);
        if(error)throw error;
        aiSessions.clear();
        for(const row of arr(data)){
          const key=String(row.login||'');if(!aiSessions.has(key))aiSessions.set(key,[]);
          aiSessions.get(key).push(row);
        }
        if(S?.currentPage==='home'&&typeof window.renderHome==='function')window.renderHome();
      }catch(e){console.warn('SkillHub: completed AI session check unavailable',e)}
    })();
    try{await aiBusy}finally{aiBusy=null}
  }
  const baseSync=window.syncAll;
  if(typeof baseSync==='function'){
    window.syncAll=function(){
      const r=baseSync.apply(this,arguments);
      Promise.resolve(r).then(()=>loadAISessions()).catch(()=>{});
      return r;
    };
    try{syncAll=window.syncAll}catch(_){}
  }

  const st=document.createElement('style');st.textContent='.sh-safe-banner{border:1px solid #dcb66080;background:color-mix(in srgb,var(--primary) 6%,var(--panel));border-radius:16px;padding:12px 15px;display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:15px}.sh-safe-banner div{display:grid;gap:4px}.sh-safe-banner small{color:var(--muted);font-size:12px}.sh-safe-item-status{font-size:12px;color:var(--primary);font-weight:850;margin:10px 0 3px}@media(max-width:600px){.sh-safe-banner{flex-wrap:wrap}}';document.head.appendChild(st);
  // This is a safe asynchronous sync of existing, locally queued attempts.
  if(document.readyState==='complete')setTimeout(()=>{Promise.resolve(window.flushQueue()).catch(()=>{})},700);
  else window.addEventListener('load',()=>setTimeout(()=>{Promise.resolve(window.flushQueue()).catch(()=>{})},700),{once:true});
  console.info('SkillHub: attempt queue and assigned manual flow integrity patch enabled');
})();