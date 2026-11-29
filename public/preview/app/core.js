// Core: storage, money math, local auth (salted iterated SHA-256), backup. No network.
function sha256(str){
  function r(n,x){return (x>>>n)|(x<<(32-n));}
  var K=[],H=[1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225],p=2,c=0;
  function frac(x){return (x-Math.floor(x))*4294967296|0;}
  while(c<64){var ok=true;for(var i=2;i*i<=p;i++)if(p%i===0){ok=false;break;}
    if(ok){K[c++]=frac(Math.pow(p,1/3));}p++;}
  var b=unescape(encodeURIComponent(str)),l=b.length,w=[];
  for(var i=0;i<l;i++)w[i>>2]|=b.charCodeAt(i)<<(24-(i%4)*8);
  w[l>>2]|=0x80<<(24-(l%4)*8);w[(((l+8)>>6)+1)*16-1]=l*8;
  for(var j=0;j<w.length;j+=16){
    var a=H.slice(),t=[];
    for(var i=0;i<64;i++){
      if(i<16)t[i]=w[j+i]|0;
      else{var s0=r(7,t[i-15])^r(18,t[i-15])^(t[i-15]>>>3),s1=r(17,t[i-2])^r(19,t[i-2])^(t[i-2]>>>10);
        t[i]=(t[i-16]+s0+t[i-7]+s1)|0;}
      var S1=r(6,a[4])^r(11,a[4])^r(25,a[4]),ch=(a[4]&a[5])^(~a[4]&a[6]),
          t1=(a[7]+S1+ch+K[i]+t[i])|0,S0=r(2,a[0])^r(13,a[0])^r(22,a[0]),
          mj=(a[0]&a[1])^(a[0]&a[2])^(a[1]&a[2]),t2=(S0+mj)|0;
      a=[(t1+t2)|0,a[0],a[1],a[2],(a[3]+t1)|0,a[4],a[5],a[6]];
    }
    for(var i=0;i<8;i++)H[i]=(H[i]+a[i])|0;
  }
  return H.map(function(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}).join('');
}
function hashPw(pw,salt){var h=pw+':'+salt;for(var i=0;i<3000;i++)h=sha256(h+salt);return h;}
function newSalt(){var a='';for(var i=0;i<16;i++)a+=Math.floor(Math.random()*256).toString(16);return a+Date.now().toString(16);}

var Store={
  d:null,
  // per-account storage keys: guest sandbox, signed-in account blob, or a throwaway while signed out
  key:function(){
    try{if(localStorage.getItem('masarif.guest'))return 'masarif.g1';}catch(e){}
    var c=(typeof Accounts!=='undefined'&&Accounts.d)?Accounts.currentId():null;
    return c?('masarif.data.'+c):'masarif.v1.tmp';
  },
  load:function(){
    var k=this.key(),ghost=(k==='masarif.v1.tmp');
    try{this.d=JSON.parse(localStorage.getItem(k));}catch(e){this.d=null;}
    if(!this.d){this.d=this.fresh();if(!ghost)this.save();return this.d;}
    var d=this.d;
    // migrate data written by older versions
    if(!d.wallets)d.wallets=[];
    if(!d.txs)d.txs=[];
    if(!d.people)d.people=[];
    if(!d.debts)d.debts=[];
    if(!d.trash)d.trash=[];
    if(!d.categories)d.categories=JSON.parse(JSON.stringify(SEED.categories));
    if(!d.settings)d.settings={};
    var sd=this.fresh().settings;for(var k in sd)if(typeof d.settings[k]==='undefined')d.settings[k]=sd[k];
    d.wallets.forEach(function(w){if(typeof w.baseInc==='undefined')w.baseInc=0;if(typeof w.baseExp==='undefined')w.baseExp=0;});
    return d;
  },
  fresh:function(){
    // every account starts empty: wallets and transactions are the owner's own,
    // never seeded from the reference demo data (categories stay: they are generic)
    return {v:1,wallets:[],txs:[],people:[],debts:[],categories:JSON.parse(JSON.stringify(SEED.categories)),trash:[],
      settings:{lang:'ar',currency:'ج.م',dark:false,lock:false,bio:false,bgLock:false,notif:true,defaultWallet:'',lastReview:null},
      auth:null,signedIn:false};
  },
  save:function(){try{localStorage.setItem(this.KEY,JSON.stringify(this.d));}catch(e){}this.rolling();},
  runRecurring:function(){
    var d=this.d,now=todayStr(),added=0,self=this;
    d.txs.filter(function(t){return t.recur&&t.type!=='transfer';}).forEach(function(t){
      var last=t.date;d.txs.forEach(function(x){if(x.recurOf===t.id&&x.date>last)last=x.date;});
      var due=nextMonth(last),guard=0;
      while(due<=now&&guard++<24){var c=JSON.parse(JSON.stringify(t));c.id=uid();c.recur=false;c.recurOf=t.id;c.auto=true;c.date=due;d.txs.push(c);added++;due=nextMonth(due);}
    });
    if(added)this.save();
    return added;
  },
  pdfLines:function(title,rows){
    var L=[{t:title,c:'h'}];rows.forEach(function(r){L.push(r);});
    if(window.Android&&Android.savePdf)return Android.savePdf('masary-'+todayStr()+'.pdf',JSON.stringify(L));
    return 'PDF متاح داخل التطبيق على الهاتف';
  },
  rolling:function(){
    // local rolling backup: keep last 3 snapshots, written at most once per minute
    var now=Date.now();if(this._lb&&now-this._lb<60000)return;this._lb=now;
    try{var arr=JSON.parse(localStorage.getItem(Store.KEY+'.rb')||'[]');
      arr.unshift({t:now,d:JSON.stringify({wallets:this.d.wallets,txs:this.d.txs,categories:this.d.categories,trash:this.d.trash,settings:this.d.settings})});
      localStorage.setItem(Store.KEY+'.rb',JSON.stringify(arr.slice(0,3)));}catch(e){}
  },
  wallet:function(id){return this.d.wallets.filter(function(w){return w.id===id;})[0];},
  cat:function(id){return this.d.categories.filter(function(c){return c.id===id;})[0];},
  // totals shown on a wallet: seeded base + effects of its live transactions
  totals:function(w,from,to){
    var inc=from?0:w.baseInc,exp=from?0:w.baseExp;
    this.d.txs.forEach(function(t){
      if(t.walletId!==w.id||t.type==='transfer')return;
      if(from&&(t.date<from||t.date>to))return;
      if(t.type==='income'||t.type==='deposit'||(t.type==='adjust'&&t.amount>0))inc+=Math.abs(t.amount);
      else exp+=Math.abs(t.amount);
    });
    return {inc:inc,exp:exp};
  },
  delta:function(t){
    if(t.type==='transfer')return t.dir==='in'?t.amount:-t.amount;
    if(t.type==='income'||t.type==='deposit')return t.amount;
    if(t.type==='adjust')return t.amount;
    return -t.amount;
  },
  balance:function(w){
    var b=w.opening+w.baseInc-w.baseExp,self=this;
    this.d.txs.forEach(function(t){if(t.walletId===w.id)b+=self.delta(t);});
    return Math.round(b*100)/100;
  }
};

Object.defineProperty(Store,'KEY',{get:function(){return this.key();}});

function fmt(n){
  var neg=n<0,s=Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  return s;
}
function money(n,sign){
  var c=Store.d.settings.currency;
  if(sign==='+')return '+'+fmt(Math.abs(n))+' '+c;
  if(sign==='-')return '\u2013'+fmt(Math.abs(n))+' '+c;
  return (n<0?'\u2013':'')+fmt(n)+' '+c;
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function todayStr(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function nowTime(){var d=new Date();return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
function time12(t){var p=t.split(':'),h=+p[0],m=p[1];var ap=h>=12?'م':'ص';h=h%12;if(h===0)h=12;return ('0'+h).slice(-2)+':'+m+' '+ap;}
function normPhone(p){p=String(p||'').replace(/[^0-9]/g,'');if(p.indexOf('20')===0&&p.length>9)p=p.slice(2);if(p[0]==='0')p=p.slice(1);return p;}
function nextMonth(d){var p=d.split('-'),y=+p[0],m=+p[1]+1;if(m>12){m=1;y++;}var day=+p[2],dim=new Date(y,m,0).getDate();if(day>dim)day=dim;return y+'-'+('0'+m).slice(-2)+'-'+('0'+day).slice(-2);}
function uid(){return 'x'+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36);}

// Auth keeps its old API but is backed by the Accounts registry (multi-account, roles).
var Auth={
  hasAccount:function(){return Accounts.all().length>0;},
  validEmail:function(e){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);},
  signUp:function(email,phone,pw,pw2){
    email=(email||'').trim().toLowerCase();phone=normPhone(phone||'');
    if(!this.validEmail(email))return 'البريد الإلكتروني غير صالح';
    if(phone&&!/^1[0-9]{9}$/.test(phone))return 'رقم الهاتف غير صحيح';
    if(!pw||pw.length<6)return 'كلمة السر يجب ألا تقل عن 6 أحرف';
    if(pw!==pw2)return 'تأكيد كلمة السر غير مطابق';
    if(Accounts.byIden(email)||(phone&&Accounts.byIden(phone)))return 'يوجد حساب بهذا المعرّف بالفعل';
    var acc=Accounts.create({email:email,phone:phone,pw:pw});
    Accounts.d.current=acc.id;Accounts.save();
    try{localStorage.setItem('masarif.lastUser',acc.id);}catch(e){}
    Store.d=Store.fresh();Store.save();
    Accounts.applySession();
    return null;
  },
  match:function(iden){
    iden=(iden||'').trim();
    return !!Accounts.byIden(iden.toLowerCase())||!!Accounts.byIden(normPhone(iden));
  },
  signIn:function(iden,pw){
    iden=(iden||'').trim();
    if(iden.indexOf('@')<0)iden=normPhone(iden);
    return Accounts.signIn(iden,pw);
  },
  check:function(pw){return Accounts.checkPw(Accounts.current(),pw);},
  changePw:function(cur,n,n2){
    if(!this.check(cur))return 'كلمة السر الحالية غير صحيحة';
    if(!n||n.length<6)return 'كلمة السر الجديدة يجب ألا تقل عن 6 أحرف';
    if(n!==n2)return 'تأكيد كلمة السر غير مطابق';
    return Accounts.resetPw(Accounts.currentId(),n);
  },
  changeEmail:function(email,pw){
    email=(email||'').trim().toLowerCase();
    if(!this.validEmail(email))return 'البريد الإلكتروني غير صالح';
    if(!this.check(pw))return 'كلمة السر غير صحيحة';
    return Accounts.update(Accounts.currentId(),{email:email});
  },
  signOut:function(){Accounts.signOut();Store.d.signedIn=false;}
};

var Backup={
  json:function(){
    var d=Store.d;
    return JSON.stringify({app:'masarif',v:1,at:new Date().toISOString(),wallets:d.wallets,txs:d.txs,people:d.people,debts:d.debts,categories:d.categories,trash:d.trash,settings:d.settings},null,1);
  },
  csv:function(){
    var rows=[['التاريخ','الوقت','المحفظة','النوع','العنوان','التصنيف','المبلغ']];
    var tn={expense:'مصروف',income:'دخل',transfer:'تحويل',deposit:'إيداع',withdraw:'سحب',adjust:'تسوية'};
    Store.d.txs.forEach(function(t){var w=Store.wallet(t.walletId),c=Store.cat(t.cat);
      rows.push([t.date,t.time,w?w.name:'',tn[t.type]||t.type,t.title||'',c?c.name:'',t.amount.toFixed(2)]);});
    return '\ufeff'+rows.map(function(r){return r.map(function(x){return '"'+String(x).replace(/"/g,'""')+'"';}).join(',');}).join('\r\n');
  },
  restore:function(text){
    var o;try{o=JSON.parse(text);}catch(e){return 'الملف غير صالح';}
    if(!o||o.app!=='masarif'||!o.wallets||!o.txs)return 'هذا ليس ملف نسخة احتياطية لمصاري';
    var keepAuth=Store.d.auth;
    Store.d.wallets=o.wallets;Store.d.txs=o.txs;Store.d.people=o.people||[];Store.d.debts=o.debts||[];Store.d.categories=o.categories||Store.d.categories;
    Store.d.trash=o.trash||[];if(o.settings){var s=o.settings;for(var k in s)if(k!=='lock'&&k!=='bio'&&k!=='bgLock')Store.d.settings[k]=s[k];}
    Store.d.auth=keepAuth;Store.save();return null;
  },
  save:function(name,text,mime){
    if(window.Android&&Android.saveFile){return Android.saveFile(name,text,mime);}
    var a=document.createElement('a');a.href='data:'+mime+';charset=utf-8,'+encodeURIComponent(text);a.download=name;document.body.appendChild(a);a.click();a.remove();return 'ok';
  }
};
