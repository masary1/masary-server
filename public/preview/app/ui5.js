// Admin panel (owner/admin): account management, plans and broadcast. All local, all wired.
P.shield='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z';
P.users='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
P.mega='M3 11 21 5v12L3 13v-2zM11.6 16.8a3 3 0 1 1-5.8-1.6';

// ---- v20: server-driven screens ----
// shared online sign-in: server first, local cache when unreachable
Views.serverSignIn=function(iden,pw,err){
  Server.login(iden,pw).then(function(r){
    function done(){
      App.s.auth=null;App.render();
      if(window._delCancelled){window._delCancelled=false;toast('تم إلغاء طلب حذف الحساب');}
      Server.boot().then(function(){App.render();});
    }
    if(r.off){var e=Auth.signIn(iden,pw);if(e){err.textContent=e;return;}done();return;}
    if(!r.ok){
      var code=Server.errCode(r);
      if(code==='account_suspended'){App.s.blocked={kind:'suspended',message:Server.errMsg(r,'هذا الحساب موقوف')};App.render();return;}
      err.textContent=code==='invalid_credentials'?'البريد أو كلمة السر غير صحيحة':(r.status===429?'محاولات كثيرة — انتظر قليلًا وحاول مرة أخرى':Server.errMsg(r));
      return;
    }
    var e2=Server.mirrorSignIn(iden,pw,r.data);
    if(e2){err.textContent=e2;return;}
    done();
  });
};
// full-screen blockers: suspended / force update / maintenance
Views.blocked=function(){
  var b=App.s.blocked||{kind:'maintenance',message:''};
  var icn=b.kind==='update'?'refresh':(b.kind==='suspended'?'lock':'tools');
  var t=b.kind==='update'?'تحديث مطلوب':(b.kind==='suspended'?'الحساب موقوف':'التطبيق تحت الصيانة');
  var btn='';
  if(b.kind==='update'&&b.url)btn='<button class="btn sol" style="width:100%" onclick="Views.blockedOpen()">فتح صفحة التحديث</button>';
  if(b.kind==='suspended')btn='<button class="btn sol" style="width:100%" onclick="Views.blockedOut()">تسجيل الخروج</button>';
  return '<div class="authv3" style="justify-content:center;min-height:100vh;display:flex;align-items:center"><div style="text-align:center;padding:30px 24px;width:100%"><div style="color:var(--navy,#0B2D5B);margin-bottom:14px">'+ic(icn).replace('<svg','<svg style="width:46px;height:46px"')+'</div><div style="font-size:20px;font-weight:700;margin-bottom:8px">'+t+'</div><div style="color:var(--sub);font-size:14px;line-height:1.8">'+esc(b.message)+'</div><div style="margin-top:18px">'+btn+'</div></div></div>';
};
Views.blockedOpen=function(){var b=App.s.blocked;if(b&&b.url){if(window.Android&&Android.openUrl)Android.openUrl(b.url);else toast('افتح هذا الرابط من المتصفح');}};
Views.blockedOut=function(){Auth.signOut();Store.d.signedIn=false;App.s.blocked=null;App.s.stack=[];App.render();};
// admin row opens the web panel when the server provides its URL
Views.openAdminPanel=function(){
  var u=Server.adminUrl();
  if(!u){toast('لوحة التحكم غير مهيأة بعد');return;}
  if(window.Android&&Android.openUrl)Android.openUrl(u);else toast('افتح من المتصفح: '+u);
};

function adate(ts){if(!ts)return '—';var d=new Date(ts);return '<span dir="ltr">'+d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)+'</span>';}
function atag(txt,color){return '<span style="background:'+color+';color:#fff;font-size:10px;padding:2px 8px;border-radius:20px">'+txt+'</span>';}
function atags(a){
  var plan=Accounts.planById(a.plan);
  return atag(Accounts.roleName(a.role),a.role==='owner'?'#0B2D5B':(a.role==='admin'?'#0F8A5F':'#64748B'))
    +' '+atag(a.status==='active'?'نشط':'موقوف',a.status==='active'?'#0F8A5F':'#C0392B')
    +' '+atag(esc(plan?plan.name:a.plan),'#B7791F');
}

Views.adminAllowed=function(){return Accounts.canAdmin()&&App.s.adminOk===true;};
// opening the panel always asks for the password again, even when already signed in
Views.adminGate=function(){
  if(!Accounts.canAdmin()){toast('هذه الصفحة للمالك والمدير فقط');return;}
  Views.form('لوحة المدير','<div class="st" style="color:var(--sub);font-size:12px;margin-bottom:8px">أدخل كلمة السر مرة أخرى للمتابعة</div>'+pwf('x1','كلمة السر'),'دخول',function(){
    if(!Auth.check($('x1').value))return 'كلمة السر غير صحيحة';
    App.s.adminOk=true;App.go('admin');return null;});
};

Views.admin=function(){
  if(!Views.adminAllowed())return Views.head('لوحة المدير',{center:true})+'<div class="screen"><div class="empty">غير مصرّح — يلزم دخول المالك أو المدير</div></div>';
  var list=Accounts.all(),act=list.filter(function(a){return a.status==='active';}).length;
  var h=Views.head('لوحة المدير',{center:true})+'<div class="screen">';
  h+='<div style="display:flex;gap:8px;margin-bottom:6px">'
    +'<div class="mcard" style="flex:1;text-align:center;margin:0"><div style="font-size:22px;font-weight:700">'+list.length+'</div><div class="st">الحسابات</div></div>'
    +'<div class="mcard" style="flex:1;text-align:center;margin:0"><div style="font-size:22px;font-weight:700;color:var(--g)">'+act+'</div><div class="st">نشط</div></div>'
    +'<div class="mcard" style="flex:1;text-align:center;margin:0"><div style="font-size:22px;font-weight:700;color:var(--red)">'+(list.length-act)+'</div><div class="st">موقوف</div></div></div>';
  h+='<div class="st" style="color:var(--sub);font-size:11px;text-align:center;margin:4px 0 10px">هذه القائمة تشمل الحسابات على هذا الجهاز فقط</div>';
  h+='<div style="display:flex;gap:8px;margin-bottom:10px">'
    +'<button class="pill" style="flex:1;justify-content:center;background:var(--navy,#0B2D5B);color:#fff;border:0;padding:10px" onclick="Views.adminAddAcc()">'+ic('plus').replace('<svg','<svg style="width:15px"')+' إضافة حساب</button>'
    +'<button class="pill" style="flex:1;justify-content:center;background:var(--g);color:#fff;border:0;padding:10px" onclick="Views.adminPlans()">'+ic('cash').replace('<svg','<svg style="width:15px"')+' الباقات والأسعار</button>'
    +'<button class="pill" style="flex:1;justify-content:center;background:#B7791F;color:#fff;border:0;padding:10px" onclick="Views.adminBroadcast()">'+ic('mega').replace('<svg','<svg style="width:15px"')+' رسالة جماعية</button></div>';
  h+='<div style="position:relative;margin:0 0 10px"><input class="in" id="admQ" style="padding-left:38px" placeholder="بحث بالاسم أو الهاتف أو البريد" value="'+esc(App.s.adminQ||'')+'" oninput="App.s.adminQ=this.value;document.getElementById(\'admRows\').innerHTML=Views.adminRows()"><span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--sub);pointer-events:none">'+ic('search')+'</span></div>';
  h+='<div id="admRows" class="list">'+Views.adminRows()+'</div></div>';
  return h;
};
Views.adminRows=function(){
  var q=(App.s.adminQ||'').trim().toLowerCase();
  var list=Accounts.all();
  if(q)list=list.filter(function(a){return (a.name||'').toLowerCase().indexOf(q)>-1||(a.email||'').indexOf(q)>-1||(a.phone||'').indexOf(q)>-1;});
  if(!list.length)return '<div class="empty">لا توجد حسابات مطابقة</div>';
  return list.map(function(a){
    return '<button class="li" onclick="App.go(\'adminAcc\',\''+a.id+'\')">'
      +'<span class="ic" style="background:#0B2D5B22;color:#0B2D5B;font-weight:700">'+esc((a.name||a.email||'؟').charAt(0))+'</span>'
      +'<span class="m"><div class="tt">'+esc(a.name||'بدون اسم')+'</div>'
      +'<div class="st" dir="ltr" style="text-align:right">'+esc(a.email||'')+(a.phone?' · '+esc(a.phone):'')+'</div>'
      +'<div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;direction:rtl">'+atags(a)+'</div>'
      +'<div class="st" style="margin-top:4px">أُنشئ '+adate(a.createdAt)+' · آخر نشاط '+adate(a.lastActiveAt)+'</div></span>'
      +'<span class="ch">'+ic('chev').replace('<svg','<svg style="width:18px"')+'</span></button>';
  }).join('');
};

Views.adminAcc=function(id){
  if(!Views.adminAllowed())return Views.head('بيانات الحساب',{center:true})+'<div class="screen"><div class="empty">غير مصرّح</div></div>';
  var a=Accounts.byId(id);
  if(!a)return Views.head('بيانات الحساب',{center:true})+'<div class="screen"><div class="empty">الحساب غير موجود</div></div>';
  var own=a.role==='owner';
  var h=Views.head('بيانات الحساب',{center:true})+'<div class="screen">';
  h+='<div class="card" style="text-align:center">'
    +'<div style="width:64px;height:64px;border-radius:50%;background:#0B2D5B22;color:#0B2D5B;font-size:26px;font-weight:700;display:flex;align-items:center;justify-content:center;margin:0 auto 8px">'+esc((a.name||a.email||'؟').charAt(0))+'</div>'
    +'<b style="font-size:17px">'+esc(a.name||'بدون اسم')+'</b>'
    +'<div class="st" dir="ltr">'+esc(a.email||'')+'</div>'
    +(a.phone?'<div class="st" dir="ltr">+20'+esc(a.phone)+'</div>':'')
    +'<div style="display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap">'+atags(a)+'</div>'
    +'<div class="st" style="margin-top:8px">أُنشئ '+adate(a.createdAt)+' · آخر نشاط '+adate(a.lastActiveAt)+'</div></div>';
  function arow(i,c,t,st,fn){return '<button class="li" onclick="'+fn+'"><span class="ic" style="background:'+c+'22;color:'+c+'">'+ic(i)+'</span><span class="m"><div class="tt">'+t+'</div><div class="st">'+st+'</div></span><span class="ch">'+ic('chev').replace('<svg','<svg style="width:18px"')+'</span></button>';}
  var plan=Accounts.planById(a.plan);
  h+='<div class="sec">إجراءات</div><div class="list">'
    +arow('edit','#0F8A5F','تعديل البيانات','الاسم والبريد الإلكتروني ورقم الهاتف',"Views.adminEditAcc('"+id+"')")
    +(own?'':arow('users','#0B2D5B','تغيير الدور','الدور الحالي: '+Accounts.roleName(a.role),"Views.adminRole('"+id+"')"))
    +(own?'':arow('lock','#B7791F',a.status==='active'?'تعليق الحساب':'تفعيل الحساب',a.status==='active'?'منع تسجيل الدخول حتى إعادة التفعيل':'السماح بتسجيل الدخول مرة أخرى',"Views.adminToggleStatus('"+id+"')"))
    +arow('key','#0F8A5F','إعادة تعيين كلمة السر','تعيين كلمة سر جديدة للحساب',"Views.adminResetPw('"+id+"')")
    +arow('cash','#0F8A5F','تغيير الباقة','الباقة الحالية: '+esc(plan?plan.name:a.plan),"Views.adminSetPlan('"+id+"')")
    +(own?'':arow('trash','#C0392B','حذف الحساب','حذف نهائي مع كل بياناته بعد تأكيد الاسم',"Views.adminDelete('"+id+"')"))
    +'</div>';
  if(own)h+='<div class="st" style="color:var(--sub);font-size:11px;text-align:center;margin-top:6px">حساب المالك محمي: لا يمكن حذفه أو تعليقه أو تغيير دوره من داخل التطبيق</div>';
  h+='</div>';
  return h;
};

Views.adminEditAcc=function(id){
  var a=Accounts.byId(id);if(!a)return;
  Views.form('تعديل بيانات الحساب','<div class="fl"><label>الاسم</label><input class="in" id="x0" value="'+esc(a.name||'')+'"></div><div class="fl"><label>البريد الإلكتروني</label><input class="in" id="x1" dir="ltr" type="email" value="'+esc(a.email||'')+'"></div><div class="fl"><label>رقم الهاتف</label><input class="in" id="x2" dir="ltr" inputmode="tel" value="'+esc(a.phone||'')+'"></div>','حفظ',function(){
    var em=$('x1').value.trim().toLowerCase(),ph=normPhone($('x2').value);
    if(!Auth.validEmail(em))return 'البريد الإلكتروني غير صالح';
    if(ph&&!/^1[0-9]{9}$/.test(ph))return 'رقم الهاتف غير صحيح';
    var e=Accounts.update(id,{name:$('x0').value.trim(),email:em,phone:ph});
    if(!e){toast('تم حفظ البيانات');App.render();}
    return e;});
};
Views.adminRole=function(id){
  var a=Accounts.byId(id);if(!a||a.role==='owner')return;
  Sheets.pickList('تغيير الدور',[{v:'user',label:'مستخدم',on:a.role==='user'},{v:'admin',label:'مدير',on:a.role==='admin'}],function(v){
    var e=Accounts.setRole(id,v);if(e){toast(e);return;}
    toast('تم تغيير الدور إلى '+Accounts.roleName(v));App.render();},'بحث');
};
Views.adminToggleStatus=function(id){
  var a=Accounts.byId(id);if(!a)return;
  var sus=a.status==='active';
  Sheets.sheet(sus?'تعليق الحساب':'تفعيل الحساب','<div style="text-align:center;padding:6px 0"><div style="color:var(--sub);font-size:13px;line-height:1.7">'+(sus?'سيتم منع «'+esc(a.name||a.email)+'» من تسجيل الدخول حتى إعادة التفعيل.':'سيتم السماح لـ«'+esc(a.name||a.email)+'» بتسجيل الدخول مرة أخرى.')+'</div></div><button class="btn sol" style="width:100%;background:'+(sus?'#B7791F':'var(--g)')+';margin-bottom:8px" onclick="Views.adminDoStatus(\''+id+'\',\''+(sus?'suspended':'active')+'\')">'+(sus?'تعليق الحساب':'تفعيل الحساب')+'</button><button class="btn" style="width:100%" onclick="Sheets.close()">إلغاء</button>');
};
Views.adminDoStatus=function(id,st){
  var e=Accounts.setStatus(id,st);Sheets.close();
  if(e){toast(e);return;}
  toast(st==='suspended'?'تم تعليق الحساب':'تم تفعيل الحساب');App.render();
};
Views.adminResetPw=function(id){
  var a=Accounts.byId(id);if(!a)return;
  Views.form('إعادة تعيين كلمة السر','<div class="st" style="color:var(--sub);font-size:12px;margin-bottom:8px">تعيين كلمة سر جديدة لحساب «'+esc(a.name||a.email)+'»</div>'+pwf('x1','كلمة السر الجديدة')+pwf('x2','تأكيد كلمة السر الجديدة'),'حفظ',function(){
    var p1=$('x1').value,p2=$('x2').value;
    if(!p1||p1.length<6)return 'كلمة السر يجب ألا تقل عن 6 أحرف';
    if(p1!==p2)return 'تأكيد كلمة السر غير مطابق';
    var e=Accounts.resetPw(id,p1);if(!e)toast('تم تغيير كلمة السر');return e;});
};
Views.adminSetPlan=function(id){
  var a=Accounts.byId(id);if(!a)return;
  Sheets.pickList('تغيير الباقة',Accounts.plans().map(function(p){return {v:p.id,label:esc(p.name)+(p.price?' · '+fmt(p.price)+' ج.م/شهر':' · مجانًا'),on:a.plan===p.id};}),function(v){
    var e=Accounts.setPlan(id,v);if(e){toast(e);return;}
    toast('تم تغيير الباقة');App.render();},'بحث');
};
Views.adminDelete=function(id){
  var a=Accounts.byId(id);if(!a)return;
  if(a.role==='owner'){toast('لا يمكن حذف حساب المالك');return;}
  var nm=a.name||a.email;
  Views.form('حذف الحساب نهائيًا','<div style="text-align:center;padding:4px 0 10px"><div style="color:var(--red)">'+ic('trash').replace('<svg','<svg style="width:32px;height:32px"')+'</div><div style="color:var(--sub);font-size:13px;line-height:1.7">سيتم حذف حساب «'+esc(nm)+'» وكل بياناته من هذا الجهاز نهائيًا ولا يمكن التراجع.<br>للتأكيد اكتب اسم الحساب كما هو: <b>'+esc(nm)+'</b></div></div><div class="fl"><input class="in" id="x0" placeholder="اكتب اسم الحساب للتأكيد"></div>','حذف نهائي',function(){
    if(($('x0').value||'').trim()!==nm)return 'الاسم غير مطابق — اكتب اسم الحساب كما هو';
    var e=Accounts.remove(id);
    if(e)return e;
    toast('تم حذف الحساب وبياناته');
    App.s.stack=App.s.stack.filter(function(v){return v.name!=='adminAcc';});
    App.render();return null;});
};
Views.adminAddAcc=function(){
  var roleField=Accounts.isOwner()?'<div class="fl"><label>الدور</label><select class="in" id="x4"><option value="user">مستخدم</option><option value="admin">مدير</option></select></div>':'';
  Views.form('إضافة حساب','<div class="fl"><label>الاسم</label><input class="in" id="x0"></div><div class="fl"><label>البريد الإلكتروني</label><input class="in" id="x1" dir="ltr" type="email"></div><div class="fl"><label>رقم الهاتف (اختياري)</label><input class="in" id="x2" dir="ltr" inputmode="tel"></div>'+pwf('x3','كلمة السر')+roleField,'إنشاء الحساب',function(){
    var name=$('x0').value.trim(),em=$('x1').value.trim().toLowerCase(),ph=normPhone($('x2').value),pw=$('x3').value;
    if(!name)return 'أدخل الاسم';
    if(!Auth.validEmail(em))return 'البريد الإلكتروني غير صالح';
    if(ph&&!/^1[0-9]{9}$/.test(ph))return 'رقم الهاتف غير صحيح';
    if(!pw||pw.length<6)return 'كلمة السر يجب ألا تقل عن 6 أحرف';
    if(Accounts.byIden(em)||(ph&&Accounts.byIden(ph)))return 'يوجد حساب بهذا المعرّف بالفعل';
    var role=(Accounts.isOwner()&&$('x4'))?$('x4').value:'user';
    Accounts.create({name:name,email:em,phone:ph,pw:pw,role:role});
    toast('تم إنشاء الحساب');App.render();return null;});
};

// plans and prices: the same list the in-app plan picker reads
Views.adminPlans=function(){
  var rows=Accounts.plans().map(function(p){
    var n=Accounts.all().filter(function(a){return a.plan===p.id;}).length;
    return '<div class="li"><span class="m"><div class="tt">'+esc(p.name)+'</div><div class="st">'+(p.price?fmt(p.price)+' ج.م / شهر':'مجانًا')+' · '+n+' حساب</div></span>'
      +'<button class="link" style="margin:0;padding:6px" onclick="Views.adminEditPlan(\''+p.id+'\')">تعديل</button>'
      +(p.id==='free'?'':'<button class="link" style="margin:0;padding:6px;color:var(--red)" onclick="Views.adminDelPlan(\''+p.id+'\')">حذف</button>')+'</div>';
  }).join('');
  Sheets.sheet('الباقات والأسعار','<div class="list" style="margin:0 0 10px">'+rows+'</div><button class="btn sol" style="width:100%" onclick="Views.adminAddPlan()">إضافة باقة</button><div class="st" style="color:var(--sub);font-size:11px;text-align:center;margin-top:8px">يقرأ التطبيق هذه الباقات عند اختيار المستخدم لباقته — لا توجد مدفوعات إلكترونية في هذه النسخة</div>');
};
Views.adminAddPlan=function(){
  Views.form('إضافة باقة','<div class="fl"><label>اسم الباقة</label><input class="in" id="x0"></div><div class="fl"><label>السعر الشهري (ج.م) — صفر يعني مجانية</label><input class="in" id="x1" dir="ltr" inputmode="decimal"></div>','إضافة',function(){
    var n=$('x0').value.trim();if(!n)return 'أدخل اسم الباقة';
    var pr=parseFloat($('x1').value)||0;if(pr<0)return 'السعر غير صحيح';
    Accounts.addPlan(n,pr);toast('تمت إضافة الباقة');Views.adminPlans();return null;});
};
Views.adminEditPlan=function(id){
  var p=Accounts.planById(id);if(!p)return;
  Views.form('تعديل الباقة','<div class="fl"><label>اسم الباقة</label><input class="in" id="x0" value="'+esc(p.name)+'"></div><div class="fl"><label>السعر الشهري (ج.م)</label><input class="in" id="x1" dir="ltr" inputmode="decimal" value="'+p.price+'"></div>','حفظ',function(){
    var pr=parseFloat($('x1').value)||0;if(pr<0)return 'السعر غير صحيح';
    var e=Accounts.updatePlan(id,$('x0').value,pr);
    if(!e){toast('تم حفظ الباقة');Views.adminPlans();App.render();}
    return e;});
};
Views.adminDelPlan=function(id){
  var e=Accounts.delPlan(id);
  if(e){toast(e);return;}
  toast('تم حذف الباقة ونُقلت حساباتها إلى المجانية');Views.adminPlans();App.render();
};

// broadcast: one in-app notice shown to every account on this device
Views.adminBroadcast=function(){
  var bc=Accounts.d.broadcast;
  Sheets.sheet('رسالة جماعية','<div class="st" style="color:var(--sub);font-size:12px;margin-bottom:8px;line-height:1.7">تظهر الرسالة كتنبيه داخل التطبيق لكل الحسابات على هذا الجهاز</div>'
    +(bc?'<div class="card" style="margin-bottom:10px"><div class="tt" style="font-size:13px">الرسالة الحالية</div><div class="st" style="margin-top:4px;line-height:1.7">'+esc(bc.text)+'</div><div class="st" style="margin-top:4px">'+adate(bc.at)+'</div></div>':'')
    +'<div class="fl"><textarea class="in" id="bcText" rows="3" placeholder="اكتب الرسالة"></textarea></div>'
    +'<button class="btn sol" style="width:100%;margin-top:4px" onclick="Views.adminSendBc()">إرسال لكل الحسابات</button>'
    +(bc?'<button class="btn" style="width:100%;margin-top:8px" onclick="Views.adminClearBc()">إيقاف الرسالة الحالية</button>':''));
};
Views.adminSendBc=function(){
  var t=($('bcText').value||'').trim();
  if(!t){toast('اكتب الرسالة أولًا');return;}
  Accounts.setBroadcast(t);Sheets.close();toast('تم إرسال الرسالة لكل الحسابات');App.render();
};
Views.adminClearBc=function(){Accounts.setBroadcast(null);Sheets.close();toast('تم إيقاف الرسالة');App.render();};

// broadcast state for home banner / notification center / bell badge
Views.broadcast=function(){return (Accounts.d&&Accounts.d.broadcast)||null;};
Views.bcUnread=function(){var bc=Views.broadcast();return !!(bc&&bc.at>(((Store.d.settings||{}).seenBroadcast)||0));};
Views.seenBc=function(){var bc=Views.broadcast();if(!bc)return;Store.d.settings.seenBroadcast=bc.at;Store.save();App.render();};

// user-facing plan picker: server plans when configured (with discount codes), local plans otherwise
Views.planSheet=function(){
  var c=Accounts.current();if(!c)return;
  var sp=Server.on()?Server.plans():null;
  if(!sp){
    Sheets.pickList('اختر باقتك',Accounts.plans().map(function(p){return {v:p.id,label:esc(p.name)+(p.price?' · '+fmt(p.price)+' ج.م/شهر':' · مجانًا'),on:c.plan===p.id};}),function(v){
      var p=Accounts.planById(v);
      var e=Accounts.setPlan(c.id,v);if(e){toast(e);return;}
      toast(p&&p.price?'تم اختيار الباقة — الدفع الإلكتروني غير متاح حاليًا، التفعيل مباشر':'تم اختيار الباقة');
      App.render();},'بحث');
    return;
  }
  var cur=(Server.subscription()&&Server.subscription().planId)||c.plan;
  var trial=Server.trialInfo();
  function per(p){return p.period==='year'?'سنويًا':(p.period==='once'?'دفعة واحدة':'شهريًا');}
  var allowSelf=Server.flag('allow_self_upgrade');
  var rows=sp.map(function(p){
    var on=cur===p.id;
    var paid=p.price>0;
    var act=(paid&&!allowSelf)?'Views.planSupport(\''+p.id+'\')':'Views.pickPlan(\''+p.id+'\')';
    var price=paid?(p.price+' '+(p.currency==='EGP'?'ج.م':esc(p.currency))+' / '+per(p)):'مجانًا';
    if(paid&&!allowSelf)price+=' · الاشتراك عبر خدمة العملاء';
    return '<button class="li" style="'+(on?'border:2px solid var(--g);border-radius:14px;margin:4px 0;':'')+'" onclick="'+act+'"><span class="m"><div class="tt">'+esc(p.nameAr||p.name)+'</div><div class="st">'+price+'</div></span>'+(on?ic('check').replace('<svg','<svg style="width:18px;color:var(--g)"'):'')+'</button>';
  }).join('');
  Sheets.sheet('الباقات',
    (trial&&trial.enabled?'<div class="st" style="color:var(--g);font-size:12px;margin-bottom:8px">تجربة مجانية '+trial.days+' يوم لكل حساب جديد</div>':'')
    +'<div class="list" style="margin:0 0 10px">'+rows+'</div>'
    +'<div class="fl"><label>كود الخصم (اختياري)</label><div style="display:flex;gap:8px"><input class="in" id="dc" dir="ltr" style="flex:1"><button class="btn" style="flex:none" onclick="Views.dcCheck()">تحقق</button></div><div class="st" id="dcMsg" style="margin-top:4px;line-height:1.6"></div></div>'
    +'<div class="st" style="color:var(--sub);font-size:11px;text-align:center;margin-top:6px">'+(allowSelf?'الدفع الإلكتروني غير متاح حاليًا — الباقات المجانية والخصومات الكاملة تُفعَّل فورًا':'الباقات المجانية تُفعَّل فورًا، والاشتراك في الباقات المدفوعة يتم عبر خدمة العملاء')+'</div>');
};
// support chat links: config gives ready wa.me / t.me links, but accept a plain
// phone number or @username too. Empty or unparseable -> no button at all.
Views.waLink=function(v){v=String(v||'').trim();if(!v)return '';if(/^https?:\/\//i.test(v))return v;var n=v.replace(/[^0-9]/g,'');return n.length>=8?'https://wa.me/'+n:'';};
Views.tgLink=function(v){v=String(v||'').trim();if(!v)return '';if(/^https?:\/\//i.test(v))return v;var u=v.replace(/^https?:\/\/(www\.)?t\.me\//i,'').replace(/^t\.me\//i,'').replace(/^@/,'');return /^[A-Za-z0-9_]{3,}$/.test(u)?'https://t.me/'+u:'';};
Views.supportSocial=function(){
  var wa=Views.waLink(Server.content('support_whatsapp')),tg=Views.tgLink(Server.content('support_telegram'));
  if(!wa&&!tg)return '';
  return '<div style="display:flex;gap:10px;justify-content:center;margin:2px 0 10px">'
    +(wa?'<button class="ib" style="width:46px;height:46px;border-radius:50%;background:#25D36622;color:#1DA851;border:0" title="واتساب" onclick="Views.openExt(\''+wa+'\')">'+ic('whatsapp')+'</button>':'')
    +(tg?'<button class="ib" style="width:46px;height:46px;border-radius:50%;background:#2E6EB522;color:#2E6EB5;border:0" title="تيليجرام" onclick="Views.openExt(\''+tg+'\')">'+ic('telegram')+'</button>':'')
    +'</div>';
};
// paid plans with self-upgrade off: the interested user's action is contacting
// customer support, using the contact info the server config provides.
Views.planSupport=function(planId){
  var p=Server.planById(planId)||Accounts.planById(planId)||{};
  var nm=p.nameAr||p.name||'الباقة';
  var price=p.price?(p.price+' '+(p.currency==='EGP'?'ج.م':(p.currency||''))):'';
  var per=p.period==='year'?'سنويًا':(p.period==='once'?'دفعة واحدة':'شهريًا');
  var b='<div style="text-align:center;padding:4px 0 10px"><div class="tt" style="font-size:16px">'+esc(nm)+(price?' · '+esc(price)+' / '+per:'')+'</div>'
    +'<div class="st" style="color:var(--sub);font-size:13px;line-height:1.9;margin-top:8px">للاشتراك في هذه الباقة تواصل مع خدمة العملاء وسيتم تفعيلها لحسابك.</div></div>'+Views.supportSocial();
  var ph=String(Server.content('support_phone')||'').replace(/[^0-9+\s-]/g,'').trim();
  var em=String(Server.content('support_email')||'').replace(/[^A-Za-z0-9@._+-]/g,'').trim();
  var btns='';
  if(ph)btns+='<button class="btn sol" style="flex:2" onclick="Views.openExt(\'tel:'+ph+'\')">اتصل بخدمة العملاء</button>';
  if(em)btns+='<button class="btn sol" style="flex:2" onclick="Views.openExt(\'mailto:'+em+'\')">راسلنا بريديًا</button>';
  btns+='<button class="btn" onclick="Sheets.close();Views.planSheet()">رجوع</button>';
  Sheets.sheet('الاشتراك في الباقة',b,btns);
};
Views.dcCheck=function(){
  var code=($('dc').value||'').trim();if(!code)return;
  var cur=(Server.subscription()&&Server.subscription().planId)||(Accounts.current()&&Accounts.current().plan);
  $('dcMsg').textContent='جارٍ التحقق...';
  Server.validateCode(code,cur).then(function(r){
    if(r.off){$('dcMsg').textContent='لا يوجد اتصال — تحقق عند عودة الإنترنت';return;}
    if(!r.ok){$('dcMsg').textContent=Server.errMsg(r,'كود غير صالح');return;}
    var d=r.data;
    $('dcMsg').textContent=d.discount>0?('كود صالح: السعر '+d.finalPrice+' بدلًا من '+d.originalPrice+' '+(d.currency==='EGP'?'ج.م':d.currency)):'كود صالح';
  });
};
Views.pickPlan=function(planId){
  var c=Accounts.current();if(!c)return;
  var code=($('dc')&&$('dc').value||'').trim();
  // paid plans with self-upgrade off never attempt a server switch: the
  // action is contacting support, unless a discount code was entered (a 100%
  // code still activates instantly through the normal path).
  var sp0=Server.planById(planId);
  if(sp0&&sp0.price>0&&!Server.flag('allow_self_upgrade')&&!code){Views.planSupport(planId);return;}
  if(!Server.on()||!Server.token()){
    var e=Accounts.setPlan(c.id,planId);Sheets.close();
    if(e)toast(e);else toast('تم اختيار الباقة على هذا الجهاز — تُزامَن عند الاتصال');
    App.render();return;
  }
  Server.choosePlan(planId,code||undefined).then(function(r){
    if(r.off){var e2=Accounts.setPlan(c.id,planId);Sheets.close();toast(e2||'تم اختيار الباقة على هذا الجهاز — تُزامَن عند الاتصال');App.render();return;}
    if(!r.ok){
      if(r.status===402){
        var pr=r.data&&(r.data.price!=null?r.data.price:(r.data.error&&r.data.error.price));
        var cu=r.data&&(r.data.currency||(r.data.error&&r.data.error.currency));
        Sheets.close();toast('تواصل مع خدمة العملاء للتفعيل'+(pr!=null?' — السعر '+pr+' '+(cu==='EGP'?'ج.م':(cu||'')):''));return;
      }
      toast(Server.errMsg(r,'تعذر تغيير الباقة'));return;
    }
    Accounts.setPlan(c.id,planId);
    Sheets.close();toast('تم تفعيل الباقة');
    Server.boot().then(function(){App.render();});
  });
};
// plan limits from config, with a clear Arabic message and an upgrade path
Views.limitSheet=function(kind){
  var L=Server.limits()||{};
  var msg=kind==='wallets'?('باقتك الحالية تسمح بـ '+L.maxWallets+' محافظ كحد أقصى'):('باقتك الحالية تسمح بـ '+L.maxTxPerMonth+' عملية في الشهر');
  Sheets.sheet('وصلت لحد الباقة','<div style="text-align:center;padding:6px 0"><div style="color:#B7791F;margin-bottom:10px">'+ic('lock').replace('<svg','<svg style="width:32px;height:32px"')+'</div><div style="color:var(--sub);font-size:13px;line-height:1.8">'+msg+'. رقِّ باقتك للمتابعة.</div></div>','<button class="btn" onclick="Sheets.close()">لاحقًا</button><button class="btn sol" style="flex:2" onclick="Sheets.close();Views.planSheet()">ترقية الباقة</button>');
};
// notices from config: shown once per account, read state reported back
Views.maybeNotice=function(){
  if(App.isGuest()||App.s.blocked)return;
  var list=(Server.cachedCfg()&&Server.cachedCfg().notices)||[];
  var seen=Store.d.settings.seenNotices||[];
  var now=Date.now();
  var n=list.filter(function(x){return x&&!x.read&&seen.indexOf(x.id)<0&&(!x.expiresAt||Date.parse(x.expiresAt)>now);})[0];
  if(!n)return;
  Store.d.settings.seenNotices=seen.concat([n.id]);Store.save();
  if(Server.on()&&Server.token())Server.post('/api/v1/notices/'+n.id+'/read',{},Server.token());
  var col=n.level==='warning'?'#B7791F':(n.level==='success'?'#0F8A5F':(n.level==='danger'?'#C0392B':'#2E6EB5'));
  Sheets.sheet(n.title||'تنبيه','<div style="padding:4px 0"><div style="color:'+col+';margin-bottom:10px;text-align:center">'+ic('bell').replace('<svg','<svg style="width:30px;height:30px"')+'</div><div style="color:var(--sub);font-size:13px;line-height:1.8">'+esc(n.body||'')+'</div></div>','<button class="btn sol" style="flex:2" onclick="Sheets.close()">تم</button>');
};
// admin entry: web panel when the server provides it, local panel as the offline fallback
Views.adminMode=function(){
  if(Server.on()&&Server.cachedCfg()){
    var a=Server.account();
    return (a&&(a.role==='owner'||a.role==='admin')&&Server.adminUrl())?'browser':'none';
  }
  return Accounts.canAdmin()?'local':'none';
};
Views.openExt=function(u){if(window.Android&&Android.openUrl)Android.openUrl(u);else toast('افتح من المتصفح: '+u);};
Views.aboutSheet=function(){
  var c=function(k){return Server.content(k);},b='';
  if(c('about'))b+='<div class="st" style="color:var(--sub);font-size:13px;line-height:1.8;margin-bottom:10px">'+esc(c('about'))+'</div>';
  if(c('support_phone'))b+='<button class="li" onclick="Views.openExt(\'tel:'+c('support_phone')+'\')"><span class="m tt">الدعم: <span dir="ltr">'+esc(c('support_phone'))+'</span></span></button>';
  if(c('support_email'))b+='<button class="li" onclick="Views.openExt(\'mailto:'+c('support_email')+'\')"><span class="m tt">'+esc(c('support_email'))+'</span></button>';
  var _wa=Views.waLink(c('support_whatsapp'));if(_wa)b+='<button class="li" onclick="Views.openExt(\''+_wa+'\')"><span class="ic" style="background:#25D36622;color:#1DA851">'+ic('whatsapp')+'</span><span class="m tt">واتساب الدعم</span></button>';
  var _tg=Views.tgLink(c('support_telegram'));if(_tg)b+='<button class="li" onclick="Views.openExt(\''+_tg+'\')"><span class="ic" style="background:#2E6EB522;color:#2E6EB5">'+ic('telegram')+'</span><span class="m tt">تيليجرام الدعم</span></button>';
  if(c('terms_url'))b+='<button class="li" onclick="Views.openExt(\''+c('terms_url')+'\')"><span class="m tt">الشروط والأحكام</span></button>';
  if(c('privacy_url'))b+='<button class="li" onclick="Views.openExt(\''+c('privacy_url')+'\')"><span class="m tt">سياسة الخصوصية</span></button>';
  Sheets.sheet('حول التطبيق',b||'<div class="empty">لا توجد معلومات</div>');
};
