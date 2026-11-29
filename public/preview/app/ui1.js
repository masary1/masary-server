// UI part 1: icons, app shell, auth, wallets grid, wallet detail, transaction list
var P={back:'M5 12h14M13 6l6 6-6 6',help:'M12 17v.01M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',
home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',wallet:'M4 7h15a1 1 0 0 1 1 1v11H5a1 1 0 0 1-1-1V7zm0 0V6a2 2 0 0 1 2-2h11M16 14h2',
plus:'M12 5v14M5 12h14',list:'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',more:'M5 12h.01M12 12h.01M19 12h.01',
search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',filter:'M3 5h18l-7 8v6l-4-2v-4z',grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
rows:'M4 5h16v6H4zM4 13h16v6H4z',edit:'M4 20h4L19 9l-4-4L4 16z',trash:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',lock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
cal:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',pie:'M12 3v9h9a9 9 0 1 1-9-9z',repeat:'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
share:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M18 8v6M15 11h6',pdf:'M6 3h9l4 4v14H6zM9 14h6M9 17h6',chart:'M6 20V10M12 20V4M18 20v-7',
arch:'M4 5h16v4H4zM5 9v10h14V9M10 13h4',info:'M12 11v5M12 8v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',chev:'M15 6l-6 6 6 6',check:'M5 12l5 5 9-10',
close:'M6 6l12 12M18 6L6 18',down:'M6 9l6 6 6-6',clock:'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
globe:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',cash:'M3 7h18v10H3zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
moon:'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',bell:'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',key:'M14 10a4 4 0 1 0-3 4l9 7v-3h-2v-2h-2l-2-2',
out:'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',finger:'M12 4a6 6 0 0 0-6 6v3M12 8a2 2 0 0 0-2 2v8M16 11v4a6 6 0 0 1-2 4M18 8a8 8 0 0 0-12-2',
refresh:'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',tools:'M14 6a4 4 0 0 0-5 5L3 17l4 4 6-6a4 4 0 0 0 5-5l-3 3-3-3z',
exp:'M12 3v12M7 10l5 5 5-5M4 20h16',imp:'M12 15V3M7 8l5-5 5 5M4 20h16',wipe:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6',eye:'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',phone:'M5 4h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 22 2 14 2 6c0-1 1-2 2-2z',mail:'M3 5h18v14H3zM3 6l9 7 9-7',
tour:'M4 4l16 8-16 8 4-8z',clip:'M20 11l-8 8a5 5 0 0 1-7-7l8-8a3 3 0 0 1 4 4l-8 8a1 1 0 0 1-2-2l7-7',swap:'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
up:'M7 17L17 7M9 7h8v8',dnr:'M17 7L7 17M7 9v8h8'};
var PL={nhome:'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/> <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',nwallet:'<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/> <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',nplus:'<path d="M5 12h14"/> <path d="M12 5v14"/>',nledger:'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/> <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/> <path d="M12 11h4"/> <path d="M12 16h4"/> <path d="M8 11h.01"/> <path d="M8 16h.01"/>',ngear:'<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/> <circle cx="12" cy="12" r="3"/>',nbell:'<path d="M10.268 21a2 2 0 0 0 3.464 0"/> <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',tchart:'<path d="M3 3v16a2 2 0 0 0 2 2h16"/> <path d="M18 17V9"/> <path d="M13 17V5"/> <path d="M8 17v-3"/>',tswap:'<path d="M8 3 4 7l4 4"/> <path d="M4 7h16"/> <path d="m16 21 4-4-4-4"/> <path d="M20 17H4"/>',tfile:'<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M10 9H8"/> <path d="M16 13H8"/> <path d="M16 17H8"/>',tpie:'<path d="M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z"/> <path d="M21.21 15.89A10 10 0 1 1 8 2.83"/>'};
PL.tup='<circle cx="12" cy="12" r="10" fill="#00C896" stroke="none"/><path d="M12 17V7M7 11l5-5 5 5" fill="none" stroke="#fff" stroke-width="2.4"/>';
PL.tdn='<circle cx="12" cy="12" r="10" fill="#F59E0B" stroke="none"/><path d="M12 7v10M7 13l5 5 5-5" fill="none" stroke="#fff" stroke-width="2.4"/>';
PL.nglobe='<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>';
var GPATHS='<path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/>';
var APPLEPATH='<path fill="#0F1E33" d="M17.05 12.54c-.03-2.89 2.36-4.27 2.47-4.34-1.35-1.97-3.44-2.24-4.18-2.27-1.78-.18-3.47 1.05-4.37 1.05-.9 0-2.28-1.02-3.75-1-1.93.03-3.71 1.12-4.7 2.85-2 3.48-.51 8.63 1.44 11.46.95 1.38 2.09 2.93 3.58 2.87 1.44-.06 1.98-.93 3.72-.93s2.23.93 3.75.9c1.55-.03 2.53-1.4 3.48-2.79 1.1-1.6 1.55-3.15 1.58-3.23-.04-.02-3.03-1.16-3.06-4.61zM14.68 4.2c.79-.96 1.32-2.29 1.18-3.62-1.14.05-2.52.76-3.34 1.72-.73.85-1.38 2.21-1.21 3.51 1.27.1 2.58-.65 3.37-1.61z"/>';
function icL(n,c){return '<svg viewBox="0 0 24 24" fill="none" stroke="'+(c||'currentColor')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+PL[n]+'</svg>';}
function ic(n,c){return '<svg viewBox="0 0 24 24" fill="none" stroke="'+(c||'currentColor')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+P[n]+'"/></svg>';}
function img(n){return 'img/'+n+'.png';}

function toast(m){var r=document.getElementById('toast-root');r.innerHTML='<div class="toast">'+esc(m)+'</div>';clearTimeout(toast._t);toast._t=setTimeout(function(){r.innerHTML='';},2200);}
function $(id){return document.getElementById(id);}

window.onerror=function(msg,src,line){
  var e=document.getElementById('errbar');if(!e){e=document.createElement('div');e.id='errbar';e.style.cssText='position:fixed;top:0;left:0;right:0;background:#C0392B;color:#fff;font-size:11px;padding:6px 10px;z-index:99;direction:rtl';document.body.appendChild(e);}
  e.textContent='خطأ: '+msg;
  return false;
};

var App={
  s:{tab:'home',stack:[],view:'grid',tabW:'active',locked:false,filter:'all',q:'',txView:'list'},
  boot:function(){
    Accounts.load();
    Accounts.purgeExpired();
    Accounts.migrateLegacy();
    Store.load();
    Accounts.applySession();
    var _added=Store.runRecurring();if(_added&&Store.d.settings.notifDue!==false)setTimeout(function(){toast('أُضيفت '+_added+' عملية متكررة مستحقة');},800);
    var d=Store.d.settings;document.body.classList.toggle('dark',!!d.dark);if(d.font==='app'){d.font='cairo';Store.save();}Views.applyFont(d.font||'device');
    // cold start: if app lock is on, require password again; otherwise the saved session stands
    if(d.lock&&Accounts.current()){Accounts.signOut();Store.d.signedIn=false;}
    document.addEventListener('visibilitychange',function(){
      if(document.hidden&&Store.d.settings.bgLock&&Accounts.current()){Accounts.signOut();Store.d.signedIn=false;}
      else if(!document.hidden)App.render();
    });
    window.onAndroidBack=function(){return App.back();};
    // cached server config applies before the first render (offline enforcement);
    // the fresh fetch re-renders when it lands
    Server.boot().then(function(){App.render();});
    this.render();
  },
  go:function(name,arg){
    // route guard: admin pages require an owner/admin session that re-entered the password
    if(/^admin/.test(name)&&!(typeof Views.adminAllowed==='function'&&Views.adminAllowed())){toast('هذه الصفحة للمالك والمدير فقط');return;}
    this.s.stack.push({name:name,arg:arg});this.render();
  },
  back:function(){if(document.getElementById('sheet-root').innerHTML){Sheets.close();return true;}
    if(this.s.stack.length){this.s.stack.pop();this.render();return true;}
    if(this.s.tab!=='home'){this.s.tab='home';this.render();return true;}return false;},
  isGuest:function(){try{return !!localStorage.getItem('masarif.guest');}catch(e){return false;}},
  exitGuest:function(){try{localStorage.removeItem('masarif.guest');}catch(e){}location.reload();},
  tab:function(t){this.s.tab=t;this.s.stack=[];this.render();},
  render:function(){
    try{this.render2();}catch(e){var a=$('app');a.innerHTML='<div style="padding:30px;text-align:center"><div style="font-size:18px;font-weight:600;color:var(--red);margin-bottom:8px">حدث خطأ</div><div style="color:var(--sub);font-size:12px;direction:ltr">'+esc(String(e&&e.message||e))+'</div><button class="btn sol" style="margin-top:16px" onclick="App.s={tab:\'home\',stack:[]};App.render()">العودة للرئيسية</button></div>';}
  },
  render2:function(){
    var a=$('app');
    if(App.s.blocked){a.innerHTML=Views.blocked();return;}
    if(!App.isGuest()){if(!Accounts.current()){a.innerHTML=Views.login();return;}}
    var top=this.s.stack[this.s.stack.length-1],h;
    if(top)h=Views[top.name](top.arg);
    else h=Views[this.s.tab]();
    a.innerHTML=h+(top&&top.name!=='walletDetail'?'':'')+Views.nav();
    var sc=a.querySelector('.screen');if(sc&&this._sc&&this._scn===(top?top.name:this.s.tab))sc.scrollTop=this._sc;
  },
  keepScroll:function(){var sc=document.querySelector('.screen');if(sc){this._sc=sc.scrollTop;this._scn=(this.s.stack.length?this.s.stack[this.s.stack.length-1].name:this.s.tab);}}
};

Views={wimg:function(w,size){
  var icn=w.icon||'👛';
  if(icn.indexOf('data:')===0)return '<img src="'+icn+'" style="width:100%;height:100%;object-fit:cover">';
  return '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:'+Math.round((size||46)*0.5)+'px;background:'+(w.color||'#0F8A5F')+'22">'+icn+'</div>';
},
  nav:function(){
    var t=App.s.tab,inDetail=App.s.stack.length&&App.s.stack[App.s.stack.length-1].name==='settings';
    function b(k,l,i,fn){return '<button class="'+((t===k&&!App.s.stack.length)?'on':'')+'" onclick="'+fn+'"><span class="ico">'+ic(i)+'</span>'+l+'</button>';}
    function bl(k,l,i,fn){return '<button class="'+((t===k&&!App.s.stack.length)?'on':'')+'" onclick="'+fn+'"><span class="ico">'+icL(i)+'</span>'+l+'</button>';}
    // feature flags from the server config can hide whole tabs (default: shown)
    var fw=Server.flag('enable_wallets'),fr=Server.flag('enable_reports');
    return '<div class="nav">'+(fw?bl('wallets','المحافظ','nwallet',"App.tab('wallets')"):'')+bl('add','أضف','nplus',"Sheets.addTx()")+
      bl('home','الرئيسية','nhome',"App.tab('home')")+(fr?bl('reports','الالتزامات','nledger',"App.tab('reports')"):'')+bl('settings','الإعدادات','ngear',"App.tab('settings')")+'</div>';
  },
  au:function(){var a=App.s.auth;if(!a)a=App.s.auth={stage:'welcome',method:'email',iden:''};return a;},
  login:function(){var a=this.au();return a.stage==='welcome'?this.authWelcome():(a.stage==='entry'?this.authEntry():(a.stage==='back'?this.authBack():this.authSignup()));},
  authFrame:function(inner,opts){
    opts=opts||{};
    var sky='<svg class="skyline" viewBox="0 0 400 90" preserveAspectRatio="xMidYMax meet"><path fill="#C9DEEE" d="M0 90 V70 H14 V55 H22 V70 H34 V40 H40 L43 28 L46 40 H52 V70 H66 V58 H80 V70 H92 V50 H98 V34 H100 V22 H102 V34 H104 V50 H110 V70 H126 V60 H140 V70 H152 V45 H158 V70 H172 V55 H186 V70 H200 V60 H212 V38 H216 V26 H218 V14 H220 V26 H222 V38 H228 V60 H240 V70 H254 V52 H266 V70 H280 V58 H292 V70 H306 V48 H314 V70 H328 V62 H342 V70 H356 V55 H368 V70 H382 V60 H400 V90 Z"/><path d="M60 30 q5 -5 10 0 q5 -5 10 0" stroke="#8FB3CF" stroke-width="2.4" fill="none" stroke-linecap="round" transform="translate(30,4)"/><path d="M60 30 q5 -5 10 0 q5 -5 10 0" stroke="#8FB3CF" stroke-width="2.4" fill="none" stroke-linecap="round" transform="translate(268,16) scale(.8)"/></svg>';
    var logo=opts.logo?'<img class="llogo sm" src="'+img('login_logo')+'">':'';
    return '<div class="authv3">'+sky+'<button class="langpill" onclick="Views.langSheet()">'+icL('nglobe')+' العربية '+ic('down').replace('<svg','<svg style="width:13px"')+'</button>'+logo+inner+'</div>';
  },
  authWelcome:function(){
    var wsub=Server.content('welcome_subtitle')||'إدارة مالية أذكى .. لحياة أفضل',wtitle=Server.content('welcome_title');
    var h='<div class="lhero"><img class="llogo" src="'+img('login_logo')+'"><div class="ltag">'+(wtitle?'<b style="display:block;font-size:16px;margin-bottom:2px">'+esc(wtitle)+'</b>':'')+esc(wsub)+'</div><img class="lwallet" src="'+img('login_wallet')+'"></div>'
      +'<div class="lform"><button class="lbtn" onclick="Views.toEntry()">تسجيل الدخول <span class="larw">'+ic('back')+'</span></button>'
      +(Server.flag('allow_registration')?'<button class="lbtn2" onclick="Views.toSignup()">إنشاء حساب جديد</button>':'')
      +'<div class="ordiv"><span></span>أو<span></span></div>'
      +'<div class="soc2"><button onclick="toast(\'تسجيل الدخول عبر جوجل يتطلب إنترنت، غير متاح في هذه النسخة\')"><svg viewBox="0 0 24 24">'+GPATHS+'</svg></button><button onclick="toast(\'تسجيل الدخول عبر آبل يتطلب إنترنت، غير متاح في هذه النسخة\')"><svg viewBox="0 0 24 24">'+APPLEPATH+'</svg></button></div></div>'
      +'<button class="lskip" onclick="Views.guest()">تخطي وتصفح التطبيق</button>';
    return this.authFrame(h);
  },
  toEntry:function(){var a=this.au();a.stage='entry';App.render();},
  authEntry:function(){
    var h='<div class="top" style="padding:0"><button class="ib" onclick="Views.chg()">'+ic('back')+'</button><h1 style="font-size:17px">تسجيل الدخول</h1><span style="width:36px"></span></div><div class="aform">'
      +'<div class="if2"><input class="in" id="iden" dir="ltr" placeholder="البريد الإلكتروني أو رقم الهاتف"><span class="iico2">'+ic('mail')+'</span></div>'
      +'<div class="if2"><input class="in" id="pw" type="password" dir="ltr" placeholder="كلمة المرور"><span class="iico2">'+ic('lock')+'</span><span class="iico2 l" onclick="Views.eye()">'+ic('eye')+'</span></div>'
      +'<div class="err" id="aerr"></div>'
      +'<button class="abtn" onclick="Views.doEntrySignin()">تسجيل الدخول<span class="arw">'+ic('back')+'</span></button></div>'
      +'<div class="orow"><span></span>أو<span></span></div>'
      +'<div class="socrow">'
      +'<button class="socbtn" style="opacity:.5;color:#DB4437" onclick="toast(\'تسجيل الدخول عبر جوجل يتطلب إنترنت، غير متاح في هذه النسخة\')">G</button>'
      +'<button class="socbtn" style="opacity:.5;color:#0F1E33" onclick="toast(\'تسجيل الدخول عبر آبل يتطلب إنترنت، غير متاح في هذه النسخة\')">A</button>'
      +'<button class="socbtn" style="opacity:.5;color:#1877F2" onclick="toast(\'تسجيل الدخول عبر فيسبوك يتطلب إنترنت، غير متاح في هذه النسخة\')">f</button></div>'
      +'<div class="anew">ليس لديك حساب؟ <b style="cursor:pointer" onclick="Views.toSignup()">إنشاء حساب جديد</b></div>'
      +'<div class="alinks"><button onclick="Views.guest()">دخول وضيف</button><button onclick="Views.bioIn()">'+ic('finger')+' الدخول بالبصمة</button><button onclick="Views.share()">مشاركة التطبيق</button></div>';
    return this.authFrame(h,{logo:true});
  },
  toSignup:function(){if(!Server.flag('allow_registration')){toast('التسجيل مغلق حاليًا');return;}var a=this.au();a.stage='signup';App.render();},
  doEntrySignin:function(){
    var a=this.au(),v=($('iden').value||'').trim(),pw=$('pw').value,err=$('aerr');
    if(!v){err.textContent='أدخل البريد الإلكتروني أو رقم الهاتف';return;}
    if(v.indexOf('@')>-1){if(!Auth.validEmail(v)){err.textContent='البريد الإلكتروني غير صالح';return;}v=v.toLowerCase();}
    else{var p=normPhone(v);if(!/^1[0-9]{9}$/.test(p)){err.textContent='رقم الهاتف غير صحيح';return;}v=p;}
    a.iden=v;
    if(!Server.on()&&!Auth.hasAccount()){a.stage='signup';App.render();toast('أنشئ حسابك أولًا');return;}
    if(!Server.on()&&!Auth.match(v)){err.textContent='لا يوجد حساب بهذا المعرّف على هذا الجهاز';return;}
    if(Server.on()){err.textContent='جارٍ تسجيل الدخول...';Views.serverSignIn(v,pw,err);return;}
    var e=Auth.signIn(v,pw);
    if(e){err.textContent=e;return;}
    App.s.auth=null;App.render();
    if(window._delCancelled){window._delCancelled=false;toast('تم إلغاء طلب حذف الحساب');}
  },
  segM:function(m){var i=$('iden');var a=this.au();if(i)a.iden=i.value;a.method=m;App.render();var n=$('iden');if(n){n.focus();}},
  goNext:function(){
    var a=this.au(),v=($('iden').value||'').trim(),err=$('aerr');
    if(a.method==='phone'){var p=normPhone(v);if(!/^1[0-9]{9}$/.test(p)){err.textContent='رقم الهاتف غير صحيح';return;}v=p;}
    else if(!Auth.validEmail(v)){err.textContent='البريد الإلكتروني غير صالح';return;}
    a.iden=v;
    if(!Auth.hasAccount()){a.stage='signup';}
    else if(Auth.match(v)){a.stage='back';}
    else{err.textContent='لا يوجد حساب بهذا المعرّف على هذا الجهاز';return;}
    App.render();
  },
  authBack:function(){
    var a=this.au();
    var card='<div class="card acard"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1" dir="ltr">'+esc(a.iden)+'</b><button class="link" style="margin:0;padding:4px" onclick="Views.chg()">تغيير</button></div></div>'+
      '<div class="card acard"><div class="seg"><button class="on">'+ic('key').replace('<svg','<svg style="width:16px"')+' كلمة السر</button></div>'+
      '<div class="ifield"><input class="in" id="pw" type="password" dir="ltr" placeholder="كلمة السر" style="padding-left:44px"><span class="iico" style="left:6px;right:auto;cursor:pointer" onclick="Views.eye()">'+ic('eye')+'</span></div><div class="err" id="aerr"></div>'+
      '<div style="text-align:left;margin:2px 0 8px"><button class="link" style="margin:0;padding:4px" onclick="Views.forgot()">نسيت كلمة المرور؟</button></div>'+
      '<button class="btn sol abig" onclick="Views.doSignin()">تسجيل الدخول</button></div>';
    return this.authFrame('<div class="top" style="padding:0"><button class="ib" onclick="Views.chg()">'+ic('back')+'</button><h1 style="font-size:17px">مرحبًا بعودتك</h1><span style="width:36px"></span></div><div style="text-align:center;color:var(--sub);font-size:12px;margin-bottom:8px">لديك حساب بالفعل - أكمل تسجيل الدخول</div>'+card);
  },
  chg:function(){this.au().stage='welcome';App.render();},
  eye:function(){var i=$('pw');i.type=i.type==='password'?'text':'password';},
  doSignin:function(){var err=$('aerr');if(Server.on()){err.textContent='جارٍ تسجيل الدخول...';Views.serverSignIn(this.au().iden,$('pw').value,err);return;}var e=Auth.signIn(this.au().iden,$('pw').value);if(e){err.textContent=e;return;}App.s.auth=null;App.render();if(window._delCancelled){window._delCancelled=false;toast('تم إلغاء طلب حذف الحساب');}},
  authSignup:function(){
    var a=this.au();
    var card='<div class="card acard"><div style="text-align:center;color:var(--sub);font-size:12px;margin-bottom:6px">حسابك محفوظ على هذا الجهاز فقط</div>'+
      (Server.on()?'<div class="fl"><label>الاسم</label><input class="in" id="nm"></div>':'')+
      '<div class="fl"><label>البريد الإلكتروني</label><input class="in" id="em" dir="ltr" type="email" value="'+(a.method==='email'?esc(a.iden):'')+'"></div>'+
      '<div class="fl"><label>رقم الهاتف (اختياري)</label><input class="in" id="ph" dir="ltr" inputmode="tel" value="'+(a.method==='phone'?esc(a.iden):'')+'"></div>'+
      '<div class="fl"><label>كلمة السر</label><input class="in" id="pw" dir="ltr" type="password"></div>'+
      '<div class="fl"><label>تأكيد كلمة السر</label><input class="in" id="pw2" dir="ltr" type="password"></div><div class="err" id="aerr"></div>'+
      '<button class="btn sol abig" onclick="Views.doSignup()">إنشاء الحساب</button></div>';
    return this.authFrame('<div class="top" style="padding:0"><button class="ib" onclick="Views.chg()">'+ic('back')+'</button><h1 style="font-size:17px">إنشاء حساب</h1><span style="width:36px"></span></div>'+card);
  },
  doSignup:function(){
    if(!Server.on()){var e=Auth.signUp($('em').value,$('ph').value,$('pw').value,$('pw2').value);if(e){$('aerr').textContent=e;return;}App.s.auth=null;App.render();return;}
    // online: server-first registration, local mirror for offline use
    var err=$('aerr'),nm=($('nm')?$('nm').value:'').trim(),email=($('em').value||'').trim().toLowerCase(),phone=normPhone($('ph').value||''),pw=$('pw').value,pw2=$('pw2').value;
    if(!nm){err.textContent='أدخل الاسم';return;}
    if(!email&&!phone){err.textContent='أدخل البريد الإلكتروني أو رقم الهاتف';return;}
    if(email&&!Auth.validEmail(email)){err.textContent='البريد الإلكتروني غير صالح';return;}
    if(phone&&!/^1[0-9]{9}$/.test(phone)){err.textContent='رقم الهاتف غير صحيح';return;}
    if(!pw||pw.length<8){err.textContent='كلمة السر يجب ألا تقل عن 8 أحرف';return;}
    if(pw!==pw2){err.textContent='تأكيد كلمة السر غير مطابق';return;}
    err.textContent='جارٍ إنشاء الحساب...';
    Server.register({name:nm,phone:phone,email:email,password:pw}).then(function(r){
      if(r.off){var e2=Auth.signUp(email,phone,pw,pw2);if(e2){err.textContent=e2;return;}App.s.auth=null;App.render();toast('أُنشئ الحساب على هذا الجهاز — سيعمل دون اتصال');return;}
      if(!r.ok){
        var code=Server.errCode(r);
        err.textContent=code==='registration_closed'?'التسجيل مغلق حاليًا':(r.status===409?'رقم الهاتف أو البريد الإلكتروني مستخدم بالفعل':(r.status===429?'محاولات كثيرة — انتظر قليلًا وحاول مرة أخرى':(r.status===503?(Server.content('maintenance_message')||'التطبيق تحت الصيانة مؤقتًا'):Server.errMsg(r))));
        return;
      }
      var iden=email||phone;
      var e3=Server.mirrorSignIn(iden,pw,r.data);
      if(e3){err.textContent=e3;return;}
      var cur=Accounts.current();if(cur&&nm){cur.name=nm;Accounts.save();}
      App.s.auth=null;App.render();
      Server.boot().then(function(){App.render();});
    });
  },
  bioIn:function(){
    if(!(window.Android&&Android.bio)){toast('القياسات الحيوية غير متاحة على هذا الجهاز');return;}
    if(Android.bioCheck){var c=Android.bioCheck();if(c===1){toast('لا يوجد مستشعر بصمة على هذا الجهاز');return;}if(c===2){toast('لم تُسجَّل أي بصمة على هذا الجهاز، فعّلها من إعدادات الهاتف');return;}}
    if(!Auth.hasAccount()){toast('أنشئ حسابًا أولًا');return;}
    window.onBio=function(ok){
      if(!ok){toast('لم يتم التحقق');return;}
      var id=Accounts.lastUser(),acc=id&&Accounts.byId(id);
      if(acc&&acc.status==='active'&&!acc.delReq){
        Accounts.d.current=id;Accounts.save();Accounts.touch(id);
        Store.load();Accounts.applySession();App.s.auth=null;App.render();
      }else toast('سجّل الدخول بكلمة السر أولًا');
    };Android.bio();
  },
  guest:function(){try{localStorage.setItem('masarif.guest','1');}catch(e){}location.reload();},
  share:function(){if(window.Android&&Android.shareText)Android.shareText('مصاري','مصاري - تطبيق تتبع المصاريف والمحافظ');else toast('المشاركة غير متاحة هنا');},


  head:function(title,opts){
    opts=opts||{};
    return '<div class="top'+(opts.center?' center':'')+'"><button class="ib" onclick="App.back()" style="order:0">'+ic('back')+'</button><h1>'+title+'</h1>'+(opts.left||'<button class="ib" style="order:3" onclick="Views.help()">'+ic('help')+'</button>')+'</div>';
  },
  wallets:function(){
    var ws=Store.d.wallets.filter(function(w){return (App.s.tabW==='active')?!w.archived:w.archived;});
    var q=App.s.q.trim();if(q)ws=ws.filter(function(w){return w.name.indexOf(q)>-1;});
    var act=Store.d.wallets.filter(function(w){return !w.archived;}).length,arc=Store.d.wallets.length-act;
    var h='<div class="top"><button class="ib" style="order:0" onclick="App.tab(\'home\')">'+ic('back')+'</button><h1>محافظي</h1><button class="ib" style="order:1;color:var(--g)">'+ic('pie')+'</button><span class="pill" style="order:2">0 '+ic('share').replace('<svg','<svg style="width:18px;height:18px"')+'</span><button class="ib" style="order:3" onclick="Views.help()">'+ic('help')+'</button></div>';
    h+='<div class="tabs"><button class="tab '+(App.s.tabW==='active'?'on':'')+'" onclick="App.s.tabW=\'active\';App.render()">النشطة ('+act+')</button><button class="tab '+(App.s.tabW==='arch'?'on':'')+'" onclick="App.s.tabW=\'arch\';App.render()">المؤرشفة ('+arc+')</button></div>';
    h+='<div class="toolbar"><button class="ib" onclick="App.s.view=\'grid\';App.render()" style="'+(App.s.view==='grid'?'color:var(--g)':'')+'">'+ic('grid')+'</button><button class="ib" onclick="App.s.view=\'list\';App.render()" style="'+(App.s.view==='list'?'color:var(--g)':'')+'">'+ic('rows')+'</button><button class="ib" onclick="Sheets.search()">'+ic('search')+'</button><span class="sp">عدد العناصر: '+ws.length+'</span></div>';
    h+='<div class="screen" style="padding-top:0"><div class="grid" style="'+(App.s.view==='list'?'grid-template-columns:1fr':'')+'">';
    ws.forEach(function(w){var t=Store.totals(w);
      var tint=(w.color||'#0F8A5F');h+='<div class="wc" style="background:'+tint+'0F;border-color:'+tint+'33" onclick="App.go(\'walletDetail\',\''+w.id+'\')"><div class="hd"><div class="wcic">'+Views.wimg(w)+'</div><div class="nm">'+esc(w.name)+(w.isDefault?' ★':'')+'</div></div><div class="lb">الرصيد</div><div class="bl">'+fmt(Store.balance(w))+' '+Store.d.settings.currency+'</div><div class="ft"><span class="up">↑ '+fmt(t.inc)+'</span><span class="dn">↓ '+fmt(t.exp)+'</span></div></div>';});
    return h+'</div></div><button class="fab" onclick="Sheets.walletForm()">'+ic('plus')+'أضف</button>';
  },
  walletDetail:function(id){
    var w=Store.wallet(id);if(!w){App.s.stack.pop();return Views.wallets();}
    var t=Store.totals(w),bal=Store.balance(w),acc=w.color;
    var txs=Store.d.txs.filter(function(x){return x.walletId===id;});
    var f=App.s.filter;if(f!=='all')txs=txs.filter(function(x){return x.type===f;});
    var q=App.s.q.trim();if(q)txs=txs.filter(function(x){return (x.title||'').indexOf(q)>-1||(x.tags||[]).join(' ').indexOf(q)>-1;});
    txs.sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);});
    var fl={all:'الكل',income:'دخل',expense:'مصروف',transfer:'تحويل'}[f];
    var h='<div class="top"><button class="ib" style="order:0" onclick="App.back()">'+ic('back')+'</button><span class="pill" style="order:1;max-width:170px;overflow:hidden">'+ic('cal')+'<span>جميع الأوقات</span></span><button class="ib" style="order:2" onclick="Views.quickLock()">'+ic('lock')+'</button><button class="ib" style="order:3" onclick="Views.help()">'+ic('help')+'</button></div>';
    h+='<div class="screen" style="--acc:'+acc+';--accbg:'+acc+'22"><div class="wd"><div class="row"><div class="ci" style="border-color:'+acc+'">'+Views.wimg(w,56)+'</div><div style="flex:1"><div style="font-size:22px;font-weight:600">'+esc(w.name)+'</div><div style="color:var(--sub);font-size:13px">'+esc(w.desc||(w.name+' · '+(w.currency||'ج.م')))+'</div></div></div>';
    h+='<div style="display:flex;gap:8px;margin-top:10px;align-items:center">'+(w.isDefault?'<span class="pill" style="font-size:12px">افتراضية</span>':'')+'<span style="flex:1"></span><button class="ib" style="border:1px solid var(--line);border-radius:12px;background:var(--card)" onclick="Sheets.walletForm(\''+id+'\')">'+ic('edit')+'</button><button class="ib" style="border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--red)" onclick="Views.delWallet(\''+id+'\')">'+ic('trash')+'</button></div>';
    h+='<div style="text-align:center;color:'+acc+';font-weight:600;margin-top:6px">الرصيد '+ic('info').replace('<svg','<svg style="width:16px;height:16px;vertical-align:middle"')+'</div><div class="big">'+(w.currency||Store.d.settings.currency)+' '+fmt(bal)+'</div>';
    h+='<div class="per"><div class="t">جميع الأوقات</div><div>↙ دخل الفترة<b class="grn">+'+fmt(t.inc)+' ج.م</b></div><div>↗ مصروفات الفترة<b class="red">\u2013'+fmt(t.exp)+' ج.م</b></div></div>';
    h+='<div style="display:flex;gap:10px;margin-top:12px"><button class="btn sol" onclick="Sheets.catSummary(\''+id+'\')">'+ic('pie')+'ملخص التصنيفات</button><button class="btn" onclick="toast(\'العمليات المتكررة تُنشأ من شاشة إضافة عملية\')">'+ic('repeat')+'العمليات المتكررة</button></div>';
    h+='<div class="tiles"><div onclick="Views.shareWallet(\''+id+'\')"><span style="color:#2E6EB5">'+ic('share').replace('<svg','<svg class="tile-i"')+'</span>مشاركة</div><div onclick="Views.exportWallet(\''+id+'\')"><span style="color:#C0392B">'+ic('pdf').replace('<svg','<svg class="tile-i"')+'</span>تصدير PDF</div><div onclick="Sheets.monthly(\''+id+'\')"><span style="color:#2E6EB5">'+ic('chart').replace('<svg','<svg class="tile-i"')+'</span>تقارير الشهور</div><div onclick="Views.archive(\''+id+'\')"><span style="color:#666">'+ic('arch').replace('<svg','<svg class="tile-i"')+'</span>'+(w.archived?'إلغاء الأرشفة':'أرشفة')+'</div></div></div>';
    h+='<div class="card" style="margin:12px"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1"><div style="font-weight:600">كل العمليات</div><div style="font-size:12px;color:var(--sub)">عدد العناصر: '+txs.length+'</div></div></div>';
    h+='<div class="toolbar" style="margin:10px 0 0"><button class="chip" style="padding:6px 12px" onclick="Sheets.filter()">'+ic('down').replace('<svg','<svg style="width:16px"')+fl+' '+ic('filter').replace('<svg','<svg style="width:16px"')+'</button><button class="ib" style="'+(App.s.txView==='grid'?'color:var(--g)':'')+'" onclick="App.s.txView=\'grid\';App.render()">'+ic('grid')+'</button><button class="ib" style="'+(App.s.txView==='list'?'color:var(--g)':'')+'" onclick="App.s.txView=\'list\';App.render()">'+ic('rows')+'</button><button class="ib" onclick="Sheets.search()">'+ic('search')+'</button></div>';
    h+=Views.txList(txs,w)+'</div></div><button class="fab" onclick="Sheets.addTx(null,\''+id+'\')">'+ic('plus')+'أضف</button>';
    return h;
  },
  txList:function(txs,w){
    if(!txs.length)return '<div class="empty">لا توجد عمليات</div>';
    var h='',last='';
    txs.forEach(function(t){
      if(t.date!==last){last=t.date;var tot=0;txs.forEach(function(x){if(x.date===t.date&&x.type!=='transfer')tot+=Store.delta(x);});
        h+='<div style="display:flex;justify-content:space-between;color:var(--sub);font-size:12px;padding:10px 2px 0"><span>'+t.date+'</span><span>إجمالي اليوم: '+(tot<0?'\u2013':'')+fmt(Math.abs(tot))+' ج.م</span></div>';}
      h+=Views.txRow(t);});
    return h;
  },
  txRow:function(t){
    var c=Store.cat(t.cat),neg=Store.delta(t)<0,tag={expense:['e','مصروف'],income:['i','دخل'],transfer:['t','تحويل'],deposit:['i','إيداع'],withdraw:['e','سحب'],adjust:['t','تسوية']}[t.type]||['t',t.type];
    var tile='<div style="width:46px;height:46px;border-radius:13px;background:'+(c?c.color:'#999')+'22;display:flex;align-items:center;justify-content:center;font-size:23px;flex:none">'+(t.type==='transfer'?'🔁':(c?c.emoji:'📦'))+'</div>';
    var w=Store.wallet(t.walletId);
    return '<div class="tx">'+tile+'<div class="m"><span class="tag '+tag[0]+'">'+tag[1]+'</span>'+(c&&t.type!=='transfer'?' <span class="tag t">'+esc(c.name)+'</span>':'')+(t.auto?' <span class="tag t">🔁 متكررة</span>':'')+'<div class="tt">'+esc(t.title||(c?c.name:''))+'</div><div class="dt">'+t.date+' '+time12(t.time)+(w?' · '+esc(w.name):'')+'</div>'+((t.tags||[]).length?'<div class="dt">#'+t.tags.map(esc).join(' #')+(t.attach?' 📎':'')+'</div>':'')+'</div><div class="am '+(t.type==='transfer'?'':(neg?'red':'grn'))+'">'+(neg?'\u2013':(t.type==='transfer'?'':'+'))+fmt(t.amount)+' ج.م</div><button class="dots" onclick="Sheets.txMenu(\''+t.id+'\')">···</button></div>';
  },
  quickLock:function(){Views.toggle('lock');toast(Store.d.settings.lock?'تفعّل رمز القفل':'أُلغي رمز القفل');},
  help:function(){Sheets.sheet('مساعدة','<div style="line-height:1.8;color:var(--sub)">مصاري يعمل بدون إنترنت بالكامل: كل بياناتك محفوظة على هذا الجهاز فقط.<br>• المحافظ: أرصدة وعمليات كل محفظة.<br>• أضف: تسجيل مصروف أو دخل أو تحويل.<br>• الالتزامات: ديون العملاء والموردين.<br>• المزيد: الإعدادات والنسخ الاحتياطي وسلة المهملات.</div>');},
  shareWallet:function(id){var w=Store.wallet(id),t=Store.totals(w),l=['كشف محفظة: '+w.name,'الرصيد: '+fmt(Store.balance(w))+' ج.م','دخل: '+fmt(t.inc)+' ج.م - مصروفات: '+fmt(t.exp)+' ج.م','---'];
    Store.d.txs.filter(function(x){return x.walletId===id;}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);}).forEach(function(x){l.push(x.date+' '+(x.title||'')+': '+fmt(x.amount)+' ج.م');});
    Views.shareText('كشف محفظة '+w.name,l.join('\n'));},
  delWallet:function(id){Sheets.confirm('حذف المحفظة؟','سيتم نقل المحفظة وعملياتها إلى سلة المهملات ويمكنك استرجاعها.','حذف',function(){
    var w=Store.wallet(id),txs=Store.d.txs.filter(function(x){return x.walletId===id;});
    Store.d.trash.push({id:uid(),kind:'wallet',at:Date.now(),wallet:w,txs:txs});
    Store.d.wallets=Store.d.wallets.filter(function(x){return x.id!==id;});Store.d.txs=Store.d.txs.filter(function(x){return x.walletId!==id;});
    Store.save();App.s.stack=[];App.render();toast('نُقلت إلى سلة المهملات');},true);},
  archive:function(id){var w=Store.wallet(id);w.archived=!w.archived;Store.save();App.s.stack=[];App.render();toast(w.archived?'تمت الأرشفة':'أُلغيت الأرشفة');},
  exportWallet:function(id){
    var w=Store.wallet(id),t=Store.totals(w);
    var rows=[{t:'الرصيد: '+fmt(Store.balance(w))+' ج.م   دخل: '+fmt(t.inc)+'   مصروفات: '+fmt(t.exp),c:'g'}];
    Store.d.txs.filter(function(x){return x.walletId===id;}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);}).forEach(function(x){
      rows.push({t:x.date+' '+time12(x.time)+'  '+(x.title||'')+': '+(Store.delta(x)<0?'–':'+')+fmt(x.amount)+' ج.م',c:Store.delta(x)<0?'r':'g'});});
    var r=Store.pdfLines('كشف محفظة: '+w.name,rows);
    toast(r==='ok'?'حُفظ ملف PDF في مجلد التنزيلات':r);
  }
};
