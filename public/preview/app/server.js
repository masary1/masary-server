// Server: optional Masary backend integration (v20+), built against API.md exactly.
// The whole integration is inert until BASE_URL is set; every entry point
// checks Server.on() first, so an empty base URL means a clean offline app.
var Server=(function(){
  var S={};
  // ==== one configurable place: point this at the deployed server and rebuild ====
  S.BASE_URL='https://masary-app-one.vercel.app';
  S.APP_VERSION='2.9.3';S.APP_VC=24;
  S.on=function(){return !!S.BASE_URL;};
  S.device=function(){return {appVersion:S.APP_VERSION,versionCode:S.APP_VC,platform:'android'};};
  S.cfgKey=function(){var c=Accounts.currentId();return 'masarif.srv.cfg.'+(c||'anon');};
  S.tokKey=function(){var c=Accounts.currentId();return 'masarif.srv.tok.'+(c||'anon');};
  // ---- transport: 8s timeout, JSON in/out, never throws ----
  // every completed request is journaled (masarif.srv.last) so settings can
  // show the real connection state instead of guessing.
  function netNote(ok,path,status){
    S._net={at:Date.now(),ok:!!ok,path:path,status:status||0};
    try{localStorage.setItem('masarif.srv.last',JSON.stringify(S._net));}catch(e){}
  }
  S.lastNet=function(){
    if(S._net)return S._net;
    try{return JSON.parse(localStorage.getItem('masarif.srv.last'))||null;}catch(e){return null;}
  };
  S.req=function(method,path,body,token){
    return new Promise(function(res){
      if(!S.on())return res({ok:false,off:true});
      var ctl=new AbortController(),done=false;
      var t=setTimeout(function(){if(!done){done=true;ctl.abort();netNote(false,path,0);res({ok:false,off:true});}},8000);
      var h={'Content-Type':'application/json'};
      if(token)h['Authorization']='Bearer '+token;
      fetch(S.BASE_URL+path,{method:method,headers:h,body:body?JSON.stringify(body):undefined,signal:ctl.signal})
        .then(function(r){return r.json().catch(function(){return null;}).then(function(j){
          if(done)return;done=true;clearTimeout(t);
          netNote(true,path,r.status);
          res({ok:r.ok,status:r.status,data:j});
        });})
        .catch(function(){if(!done){done=true;clearTimeout(t);netNote(false,path,0);res({ok:false,off:true});}});
    });
  };
  S.get=function(path,tok){return S.req('GET',path,null,tok);};
  S.post=function(path,body,tok){return S.req('POST',path,body,tok);};
  // ---- token + whole-config cache (per account) ----
  S.token=function(){try{return localStorage.getItem(S.tokKey())||'';}catch(e){return '';}};
  S.setToken=function(t){try{if(t)localStorage.setItem(S.tokKey(),t);else localStorage.removeItem(S.tokKey());}catch(e){}};
  S.cachedCfg=function(){try{return JSON.parse(localStorage.getItem(S.cfgKey()))||null;}catch(e){return null;}};
  S.setCfg=function(c){try{localStorage.setItem(S.cfgKey(),JSON.stringify(c));}catch(e){}};
  // ---- endpoints (API.md) ----
  S.register=function(o){return S.post('/api/v1/auth/register',{name:o.name,phone:o.phone||undefined,email:o.email||undefined,password:o.password,device:S.device()});};
  S.login=function(iden,pw){return S.post('/api/v1/auth/login',{identifier:iden,password:pw,device:S.device()});};
  S.fetchCfg=function(){
    var q='?versionCode='+S.APP_VC+'&versionName='+S.APP_VERSION+'&platform=android';
    return S.get('/api/v1/app/config'+q,S.token()||undefined);
  };
  S.changePw=function(cur,nw){return S.post('/api/v1/me/password',{currentPassword:cur,newPassword:nw},S.token());};
  S.deleteMe=function(pw){return S.req('DELETE','/api/v1/me',{password:pw},S.token());};
  S.errMsg=function(r,def){var m=r&&r.data&&r.data.error&&r.data.error.message;return m||def||'حدث خطأ — حاول مرة أخرى';};
  S.errCode=function(r){return (r&&r.data&&r.data.error&&r.data.error.code)||'';};
  // ---- apply a config payload (fresh or cached) ----
  S.applyCfg=function(cfg,fromCache){
    if(!cfg)return;
    if(!fromCache)S.setCfg(cfg);
    if(typeof MasaryUI!=='undefined')MasaryUI.apply(cfg.ui);
    // blocking states, in contract order: suspended, force update, maintenance
    if(cfg.suspended&&cfg.suspended.message)App.s.blocked={kind:'suspended',message:cfg.suspended.message};
    else if(cfg.update&&cfg.update.forceUpdate)App.s.blocked={kind:'update',message:cfg.update.message||'يتوفر تحديث إلزامي للتطبيق',url:cfg.update.url||''};
    else if(cfg.maintenance)App.s.blocked={kind:'maintenance',message:(cfg.maintenance.message)||S.contentOf(cfg,'maintenance_message')||'التطبيق تحت الصيانة مؤقتًا'};
    else App.s.blocked=null;
    S.syncAccount(cfg.account||null);
    S.applyTheme(cfg.theme||null);
    if(cfg.adminPanelUrl)S._adminUrl=cfg.adminPanelUrl;
    // notices: show the first unread one (seen-once is kept per local account)
    if(!App.s.blocked)setTimeout(function(){Views.maybeNotice();},700);
  };
  S.adminUrl=function(){
    if(S._adminUrl)return S._adminUrl;
    var c=S.cachedCfg();return (c&&c.adminPanelUrl)||'';
  };
  // ---- mapping layer (shapes confirmed by the server side) ----
  // mirror the server account into the local registry (server is the truth when configured)
  S.syncAccount=function(acc){
    if(!acc)return;
    var c=Accounts.current();if(!c)return;
    if(acc.role&&acc.role!==c.role&&c.role!=='owner')c.role=acc.role;
    if(acc.name&&acc.name!==c.name)c.name=acc.name;
    if(acc.planId)c.plan=acc.planId;
    Accounts.save();Accounts.applySession();
  };
  S.applyTheme=function(t){
    if(!t)return;var r=document.documentElement.style;
    if(t.primary){r.setProperty('--navy',t.primary);r.setProperty('--acc',t.primary);}
    if(t.accent){r.setProperty('--g',t.accent);}
    if(t.accent2){r.setProperty('--lemon',t.accent2);}
    if(t.background){r.setProperty('--bg',t.background);}
    if(t.muted){r.setProperty('--sub',t.muted);}
  };
  // flags: all booleans, true means the feature is shown
  S.flag=function(k){var c=S.cachedCfg();if(c&&c.flags&&typeof c.flags[k]==='boolean')return c.flags[k];return true;};
  S.contentOf=function(cfg,k){var c=(cfg&&cfg.content)||(S.cachedCfg()&&S.cachedCfg().content)||{};return c[k]||'';};
  S.content=function(k){return S.contentOf(null,k);};
  S.announcement=function(){var c=S.cachedCfg();var a=c&&c.announcement;return (a&&a.text)?a:null;};
  S.updateAvailable=function(){var c=S.cachedCfg();return (c&&c.update&&!c.update.forceUpdate&&(c.update.updateAvailable||c.update.latestVersionCode>S.APP_VC))?c.update:null;};
  S.plans=function(){var c=S.cachedCfg();return (c&&c.plans)||null;};
  S.planById=function(id){var p=S.plans()||[];var r=p.filter(function(x){return x.id===id;});return r[0]||null;};
  S.planName=function(id){var p=S.planById(id);return p?(p.nameAr||p.name):null;};
  S.subscription=function(){var c=S.cachedCfg();return (c&&c.subscription)||null;};
  S.trialInfo=function(){var c=S.cachedCfg();return (c&&c.trial)||null;};
  S.account=function(){var c=S.cachedCfg();return (c&&c.account)||null;};
  S.limits=function(){
    var sub=S.subscription();
    if(sub&&sub.limits)return sub.limits;
    var acc=S.account(),p=acc&&S.planById(acc.planId);
    return (p&&p.limits)||null;
  };
  // plan-limit enforcement; a null limit means unlimited
  S.limitHit=function(kind){
    var L=S.limits();if(!L)return false;
    if(kind==='wallets'&&L.maxWallets!=null)return Store.d.wallets.filter(function(w){return !w.archived;}).length>=L.maxWallets;
    if(kind==='tx'&&L.maxTxPerMonth!=null){var m=todayStr().slice(0,7);return Store.d.txs.filter(function(t){return (t.date||'').slice(0,7)===m;}).length>=L.maxTxPerMonth;}
    return false;
  };
  S.validateCode=function(code,planId){return S.post('/api/v1/codes/validate',{code:code,planId:planId},S.token());};
  S.choosePlan=function(planId,code){var b={planId:planId};if(code)b.discountCode=code;return S.post('/api/v1/me/plan',b,S.token());};
  // ---- launch flow: cached config applies instantly (offline enforcement),
  // then a fresh fetch replaces it. A 401 means the session was revoked. ----
  S.boot=function(){
    var cached=S.cachedCfg();
    if(cached)S.applyCfg(cached,true);
    if(!S.on())return Promise.resolve(null);
    return S.fetchCfg().then(function(r){
      if(r&&r.ok&&r.data){S.applyCfg(r.data,false);return r.data;}
      if(r&&r.status===401){
        S.setToken('');
        if(Accounts.current()){
          Auth.signOut();Store.d.signedIn=false;
          setTimeout(function(){toast('انتهت الجلسة — سجّل الدخول مرة أخرى');},400);
        }
      }
      return null;
    });
  };
  // ---- shared online sign-in: mirror the server account locally so the app
  // keeps working with no connection, then cache the token per local account ----
  S.mirrorSignIn=function(iden,pw,serverData){
    var local=Accounts.byIden(iden);
    if(!local){
      Accounts.create({email:iden.indexOf('@')>-1?iden:'',phone:iden.indexOf('@')>-1?'':normPhone(iden),pw:pw});
      local=Accounts.byIden(iden);
    }
    var e=Auth.signIn(iden,pw);
    if(e&&local){Accounts.resetPw(local.id,pw);e=Auth.signIn(iden,pw);}  // server confirmed the new password
    if(e)return e;
    Server.setToken(serverData.token);
    return null;
  };
  return S;
})();
