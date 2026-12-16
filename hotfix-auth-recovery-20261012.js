/* SkillHub auth recovery — 2026-10-12
   Repairs stale browser auth sessions before an explicit PIN login.
   This is intentionally login-only: registration/first entry keeps the base flow.
*/
(function(){
  'use strict';
  if(window.__shAuthRecovery20261012)return;
  window.__shAuthRecovery20261012=true;

  const base=window.submitAuth;
  if(typeof base!=='function')return;

  function el(id){return document.getElementById(id)}
  function msgText(e){return String(e?.message||e||'')}
  function stale(e){return /refresh[_ ]?token|invalid refresh|refresh token not found/i.test(msgText(e))}
  function transient(e){return /load failed|failed to fetch|network|fetch|timeout|connection/i.test(msgText(e))}

  function clearProjectAuthStorage(){
    try{
      const c=typeof currentConfig==='function'?currentConfig():null;
      const ref=String(c?.url||'').match(/https:\/\/([^.]+)\.supabase\.co/i)?.[1]||'';
      for(let i=localStorage.length-1;i>=0;i--){
        const k=localStorage.key(i)||'';
        if(k.startsWith('sb-')&&k.endsWith('-auth-token')&&(!ref||k.includes(ref)))localStorage.removeItem(k);
      }
    }catch(_){ }
  }

  function freshClient(){
    try{
      clearProjectAuthStorage();
      const c=typeof currentConfig==='function'?currentConfig():null;
      if(c?.url&&c?.key&&window.supabase?.createClient){
        S.sb=window.supabase.createClient(c.url,c.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
      }
    }catch(e){console.warn('SkillHub auth recovery: fresh client skipped',e)}
  }

  function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
  async function finishLogin(userHint,tokenHint){
    // A successful sign-in must not be discarded just because the first
    // profile fetch encountered a transient network/cold-start error.
    let err;
    for(let i=0;i<3;i++){
      try{return await afterAuth(userHint,tokenHint)}
      catch(e){
        err=e;
        if(!transient(e)||i===2)break;
        await wait(i===0?800:1800);
      }
    }
    throw err;
  }

  window.submitAuth=async function(){
    if(typeof S==='undefined'||S?.authMode!=='login')return base.apply(this,arguments);

    const login=typeof normalizeLogin==='function'?normalizeLogin(el('loginInput')?.value):String(el('loginInput')?.value||'').trim().toLowerCase();
    const pin=String(el('pinInput')?.value||'');
    const errBox=el('loginError'),btn=el('authBtn');
    if(errBox)errBox.textContent='';
    if(!login||pin.length<6){
      if(errBox)errBox.textContent='Введите логин и PIN минимум из 6 символов.';
      return;
    }
    const oldText=btn?.textContent||'Войти';
    if(btn){btn.disabled=true;btn.textContent='Проверяем соединение…'}

    try{
      // Do not wipe a valid locally persisted session on EVERY sign-in attempt.
      if(!S.sb&&typeof initClient==='function'&&!initClient())throw new Error('Не удалось инициализировать подключение');
      const email=typeof emailFor==='function'?emailFor(login):login;
      let signed=null;
      for(let attempt=0;attempt<3;attempt++){
        let r;
        try{r=await S.sb.auth.signInWithPassword({email,password:pin})}
        catch(e){
          if(!transient(e)||attempt===2)throw e;
          await wait(attempt===0?700:1600);continue;
        }
        if(r?.error){
          if(stale(r.error)&&attempt===0){freshClient();await wait(250);continue}
          if(transient(r.error)&&attempt<2){await wait(attempt===0?700:1600);continue}
          throw r.error;
        }
        signed=r.data||null;
        break;
      }
      if(!signed?.session&&!signed?.user)throw new Error('Не удалось получить подтверждение входа');
      if(btn)btn.textContent='Загружаем профиль…';
      await finishLogin(signed?.user||signed?.session?.user||null,signed?.session?.access_token||null);
    }catch(e){
      let m=msgText(e);
      const low=m.toLowerCase();
      if(low.includes('invalid login')||low.includes('invalid credentials'))m='Неверный логин или PIN.';
      else if(stale(e))m='Старая сессия истекла. Нажмите «Войти» повторно.';
      else if(transient(e))m='Нет связи с сервером SkillHub. Проверьте соединение, отключите VPN при необходимости и нажмите «Войти» ещё раз. PIN менять не нужно.';
      if(errBox)errBox.textContent=m||'Не удалось выполнить вход.';
      console.warn('SkillHub: login attempt failed',e);
    }finally{
      if(btn&&!(el('loginView')?.classList.contains('hidden'))){
        btn.disabled=false;
        btn.textContent=oldText;
      }
    }
  };

  console.info('SkillHub: browser auth recovery enabled');
})();
