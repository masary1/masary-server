// UI part 4: الالتزامات (debts/ledger module)
var Debts={
  person:function(id){return Store.d.people.filter(function(p){return p.id===id;})[0];},
  entries:function(pid){return Store.d.debts.filter(function(e){return e.personId===pid;}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);});},
  balance:function(pid){var b=0;this.entries(pid).forEach(function(e){b+=e.dir==='took'?e.amount:-e.amount;});return Math.round(b*100)/100;},
  totals:function(kind){var t={took:0,gave:0},self=this;Store.d.people.forEach(function(p){if(p.kind!==kind)return;self.entries(p.id).forEach(function(e){if(e.dir==='took')t.took+=e.amount;else t.gave+=e.amount;});});return t;},
  days:function(pid){var e=this.entries(pid);if(!e.length)return -1;var d=new Date(e[0].date+'T'+e[0].time);return Math.max(0,Math.floor((Date.now()-d.getTime())/86400000));},
  addTx:function(pid,dir){
    Sheets.sheet(dir==='took'?'أخذت':'أعطيت','<div class="fl"><label>المبلغ *</label><input class="in" id="db_a" inputmode="decimal" placeholder="0.00"></div><div class="fl"><label>التاريخ</label><input class="in" id="db_d" type="date" value="'+todayStr()+'"></div><div class="fl"><label>ملاحظة</label><input class="in" id="db_n" placeholder="ملاحظة اختيارية"></div><div class="err" id="ferr"></div>',
      '<button class="btn" onclick="Sheets.close()">إلغاء</button><button class="btn sol" style="flex:2;background:'+(dir==='took'?'var(--g)':'var(--red)')+'" onclick="Debts.saveTx(\''+pid+'\',\''+dir+'\')">تأكيد</button>');
  },
  saveTx:function(pid,dir){
    var a=parseFloat($('db_a').value);
    if(!a||a<=0||isNaN(a)){$('ferr').textContent='أدخل مبلغًا صحيحًا';return;}
    Store.d.debts.push({id:uid(),personId:pid,dir:dir,amount:Math.round(a*100)/100,date:$('db_d').value||todayStr(),time:nowTime(),note:$('db_n').value.trim()});
    Store.save();Sheets.close();toast('تمت المعاملة بنجاح');
  },
  delTx:function(eid){Sheets.confirm('حذف المعاملة؟','سيتم حذفها نهائيًا.','حذف',function(){Store.d.debts=Store.d.debts.filter(function(e){return e.id!==eid;});Store.save();App.render();},true);},
  statementText:function(p){
    var es=this.entries(p.id),b=this.balance(p.id),l=['كشف حساب: '+p.name,'الرصيد: '+fmt(b)+' ج.م','---'];
    es.forEach(function(e){l.push((e.dir==='took'?'أخذت':'أعطيت')+': '+fmt(e.amount)+' ج.م - '+e.date+' '+time12(e.time)+(e.note?' ('+e.note+')':''));});
    return l.join('\n');
  }
};
Views.reports=function(){
  var k=App.s.debtKind||(App.s.debtKind='customer'),self=Debts;
  var ps=Store.d.people.filter(function(p){return p.kind===k;});
  var q=(App.s.debtQ||'').trim();if(q)ps=ps.filter(function(p){return p.name.indexOf(q)>-1;});
  var df0=App.s.debtF||'all';if(df0!=='all')ps=ps.filter(function(p){var b=Debts.balance(p.id);return df0==='pos'?b>0:b<0;});
  var t=self.totals(k);var df=App.s.debtF||'all';
  function seg(id,l,i){return '<button class="'+(k===id?'on':'')+'" onclick="App.s.debtKind=\''+id+'\';App.s.debtQ=\'\';App.render()">'+ic(i).replace('<svg','<svg style="width:16px"')+' '+l+'</button>';}
  var h='<div class="top"><h1>الالتزامات</h1></div><div class="screen"><div style="padding:0 14px"><div class="seg">'+seg('customer','العملاء','user')+seg('supplier','الموردين','wallet')+'</div></div>';
  h+='<div class="card" style="display:flex;text-align:center"><div style="flex:1"><div class="grn" style="font-weight:600">أخذت</div><div class="grn" style="font-size:20px;font-weight:600">'+fmt(t.took)+' ج.م</div></div><div style="flex:1"><div class="red" style="font-weight:600">أعطيت</div><div class="red" style="font-size:20px;font-weight:600">'+fmt(t.gave)+' ج.م</div></div></div>';
  h+='<div class="tiles" style="margin:10px 14px"><div onclick="Debts.quickAdd(\''+k+'\')"><span style="color:var(--g)">'+ic('cash').replace('<svg','<svg class="tile-i"')+'</span>تسجيل الديون</div><div onclick="Debts.report(\''+k+'\')"><span style="color:var(--g)">'+ic('chart').replace('<svg','<svg class="tile-i"')+'</span>التقارير</div></div>';
  h+='<div class="toolbar" style="margin:8px 14px"><span class="sp" style="font-weight:600;color:var(--tx)">'+(k==='customer'?'العملاء':'الموردين')+' ('+ps.length+')</span><input class="in" style="flex:2;padding:8px" placeholder="البحث" value="'+esc(App.s.debtQ||'')+'" oninput="App.s.debtQ=this.value" onchange="App.render()"><button class="ib" onclick="Debts.filterSheet()">'+ic('filter')+'</button></div>';
  h+='<div class="list" style="margin:0 14px">';
  if(!ps.length)h+='<div class="empty">لا يوجد '+(k==='customer'?'عملاء':'موردون')+' بعد</div>';
  ps.forEach(function(p){var b=self.balance(p.id),dy=self.days(p.id);
    h+='<button class="li" onclick="App.go(\'person\',\''+p.id+'\')"><span class="ic" style="background:'+(b>=0?'var(--mint);color:var(--gd)':'var(--redbg);color:var(--red)')+';font-weight:600">'+esc(p.name.trim()[0]||'؟')+'</span><span class="m"><div class="tt">'+esc(p.name)+'</div>'+(dy>=0?'<div class="st">متبقي '+dy+' أيام</div>':'')+'</span><b class="'+(b>=0?'grn':'red')+'">'+fmt(b)+' ج.م</b></button>';});
  return h+'</div></div><button class="fab" onclick="Sheets.personForm(\''+k+'\')">'+ic('plus')+(k==='customer'?'إضافة عميل':'إضافة مورد')+'</button>';
};
Debts.quickAdd=function(k){
  var ps=Store.d.people.filter(function(p){return p.kind===k;});
  if(!ps.length){Sheets.personForm(k);return;}
  Sheets.pickList('تسجيل الديون',ps.map(function(p){return {v:p.id,label:esc(p.name),sub:fmt(Debts.balance(p.id))+' ج.م'};}),function(v){App.go('person',v);},'ابحث بالاسم');
};
Debts.report=function(k){
  var ps=Store.d.people.filter(function(p){return p.kind===k;}),t=this.totals(k);
  var rows=ps.map(function(p){var b=this.balance(p.id);return '<div class="li"><span class="m tt">'+esc(p.name)+'</span><b class="'+(b>=0?'grn':'red')+'">'+fmt(b)+' ج.م</b></div>';},this).join('');
  Sheets.sheet('التقارير','<div class="card" style="margin:8px 0;display:flex;text-align:center"><div style="flex:1"><b class="grn">أخذت</b><div class="grn">'+fmt(t.took)+' ج.م</div></div><div style="flex:1"><b class="red">أعطيت</b><div class="red">'+fmt(t.gave)+' ج.م</div></div></div>'+(rows?'<div class="list" style="margin:0">'+rows+'</div>':'<div class="empty">لا توجد بيانات</div>'));
};
Sheets.personForm=function(k,editId){
  var p=editId?Debts.person(editId):{name:'',phone:'',addr:'',tags:[]};
  this.sheet(editId?'تعديل':'إضافة '+(k==='customer'?'عميل':'مورد'),
    '<div class="fl"><label>الاسم *</label><input class="in" id="pf_n" value="'+esc(p.name)+'"></div>'+
    '<div class="fl"><label>رقم الهاتف</label><div class="pwrap"><span class="cc">+20</span><input class="in" id="pf_p" dir="ltr" inputmode="tel" value="'+esc(p.phone)+'"></div></div>'+
    '<div class="fl"><label>العنوان</label><input class="in" id="pf_a" value="'+esc(p.addr)+'"></div>'+
    '<div class="fl"><label>التصنيفات</label><div style="display:flex;gap:8px"><button class="ib" style="background:var(--g);color:#fff;border-radius:50%" onclick="Sheets.pfTag()">'+ic('plus')+'</button><input class="in" id="pf_t" placeholder="إضافة تصنيفات"></div><div class="chips" style="margin-top:8px" id="pf_tags">'+p.tags.map(function(x,i){return '<span class="chip">#'+esc(x)+'</span>';}).join('')+'</div></div>',
    '<button class="btn" onclick="Sheets.close()">إلغاء</button><button class="btn sol" style="flex:2" onclick="Sheets.savePerson(\''+k+'\','+(editId?'\''+editId+'\'':'null')+')">تأكيد</button>');
};
Sheets.pfTag=function(){var i=$('pf_t'),v=i.value.trim();if(!v)return;var c=$('pf_tags');c.innerHTML+='<span class="chip">#'+esc(v)+'</span>';i.value='';};
Sheets.savePerson=function(k,editId){
  var n=$('pf_n').value.trim();if(!n){toast('أدخل الاسم');return;}
  var tags=Array.prototype.map.call(document.querySelectorAll('#pf_tags .chip'),function(e){return e.textContent.replace(/^#/,'');});
  var ph=normPhone($('pf_p').value);
  if(editId){var p=Debts.person(editId);p.name=n;p.phone=ph;p.addr=$('pf_a').value.trim();p.tags=tags;}
  else Store.d.people.push({id:uid(),kind:k,name:n,phone:ph,addr:$('pf_a').value.trim(),tags:tags});
  Store.save();this.close();toast('تم الحفظ');
};
Views.person=function(id){
  var p=Debts.person(id);if(!p){App.s.stack.pop();return Views.reports();}
  var es=Debts.entries(id),b=Debts.balance(p.id),pos=b>=0;
  var h=Views.head(esc(p.name),{center:true,left:'<button class="ib" style="order:3" onclick="Sheets.personForm(\''+p.kind+'\',\''+id+'\')">'+ic('edit')+'</button>'})+'<div class="screen">';
  h+='<div class="card" style="text-align:center"><div style="color:var(--sub)">الرصيد</div><div class="big '+(pos?'grn':'red')+'">'+fmt(b)+' ج.م</div>'+(p.phone?'<div style="color:var(--sub);font-size:12px" dir="ltr">+20'+esc(p.phone)+'</div>':'')+'</div>';
  h+='<div class="tiles" style="margin:10px 14px"><div onclick="Views.pChat(\''+id+'\')"><span style="color:var(--g)">'+ic('share').replace('<svg','<svg class="tile-i"')+'</span>محادثة</div><div onclick="Views.pCall(\''+id+'\')"><span style="color:var(--g)">'+ic('phone').replace('<svg','<svg class="tile-i"')+'</span>اتصل</div><div onclick="Views.pShare(\''+id+'\')"><span style="color:var(--g)">'+ic('share').replace('<svg','<svg class="tile-i"')+'</span>مشاركة</div><div onclick="Views.pStatement(\''+id+'\')"><span style="color:var(--g)">'+ic('chart').replace('<svg','<svg class="tile-i"')+'</span>تقارير</div></div>';
  h+='<div class="card" style="margin:10px 14px"><b>معاملات ('+es.length+')</b>';
  if(!es.length)h+='<div class="empty">💸<br>لا توجد أي معاملة</div>';
  es.forEach(function(e){var tk=e.dir==='took';
    h+='<div class="tx"><div style="width:40px;height:40px;border-radius:50%;background:'+(tk?'var(--mint)':'var(--redbg)')+';display:flex;align-items:center;justify-content:center;color:'+(tk?'var(--gd)':'var(--red)')+';flex:none">'+(tk?'↑':'↓')+'</div><div class="m"><div class="tt '+(tk?'grn':'red')+'">'+fmt(e.amount)+' ج.م</div><div class="dt">'+e.date+' '+time12(e.time)+(e.note?' · '+esc(e.note):'')+'</div></div><button class="dots" onclick="Debts.delTx(\''+e.id+'\')">'+ic('trash').replace('<svg','<svg style="width:16px"')+'</button></div>';});
  h+='</div></div><div class="dbbar"><button class="btn" style="background:var(--red);color:#fff;border:0" onclick="Debts.addTx(\''+id+'\',\'gave\')">أعطيت</button><button class="btn" style="background:var(--g);color:#fff;border:0" onclick="Debts.addTx(\''+id+'\',\'took\')">أخذت</button></div>';
  return h;
};
Views.pCall=function(id){var p=Debts.person(id);if(!p.phone){toast('لا يوجد رقم هاتف');return;}Views.openExt('tel:+20'+p.phone);};
Views.pChat=function(id){var p=Debts.person(id);if(!p.phone){toast('لا يوجد رقم هاتف');return;}Views.openExt('https://wa.me/20'+p.phone);};
Views.pShare=function(id){var p=Debts.person(id);Views.shareText('كشف حساب '+p.name,Debts.statementText(p));};
Views.pStatement=function(id){var p=Debts.person(id),es=Debts.entries(id);
  Sheets.sheet('كشف حساب '+esc(p.name),(es.length?'<button class="btn" style="width:100%;margin-bottom:8px" onclick="Views.pPdf(\''+id+'\')">'+ic('pdf')+'تصدير PDF</button>':'')+(es.length?es.map(function(e){return '<div class="li"><span class="m"><div class="tt">'+(e.dir==='took'?'أخذت':'أعطيت')+'</div><div class="st">'+e.date+' '+time12(e.time)+(e.note?' · '+esc(e.note):'')+'</div></span><b class="'+(e.dir==='took'?'grn':'red')+'">'+fmt(e.amount)+' ج.م</b></div>';}).join(''):'<div class="empty">لا توجد أي معاملة</div>'));};
Debts.filterSheet=function(){
  var cur=App.s.debtF||'all';
  Sheets.sheet('تصفية',[['all','الكل'],['pos','له (رصيد موجب)'],['neg','عليه (رصيد سالب)']].map(function(x){return '<button class="li card" style="margin:6px 0;'+(cur===x[0]?'background:var(--mint)':'')+'" onclick="App.s.debtF=\''+x[0]+'\';Sheets.root().innerHTML=\'\';App.render()"><span class="m tt">'+x[1]+'</span>'+(cur===x[0]?ic('check'):'')+'</button>';}).join(''));
};
Views.pPdf=function(id){
  var p=Debts.person(id),rows=[];
  Debts.entries(id).forEach(function(e){rows.push({t:e.date+' '+time12(e.time)+'  '+(e.dir==='took'?'أخذت':'أعطيت')+': '+fmt(e.amount)+' ج.م',c:e.dir==='took'?'g':'r'});});
  rows.push({t:'الرصيد: '+fmt(Debts.balance(id))+' ج.م',c:'h'});
  var r=Store.pdfLines('كشف حساب: '+p.name,rows);toast(r==='ok'?'حُفظ ملف PDF في مجلد التنزيلات':r);
};
Views.openExt=function(u){if(window.Android&&Android.openUrl)Android.openUrl(u);else window.open(u,'_blank');};
Views.shareText=function(t,x){if(window.Android&&Android.shareText)Android.shareText(t,x);else toast('المشاركة غير متاحة هنا');};
