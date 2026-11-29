// Accounts: device-local multi-account registry (roles, status, plans, broadcast).
// One data layer over localStorage: the UI never touches account keys directly,
// so a server backend can replace this module later without touching the views.
var Accounts=(function(){
  var KEY='masarif.accounts',LAST='masarif.lastUser';
  var A={d:null};
  A.load=function(){
    try{A.d=JSON.parse(localStorage.getItem(KEY));}catch(e){A.d=null;}
    if(!A.d||!A.d.list){A.d={v:1,list:[],plans:[{id:'free',name:'المجانية',price:0}],broadcast:null,current:null};}
    if(!A.d.plans||!A.d.plans.length)A.d.plans=[{id:'free',name:'المجانية',price:0}];
    if(typeof A.d.broadcast==='undefined')A.d.broadcast=null;
    A.save();
    return A.d;
  };
  A.save=function(){try{localStorage.setItem(KEY,JSON.stringify(A.d));}catch(e){}};
  A.all=function(){return A.d.list;};
  A.byId=function(id){var r=A.d.list.filter(function(a){return a.id===id;});return r[0]||null;};
  A.byIden=function(v){
    v=(v||'').trim().toLowerCase();if(!v)return null;
    var r=A.d.list.filter(function(a){return a.email===v||(a.phone&&a.phone===v);});
    return r[0]||null;
  };
  A.current=function(){return A.d.current?A.byId(A.d.current):null;};
  A.currentId=function(){return A.d.current;};
  A.canAdmin=function(){var c=A.current();return !!(c&&(c.role==='owner'||c.role==='admin'));};
  A.isOwner=function(){var c=A.current();return !!(c&&c.role==='owner');};
  A.dataKey=function(id){return 'masarif.data.'+id;};
  A.roleName=function(r){return r==='owner'?'المالك':(r==='admin'?'مدير':'مستخدم');};
  // role defaults: explicit role wins; the first account ever created becomes the owner
  A.create=function(o){
    o=o||{};
    var acc={id:uid(),name:(o.name||'').trim(),email:(o.email||'').trim().toLowerCase(),phone:o.phone||'',
      role:o.role||(A.d.list.length?'user':'owner'),status:'active',plan:o.plan||'free',
      salt:newSalt(),hash:'',createdAt:Date.now(),lastActiveAt:Date.now()};
    acc.hash=hashPw(o.pw||'',acc.salt);
    A.d.list.push(acc);A.save();return acc;
  };
  A.update=function(id,patch){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    if(patch.name!==undefined)a.name=(patch.name||'').trim();
    if(patch.email){var em=(patch.email||'').trim().toLowerCase();
      var du=A.d.list.filter(function(x){return x.id!==id&&x.email===em;})[0];
      if(du)return 'هذا البريد مستخدم في حساب آخر';
      a.email=em;}
    if(patch.phone!==undefined){var ph=patch.phone||'';
      if(ph){var dp=A.d.list.filter(function(x){return x.id!==id&&x.phone===ph;})[0];
        if(dp)return 'رقم الهاتف مستخدم في حساب آخر';}
      a.phone=ph;}
    A.save();
    if(A.d.current===id)A.applySession();
    return null;
  };
  // owner protections live in the data layer: no role change, suspend or delete of the owner
  A.setRole=function(id,role){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    if(a.role==='owner')return 'لا يمكن تغيير دور المالك';
    if(role!=='admin'&&role!=='user')return 'دور غير معروف';
    a.role=role;A.save();return null;
  };
  A.setStatus=function(id,st){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    if(a.role==='owner')return 'لا يمكن تعليق حساب المالك';
    if(st!=='active'&&st!=='suspended')return 'حالة غير معروفة';
    a.status=st;A.save();
    if(st==='suspended'&&A.d.current===id)A.signOut();
    return null;
  };
  A.setPlan=function(id,p){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    if(!A.planById(p))return 'الباقة غير موجودة';
    a.plan=p;A.save();return null;
  };
  A.resetPw=function(id,pw){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    a.salt=newSalt();a.hash=hashPw(pw,a.salt);A.save();return null;
  };
  A.remove=function(id){
    var a=A.byId(id);if(!a)return 'الحساب غير موجود';
    if(a.role==='owner')return 'لا يمكن حذف حساب المالك';
    try{localStorage.removeItem(A.dataKey(id));localStorage.removeItem(A.dataKey(id)+'.rb');}catch(e){}
    A.d.list=A.d.list.filter(function(x){return x.id!==id;});
    if(A.d.current===id)A.d.current=null;
    A.save();return null;
  };
  A.touch=function(id){var a=A.byId(id||A.d.current);if(a){a.lastActiveAt=Date.now();A.save();}};
  A.plans=function(){return A.d.plans;};
  A.planById=function(id){var r=A.d.plans.filter(function(p){return p.id===id;});return r[0]||null;};
  A.addPlan=function(name,price){A.d.plans.push({id:uid(),name:name,price:+price||0});A.save();};
  A.updatePlan=function(id,name,price){
    var p=A.planById(id);if(!p)return 'الباقة غير موجودة';
    p.name=(name||'').trim()||p.name;p.price=+price||0;A.save();return null;
  };
  A.delPlan=function(id){
    if(id==='free')return 'لا يمكن حذف الباقة المجانية';
    if(!A.planById(id))return 'الباقة غير موجودة';
    A.d.plans=A.d.plans.filter(function(p){return p.id!==id;});
    A.d.list.forEach(function(a){if(a.plan===id)a.plan='free';});
    A.save();return null;
  };
  A.setBroadcast=function(text){A.d.broadcast=text?{text:text,at:Date.now()}:null;A.save();};
  A.checkPw=function(acc,pw){return !!(acc&&acc.hash===hashPw(pw||'',acc.salt));};
  A.signIn=function(iden,pw){
    var a=A.byIden(iden);if(!a)return 'لا يوجد حساب بهذا المعرّف';
    if(!A.checkPw(a,pw))return 'كلمة السر غير صحيحة';
    if(a.status==='suspended')return 'هذا الحساب موقوف — تواصل مع إدارة التطبيق';
    if(a.delReq){delete a.delReq;window._delCancelled=true;}
    A.d.current=a.id;a.lastActiveAt=Date.now();A.save();
    try{localStorage.setItem(LAST,a.id);}catch(e){}
    Store.load();A.applySession();
    return null;
  };
  A.signOut=function(){
    A.d.current=null;A.save();
    if(typeof App!=='undefined'&&App.s)App.s.adminOk=false;
  };
  A.lastUser=function(){try{return localStorage.getItem(LAST);}catch(e){return null;}};
  // mirror the session into the data blob so the older views keep reading d.auth/d.signedIn
  A.applySession=function(){
    var c=A.current();
    if(c){Store.d.auth={name:c.name,email:c.email,phone:c.phone};Store.d.signedIn=true;}
    else{Store.d.auth=null;Store.d.signedIn=false;}
  };
  // one-time migration: the legacy single-account blob (masarif.v1) becomes the owner account
  A.migrateLegacy=function(){
    var raw=null;try{raw=localStorage.getItem('masarif.v1');}catch(e){}
    if(!raw)return;
    var d;try{d=JSON.parse(raw);}catch(e){d=null;}
    if(!d||!d.auth||!d.auth.email){return;}
    var email=(d.auth.email||'').toLowerCase();
    if(A.byIden(email)){try{localStorage.removeItem('masarif.v1');}catch(e){}return;}
    var hasOwner=A.d.list.filter(function(x){return x.role==='owner';}).length>0;
    var acc=A.create({name:d.auth.name||'',email:email,phone:d.auth.phone||'',pw:'',role:hasOwner?'user':'owner'});
    acc.salt=d.auth.salt;acc.hash=d.auth.hash;          // keep the original credentials working
    if(d.auth.delReq)acc.delReq=d.auth.delReq;
    var wasSignedIn=(d.signedIn===true);
    delete d.auth;delete d.signedIn;
    try{
      localStorage.setItem(A.dataKey(acc.id),JSON.stringify(d));
      var rb=localStorage.getItem('masarif.v1.rb');
      if(rb){localStorage.setItem(A.dataKey(acc.id)+'.rb',rb);localStorage.removeItem('masarif.v1.rb');}
      localStorage.removeItem('masarif.v1');
    }catch(e){}
    if(wasSignedIn&&!acc.delReq)A.d.current=acc.id;
    A.save();
  };
  // self-service delete requests expire after 30 days: purge the account and its data
  A.purgeExpired=function(){
    var now=Date.now(),dead=[];
    A.d.list.forEach(function(a){if(a.delReq&&now-a.delReq>30*864e5)dead.push(a.id);});
    if(!dead.length)return;
    dead.forEach(function(id){
      try{localStorage.removeItem(A.dataKey(id));localStorage.removeItem(A.dataKey(id)+'.rb');}catch(e){}
    });
    A.d.list=A.d.list.filter(function(a){return dead.indexOf(a.id)<0;});
    if(dead.indexOf(A.d.current)>-1)A.d.current=null;
    A.save();
  };
  return A;
})();
