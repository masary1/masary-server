// UI part 3: home, commitments, more, settings, trash, backup

function relTime(t){
  var td=todayStr(),yd=new Date(Date.now()-864e5),yds=yd.getFullYear()+'-'+('0'+(yd.getMonth()+1)).slice(-2)+'-'+('0'+yd.getDate()).slice(-2);
  if(t.date===td){
    var mins=(new Date(td+'T'+nowTime())-new Date(t.date+'T'+(t.time||'00:00')))/60000;
    if(mins<1)return 'الآن';if(mins<60)return 'منذ '+Math.floor(mins)+' دقيقة';
    if(mins<120)return 'منذ ساعة';if(mins<180)return 'منذ ساعتين';
    return 'اليوم · '+time12(t.time);
  }
  if(t.date===yds)return 'أمس';
  return t.date;
}
function donutSvg(parts,size){
  var r=42,c=2*Math.PI*r,off=0,h='<svg width="'+size+'" height="'+size+'" viewBox="0 0 110 110">';
  h+='<circle cx="55" cy="55" r="'+r+'" fill="none" stroke="#E4E9F0" stroke-width="13"/>';
  parts.forEach(function(p){if(p.v<=0)return;var len=Math.min(1,p.v)*c;
    h+='<circle cx="55" cy="55" r="'+r+'" fill="none" stroke="'+p.c+'" stroke-width="13" stroke-dasharray="'+len+' '+(c-len)+'" stroke-dashoffset="'+(-off)+'" transform="rotate(-90 55 55)" stroke-linecap="butt"/>';off+=len;});
  return h+'</svg>';
}
Views.home=function(){
  var d=Store.d,s=d.settings,m=todayStr().slice(0,7);
  var lm=(function(){var y=+m.slice(0,4),mo=+m.slice(5,7)-1;if(mo===0){y--;mo=12;}return y+'-'+('0'+mo).slice(-2);})();
  var tot=0;d.wallets.forEach(function(w){if(!w.archived&&w.showInTotal!==false)tot+=Store.balance(w);});
  var inc=0,exp=0,linc=0,lexp=0;
  d.txs.forEach(function(t){if(t.type==='transfer')return;var mm=t.date.slice(0,7),dl=Store.delta(t);
    if(mm===m){if(dl>0)inc+=t.amount;else exp+=t.amount;}
    else if(mm===lm){if(dl>0)linc+=t.amount;else lexp+=t.amount;}});
  var sav=inc-exp,lsav=linc-lexp,pct=null;
  if(lsav!==0&&(linc>0||lexp>0))pct=Math.round((sav-lsav)/Math.abs(lsav)*100);
  var cur=s.currency;
  function M(v){return s.hideBal?'••••':fmt(v);}
  // bell badge: people with unsettled balances, plus an unread admin broadcast
  var dueN=0;if(d.people)d.people.forEach(function(p){if(Debts.balance(p.id)!==0)dueN++;});
  var bcNew=(typeof Views.bcUnread==='function'&&Views.bcUnread());
  if(bcNew)dueN++;
  var uname=(d.auth&&d.auth.name)||'م';
  var h='<div class="hb">'
    +'<button class="bell" onclick="App.tab(\'settings\')">'+icL('ngear')+'</button>'
    +'<button class="logo" onclick="App.tab(\'home\')"><img class="lkp" src="'+img('lockup_h')+'"></button>'
    +'<button class="bell" onclick="Views.notifCenter()">'+icL('nbell')+(dueN?'<span class="bdg">'+dueN+'</span>':'')+'</button></div>';
  h+='<div class="screen" style="padding-top:0">';
  if(bcNew){var bc=Views.broadcast();h+='<div class="card" style="border-color:var(--g);margin-bottom:10px"><div style="display:flex;gap:8px;align-items:flex-start"><span style="color:var(--g)">'+ic('mega')+'</span><div style="flex:1"><b style="font-size:13px">رسالة من الإدارة</b><div style="color:var(--sub);font-size:12px;margin-top:2px;line-height:1.7">'+esc(bc.text)+'</div></div><button class="link" style="margin:0;padding:4px;flex:none" onclick="Views.seenBc()">تم</button></div></div>';}
  // server announcement slogan (info/success/warning) + non-forced update banner
  var ann=Server.announcement();
  if(ann){var ac=ann.style==='warning'?'#B7791F':(ann.style==='success'?'#0F8A5F':(ann.style==='danger'?'#C0392B':'#2E6EB5'));
    h+='<div class="card" style="border-color:'+ac+';margin-bottom:10px;'+(ann.link?'cursor:pointer':'')+'"'+(ann.link?' onclick="Views.openExt(\''+esc(ann.link)+'\')"':'')+'><div style="display:flex;gap:8px;align-items:center"><span style="color:'+ac+'">'+ic('mega')+'</span><div style="flex:1;font-size:13px;line-height:1.7">'+esc(ann.text)+'</div>'+(ann.link?ic('chev').replace('<svg','<svg style="width:16px;color:var(--sub)"'):'')+'</div></div>';}
  var up=Server.updateAvailable();
  if(up&&up.url)h+='<div class="card" style="border-color:#2E6EB5;margin-bottom:10px;cursor:pointer" onclick="Views.openExt(\''+esc(up.url)+'\')"><div style="display:flex;gap:8px;align-items:center"><span style="color:#2E6EB5">'+ic('refresh')+'</span><div style="flex:1;font-size:13px">يتوفر تحديث جديد — اضغط للتحميل</div></div></div>';
  h+='<div class="balcard"><div class="lbl">رصيدك الحالي <button onclick="Views.toggle(\'hideBal\')">'+ic('eye')+'</button></div>'
    +'<div class="amt">'+(s.hideBal?'••••':fmt(tot))+' <small>'+esc(cur)+'</small></div>'
    +(pct===null?'':'<div class="gpill'+(pct<0?' down':'')+'">'+(pct<0?'↓':'↑')+' '+(pct<0?'':'+')+pct+'%</div><span style="font-size:11px;color:#B9CBE0;margin-right:8px">مقارنة بالشهر الماضي</span>')
    +'<svg class="bars" viewBox="0 0 110 90" fill="none"><path d="M12 78 L40 52 L62 62 L98 18" stroke="#7ED957" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="M98 18 L86 20 M98 18 L96 30" stroke="#7ED957" stroke-width="4" stroke-linecap="round" opacity=".85"/><rect x="10" y="58" width="12" height="26" rx="3" fill="#00C896" opacity=".55"/><rect x="30" y="48" width="12" height="36" rx="3" fill="#00C896" opacity=".7"/><rect x="50" y="38" width="12" height="46" rx="3" fill="#7ED957" opacity=".85"/><rect x="70" y="26" width="12" height="58" rx="3" fill="#00C896" opacity=".9"/></svg><img class="art" src="'+img('card_art')+'"></div>';
  function chip(sym,label){return '<button class="curchip'+(cur===sym?' on':'')+'" onclick="Views.setCur(\''+sym+'\')">'+label+'</button>';}
  h+='<div class="curchips"><span class="cl">'+ic('globe').replace('<svg','<svg style="width:16px"')+' العملة</span>'+chip('ج.م','ج.م')+chip('$','دولار')+chip('€','يورو')+'</div>';
  function tile(bg,fg,icn,label,fn){return '<button class="qtile" style="background:'+bg+'" onclick="'+fn+'"><span class="qi" style="color:'+fg+'">'+icL(icn)+'</span>'+label+'</button>';}
  h+='<div class="qtiles">'
    +tile('#E4F7EF','#00A87C','tup','الإيرادات',"Views.txFiltered('income')")
    +tile('#FDEBE3','#E8833A','tdn','المصروفات',"Views.txFiltered('expense')")
    +tile('#E3EEFA','#5B7DB1','tfile','الفواتير',"App.go('bills')")
    +tile('#E8F6EE','#00A87C','tchart','التقارير',"App.go('monthReport')")+'</div>';
  // expense summary donut (by category, per brand board)
  var dm=App.s.donutMonth||m,byCat={},expT=0,incT2=0;
  d.txs.forEach(function(t){if(t.type==='transfer'||t.date.slice(0,7)!==dm)return;var dl=Store.delta(t);if(dl>0)incT2+=t.amount;else{expT+=t.amount;byCat[t.cat||'']=(byCat[t.cat||'']||0)+t.amount;}});
  var cats=Object.keys(byCat).map(function(k){return {k:k,v:byCat[k]};}).sort(function(a,b){return b.v-a.v;});
  var cols=['#00C896','#0B2D5B','#3B82F6','#F59E0B'],items=[];
  cats.slice(0,3).forEach(function(c,i){var cc=Store.cat(c.k);items.push({n:cc?cc.name:'أخرى',v:c.v,c:cols[i]});});
  if(cats.length>3){var rv=0;cats.slice(3).forEach(function(c){rv+=c.v;});items.push({n:'أخرى',v:rv,c:cols[3]});}
  var dcPct=incT2>0?Math.round(expT/incT2*100):(expT>0?100:0);
  var mLabel=(dm===m)?'هذا الشهر':dm;
  h+='<div class="mcard"><div class="mh"><span class="mt">'+ic('chart')+' ملخص المصروفات</span><button class="lk mpill" onclick="Views.pickMonth()">'+mLabel+' '+ic('down').replace('<svg','<svg style="width:13px"')+'</button></div>';
  if(expT>0){
    var segs=[],leg='';
    items.forEach(function(it){segs.push({v:it.v/expT,c:it.c});leg+='<div class="lr"><span class="dot" style="background:'+it.c+'"></span>'+esc(it.n)+'<b style="margin-right:auto">'+Math.round(it.v/expT*100)+'%</b></div>';});
    h+='<div class="dwrap"><div class="legend">'+leg+'</div><div style="position:relative;flex:none">'+donutSvg(segs,110)
      +'<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><b style="font-size:20px">'+dcPct+'%</b><span style="font-size:10px;color:#94A3B8">من الدخل</span></div></div></div>';
  } else h+='<div class="empty" style="padding:18px">لا توجد مصروفات في هذا الشهر</div>';
  h+='</div>';
  // recent transactions
  var rec=d.txs.slice().sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);}).slice(0,4);
  h+='<div class="mcard"><div class="mh"><span class="mt">'+ic('clock')+' آخر المعاملات</span><button class="lk" onclick="Views.txFiltered(\'all\')">عرض الكل ←</button></div>';
  h+=rec.length?rec.map(Views.rtxRow).join(''):'<div class="empty" style="padding:20px">لا توجد معاملات بعد</div>';
  h+='</div></div>';
  return h;
};
Views.rtxRow=function(t){
  var c=Store.cat(t.cat),neg=Store.delta(t)<0,cur=Store.d.settings.currency;
  var em=t.type==='transfer'?'🔁':(c?c.emoji:'📦'),col=c?c.color:'#94A3B8';
  return '<button class="rtx" onclick="Sheets.txMenu(\''+t.id+'\')"><span class="ri" style="background:'+col+'1F">'+em+'</span><span class="rm"><span class="rt">'+esc(t.title||(c?c.name:''))+'</span><span class="rr" style="display:block">'+relTime(t)+'</span></span><span class="ra" style="color:'+(t.type==='transfer'?'#64748B':(neg?'#E5484D':'#00A87C'))+'">'+(neg?'\u2013 ':(t.type==='transfer'?'':'+ '))+fmt(t.amount)+' '+esc(cur)+'</span></button>';
};
Views.pickMonth=function(){
  var now=todayStr().slice(0,7),arr=[];
  for(var i=0;i<6;i++){var d2=new Date();d2.setDate(1);d2.setMonth(d2.getMonth()-i);var k=d2.getFullYear()+'-'+('0'+(d2.getMonth()+1)).slice(-2);arr.push({v:k,label:(k===now?'هذا الشهر':k),on:(App.s.donutMonth||now)===k});}
  Sheets.pickList('اختر الشهر',arr,function(v){App.s.donutMonth=v;App.render();},'بحث');
};
Views.setCur=function(sym){Store.d.settings.currency=sym;Store.save();App.keepScroll();App.render();};
Views.txFiltered=function(kind){
  App.s.txKind=kind;App.go('txKind');
};
Views.income=function(){App.s.txKind='income';return Views.txKind();};
Views.txKind=function(){
  var kind=App.s.txKind||'all';
  var txs=Store.d.txs.filter(function(t){return kind==='all'?true:t.type===kind;}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);});
  var title={all:'كل المعاملات',expense:'المصروفات',income:'الإيرادات'}[kind];
  return Views.head(title,{center:true,left:'<span style="width:40px;order:3"></span>'})+'<div class="screen"><div class="card">'+(txs.length?Views.txList(txs):'<div class="empty">لا توجد معاملات</div>')+'</div></div>';
};
Views.bills=function(){
  var txs=Store.d.txs.filter(function(t){return t.cat==='bills';}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);});
  var rec=Store.d.txs.filter(function(t){return t.recur&&t.type!=='transfer';});
  var h=Views.head('الفواتير',{center:true,left:'<span style="width:40px;order:3"></span>'})+'<div class="screen">';
  h+='<div class="sec">عمليات متكررة</div><div class="list">'+(rec.length?rec.map(function(t){var c=Store.cat(t.cat);return '<div class="li"><span class="ic" style="background:'+(c?c.color:'#999')+'22;font-size:19px">'+(c?c.emoji:'📦')+'</span><span class="m"><div class="tt">'+esc(t.title||'')+'</div><div class="st">تتكرر شهريًا من '+t.date+'</div></span><b>'+fmt(t.amount)+' '+esc(Store.d.settings.currency)+'</b></div>';}).join(''):'<div class="li"><span class="m st">لا توجد عمليات متكررة. فعّل "تتكرر شهريًا" عند إضافة عملية.</span></div>')+'</div>';
  h+='<div class="sec">مدفوعات الفواتير</div><div class="card">'+(txs.length?Views.txList(txs):'<div class="empty">لا توجد فواتير مسجلة. سجّل عملية بتصنيف "فواتير".</div>')+'</div></div>';
  return h;
};
Views.notifCenter=function(){
  var d=Store.d,rows='';
  var bc=(typeof Views.broadcast==='function')?Views.broadcast():null;
  if(bc)rows+='<div class="li"><span class="ic" style="background:#0F8A5F22;color:var(--g)">'+ic('mega')+'</span><span class="m"><div class="tt">رسالة من الإدارة</div><div class="st">'+esc(bc.text)+'</div></span></div>';
  var debts=false;
  if(d.people)d.people.forEach(function(p){var b=Debts.balance(p.id);if(b!==0){debts=true;rows+='<div class="li"><span class="m"><div class="tt">'+esc(p.name)+'</div><div class="st">'+(b>0?'له عليك':'لك عليه')+'</div></span><b class="'+(b>0?'red':'grn')+'">'+fmt(Math.abs(b))+' '+esc(d.settings.currency)+'</b></div>';}});
  Sheets.sheet('التنبيهات',rows?'<div class="list" style="margin:0 0 10px">'+rows+'</div>'+(debts?'<button class="btn sol" style="width:100%" onclick="Sheets.close();App.tab(\'reports\')">فتح الالتزامات</button>':''):'<div class="empty">لا توجد تنبيهات</div>');
};
Views.monthReport=function(){
  var d=Store.d,s=d.settings,m=todayStr().slice(0,7),inc=0,exp=0,byCat={};
  d.txs.forEach(function(t){if(t.type==='transfer'||t.date.slice(0,7)!==m)return;var dl=Store.delta(t);
    if(dl>0)inc+=t.amount;else{exp+=t.amount;byCat[t.cat]=(byCat[t.cat]||0)+t.amount;}});
  var sav=inc-exp,cur=s.currency;
  var cats=Object.keys(byCat).sort(function(a,b){return byCat[b]-byCat[a];});
  var h=Views.head('تقرير الشهر الحالي',{center:true,left:'<button class="ib" style="order:3;color:var(--navy)" onclick="Views.exportMonth()">'+ic('pdf')+'</button>'})+'<div class="screen">';
  h+='<div class="mcard" style="margin-top:10px"><div class="legend">'
    +'<div class="lr"><span class="dot" style="background:#00C896"></span>الدخل <b>+'+fmt(inc)+' '+esc(cur)+'</b></div>'
    +'<div class="lr"><span class="dot" style="background:#F59E0B"></span>المصروفات <b>\u2013'+fmt(exp)+' '+esc(cur)+'</b></div>'
    +'<div class="lr"><span class="dot" style="background:#3B82F6"></span>الادخار <b>'+fmt(sav)+' '+esc(cur)+'</b></div></div></div>';
  h+='<div class="sec">المصروفات حسب التصنيف</div><div class="mcard" style="margin-top:4px">';
  h+=cats.length?cats.map(function(k){var c=Store.cat(k),v=byCat[k],pc=exp?Math.round(v/exp*100):0;
    return '<div class="cbar"><span class="cn">'+(c?c.emoji+' '+esc(c.name):'أخرى')+'</span><span class="cb" style="width:'+Math.max(6,pc*1.6)+'px;background:'+(c?c.color:'#94A3B8')+'"></span><span class="cv">'+fmt(v)+' ('+pc+'%)</span></div>';}).join(''):'<div class="empty" style="padding:20px">لا توجد مصروفات هذا الشهر</div>';
  h+='</div></div>';
  return h;
};
Views.exportMonth=function(){
  var d=Store.d,m=todayStr().slice(0,7),rows=[];
  d.txs.filter(function(t){return t.date.slice(0,7)===m;}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);}).forEach(function(x){
    rows.push({t:x.date+' '+(x.title||'')+': '+(Store.delta(x)<0?'\u2013':'+')+fmt(x.amount)+' '+d.settings.currency,c:Store.delta(x)<0?'r':'g'});});
  var r=Store.pdfLines('تقرير شهر '+m,rows.length?rows:[{t:'لا توجد عمليات هذا الشهر',c:''}]);
  toast(r==='ok'?'حُفظ ملف PDF في مجلد التنزيلات':r);
};
Views.reports=function(){
  return '<div class="top"><h1>الالتزامات</h1></div><div class="screen"><div class="empty">لا توجد التزامات بعد</div></div>';
};
Views.more=function(){
  var a=Store.d.auth||{},name=a.name||'مستخدم',em=a.email||'',ph=a.phone||'';
  var pv=App.s.profView||(App.s.profView='grid'),showCard=App.s.profCard!==false;
  function segB(k,i){return '<button class="ib" style="'+(pv===k?'color:var(--g)':'')+'" onclick="App.s.profView=\''+k+'\';App.render()">'+ic(i)+'</button>';}
  var rows=[
    {sec:'حسابي وملفاتي',items:[
      {i:'tools',t:'إعدادات',fn:"App.go('settings')"},
      {i:'swap',t:'التحويلات',fn:'Views.transfersSheet()'}]},
    {sec:'بروفايلي',items:[
      {i:'user',t:'إظهار بطاقة البروفايل',tog:'profCard'}]},
    {sec:'المزيد',items:[
      {i:'pie',t:'تخصيص',fn:'Views.customize()',sub:'تحكم في شكل التطبيق: الوضع المظلم والعملة الافتراضية، وغيّر أيقونة ولون كل محفظة من صفحة تعديل المحفظة.'}]}
  ];
  var count=0;rows.forEach(function(r){count+=r.items.length;});
  var q=(App.s.profQ||'').trim();
  var h='<div class="top"><button class="ib" style="order:0" onclick="App.back()">'+ic('back')+'</button><h1 style="text-align:center;flex:1">بروفايلي</h1><button class="ib" style="order:3" onclick="Views.review();toast(\'تمت المراجعة\')">'+ic('refresh')+'</button></div><div class="screen">';
  if(showCard){
    h+='<div class="card" style="text-align:center"><div style="width:64px;height:64px;border-radius:50%;background:#5B2333;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:26px">'+esc(name[0]||'م')+'</div><div style="font-size:17px;margin-top:6px">'+esc(name)+'</div><div style="color:var(--sub);font-size:12px" dir="ltr">'+esc(em)+'</div>'+(ph?'<div style="margin-top:4px"><span dir="ltr" style="font-size:12px">+20'+esc(ph)+'</span> <span class="pill" style="font-size:11px;padding:2px 10px">مصري</span></div>':'')+'</div>';
    h+='<div style="padding:0 14px"><button class="pill" style="width:100%;justify-content:center;padding:10px;font-size:14px;background:var(--g);color:#fff" onclick="Views.myData()">'+ic('check').replace('<svg','<svg style="width:16px"')+' بياناتي</button><button class="li" style="border:0;justify-content:center;gap:8px" onclick="Views.signOut()">'+ic('out').replace('<svg','<svg style="width:18px"')+' تسجيل الخروج</button></div>';
  }
  h+='<div style="display:flex;gap:10px;padding:0 14px"><div class="card" style="flex:1;margin:0;text-align:center" onclick="Views.help()"><div style="color:var(--g)">'+ic('help').replace('<svg','<svg class="tile-i"')+'</div><div style="font-size:13px;margin-top:4px">المساعدة</div></div><div class="card" style="flex:1;margin:0;text-align:center" onclick="Views.help()"><div style="color:var(--g)">'+ic('user').replace('<svg','<svg class="tile-i"')+'</div><div style="font-size:13px;margin-top:4px">مساعد مصاري</div></div></div>';
  h+='<div class="toolbar" style="margin:10px 14px"><span class="sp" style="font-size:12px">عدد العناصر: '+count+'</span>'+segB('grid','grid')+segB('list','rows')+segB('search','search')+'</div>';
  if(pv==='search')h+='<div style="padding:0 14px"><input class="in" placeholder="بحث" value="'+esc(App.s.profQ||'')+'" oninput="App.s.profQ=this.value" onchange="App.render()"></div>';
  rows.forEach(function(r){
    var items=r.items.filter(function(it){return !q||it.t.indexOf(q)>-1;});
    if(!items.length)return;
    h+='<div class="card" style="margin:10px 14px;padding:10px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:14px">'+r.sec+'</b>'+ic('down').replace('<svg','<svg style="width:14px;color:var(--sub)"')+'</div>';
    items.forEach(function(it){
      if(it.tog){var on=App.s.profCard!==false;h+='<div class="li" style="padding:8px 4px"><span class="ic" style="background:var(--mint);color:var(--g)">'+ic(it.i)+'</span><span class="m"><div class="tt">'+it.t+'</div></span><div class="sw '+(on?'on':'')+'" onclick="App.s.profCard='+(on?'false':'true')+';App.render()"></div></div>';}
      else h+='<button class="li" style="padding:8px 4px" onclick="'+it.fn+'"><span class="ic" style="background:var(--mint);color:var(--g)">'+ic(it.i)+'</span><span class="m"><div class="tt">'+it.t+'</div>'+(it.sub?'<div class="st">'+it.sub+'</div>':'')+'</span><span class="ch">'+ic('chev').replace('<svg','<svg style="width:16px"')+'</span></button>';
    });
    h+='</div>';
  });
  return h+'</div>';
};
Views.myData=function(){
  var a=Store.d.auth||{};
  Views.form('بياناتي','<div class="fl"><label>الاسم</label><input class="in" id="x0" value="'+esc(a.name||'')+'"></div><div class="fl"><label>البريد الإلكتروني</label><input class="in" id="x1" dir="ltr" value="'+esc(a.email||'')+'"></div><div class="fl"><label>رقم الهاتف</label><div class="pwrap"><span class="cc">مصري +20</span><input class="in" id="x2" dir="ltr" inputmode="tel" value="'+esc(a.phone||'')+'"></div></div>','تعديل البيانات',function(){
    var em=$('x1').value.trim().toLowerCase();
    if(em&&!Auth.validEmail(em))return 'البريد الإلكتروني غير صالح';
    var e=Accounts.update(Accounts.currentId(),{name:$('x0').value.trim()||'مستخدم',email:em,phone:normPhone($('x2').value)});
    if(!e)toast('تم حفظ البيانات');return e;});
};
Views.transfersSheet=function(){
  var ts=Store.d.txs.filter(function(t){return t.type==='transfer';}).sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time);});
  Sheets.sheet('التحويلات',ts.length?ts.map(function(t){var f=Store.wallet(t.dir==='in'?t.otherId:t.walletId),tt=Store.wallet(t.dir==='in'?t.walletId:t.otherId);
    return '<div class="li"><span class="m"><div class="tt">'+esc(f?f.name:'؟')+' ← '+esc(tt?tt.name:'؟')+'</div><div class="st">'+t.date+' '+time12(t.time)+'</div></span><b>'+fmt(t.amount)+' ج.م</b></div>';}).join(''):'<div class="empty">لا توجد تحويلات</div>');
};
Views.customize=function(){
  var s=Store.d.settings;
  Sheets.sheet('تخصيص',(Server.flag('enable_dark_mode')?'<div class="li"><span class="m tt">الوضع المظلم</span><div class="sw '+(s.dark?'on':'')+'" onclick="Views.toggle(\'dark\');Sheets.close();Views.customize()"></div></div>':'')+'<button class="li" onclick="Views.fontSheet()"><span class="m tt">الخط</span><span>'+(Views.fontName(s.font||'device'))+'</span></button><button class="li" onclick="Sheets.close();Views.pickCurrency()"><span class="m tt">العملة الافتراضية</span><span>'+esc(s.currency)+'</span></button><button class="li" onclick="toast(\'العربية هي اللغة المتاحة حاليًا\')"><span class="m tt">اللغة</span><span>العربية</span></button>');
};
Views.FONTS=[{k:'device',n:'خط الموبايل',s:'الخط الافتراضي لنظام هاتفك',f:''},
{k:'cairo',n:'خط التطبيق · Cairo',s:'خط هوية مصاري الأساسي',f:'CairoApp'},
{k:'tajawal',n:'Tajawal · طجوة',f:'Tajawal'},{k:'almarai',n:'Almarai · المراعي',f:'Almarai'},
{k:'rubik',n:'Rubik · روبيك',f:'RubikF'},{k:'kufi',n:'Noto Kufi · الكوفي',f:'KufiF'},
{k:'messiri',n:'El Messiri · المسيري',f:'MessiriF'},{k:'changa',n:'Changa · تشانجا',f:'ChangaF'},
{k:'amiri',n:'Amiri · أميري',f:'AmiriF'},{k:'readex',n:'Readex Pro · ريدكس',f:'ReadexF'}];
Views.applyFont=function(k){var b=document.body;b.className=b.className.replace(/\bf-\w+/g,'').replace(/\s+/g,' ').trim();if(k&&k!=='device')b.classList.add('f-'+k);};
Views.fontName=function(k){var f=Views.FONTS.filter(function(o){return o.k===k;})[0];return f?f.n:'خط الموبايل';};
Views.fontSheet=function(){
  var cur=Store.d.settings.font||'device';
  var rows=Views.FONTS.map(function(o){var on=cur===o.k;return '<button class="li frow" style="'+(on?'border:2px solid var(--g);border-radius:14px;margin:4px 0;':'')+'" onclick="Views.setFont(\''+o.k+'\')"><span class="m"><div class="tt" style="font-size:17px;'+(o.f?'font-family:\''+o.f+'\',sans-serif;':'')+'">'+o.n+'</div>'+(o.s?'<div class="st">'+o.s+'</div>':'')+'</span>'+(on?ic('check').replace('<svg','<svg style="width:18px;color:var(--g)"'):'')+'</button>';}).join('');
  Sheets.sheet('الخط',rows);
};
Views.langSheet=function(){toast('العربية هي اللغة المتاحة حاليًا');};
Views.setFont=function(k){Store.d.settings.font=k;Store.save();Views.applyFont(k);Sheets.close();Views.customize();toast('تم تغيير الخط');};
Views.settings=function(){
  var s=Store.d.settings,a=Store.d.auth,am=Views.adminMode();
  function row(i,c,t,st,fn,right,dim){return '<button class="li"'+(dim?' style="opacity:.5"':'')+' onclick="'+fn+'"><span class="ic" style="background:'+c+'22;color:'+c+'">'+ic(i)+'</span><span class="m"><div class="tt">'+t+'</div>'+(st?'<div class="st">'+st+'</div>':'')+'</span>'+(right||'<span class="ch">'+ic('chev').replace('<svg','<svg style="width:18px"')+'</span>')+'</button>';}
  function tog(i,c,t,st,k){return row(i,c,t,st,"Views.toggle('"+k+"')",'<div class="sw '+(s[k]?'on':'')+'"></div>');}
  var h=Views.head('إعداداتي',{center:true})+'<div class="screen">';
  if(App.isGuest())h+='<div class="card" style="border-color:var(--g)"><b>وضع الضيف</b><div class="st" style="color:var(--sub);font-size:12px">أنت تستخدم بيانات ضيف منفصلة عن الحساب الرئيسي.</div></div>';
  h+='<div class="sec">التفصيلات</div><div class="list">'
    +row('user','#0F8A5F','بياناتي','تعديل البيانات الشخصية','Views.myData()')
    +row('globe','#0F8A5F','تغيير اللغة','العربية · Arabic','Views.langSheet()')
    +row('cash','#0F8A5F','العملة الافتراضية','EGP · ج.م','Views.pickCurrency()')
    +row('clock','#0F8A5F','المنطقة الزمنية','Africa/Cairo','Views.tzInfo()')
    +row('pie','#0F8A5F','إعدادات التفضيلات والمظهر','الخط، الوضع المظلم، الألوان الحركة وتفضيلات العرض','Views.customize()')
    +row('bell','#0F8A5F','الإشعارات','تنبيهات عند العمليات والديون','Views.notifSheet()')
    +row('grid','#0F8A5F','الويدجت','ملخصات آمنة تظهر على شاشة الهاتف الرئيسية',"toast('الويدجت غير متاح في هذا الإصدار')",null,1)
    +(Server.flag('enable_reports')?row('list','#0F8A5F','الالتزامات','إدارة الديون: لك وعليك وتسجيل الأقساط',"App.tab('reports')"):'')+row('tour','#0F8A5F','جولة إرشادية','إعادة شرح أهم أزرار التطبيق خطوة بخطوة','Views.tour(0)')+'</div>';
  h+='<div class="sec">الأمان</div><div class="list">'
    +tog('lock','#0F8A5F','حماية التطبيق برمز قفل','تفعيل رمز لحماية التطبيق على هذا الجهاز','lock')
    +tog('finger','#0F8A5F','الدخول بالقياسات الحيوية','تسجيل دخول سريع بالبصمة على هذا الجهاز','bio')
    +tog('lock','#0F8A5F','قفل التطبيق بالقياسات الحيوية','اطلب بصمة الوجه أو البصمة عند فتح التطبيق أو الرجوع إليه','bgLock')+'</div>';
  h+='<div class="sec">المزامنة والبيانات</div>'
    +'<div class="card" style="display:flex;align-items:center;gap:10px"><span class="ic" style="background:#0F8A5F22;color:var(--g)">'+ic('check')+'</span><span class="m" style="flex:1"><div class="tt" style="font-size:13px">آخر نسخة محلية: '+esc(s.lastSync||'لم تُحفظ بعد')+'</div></span><button class="pill" style="background:var(--g);color:#fff;border:0" onclick="Views.syncNow()">'+ic('refresh').replace('<svg','<svg style="width:14px;height:14px"')+' حفظ الآن</button></div>'
    +(Server.on()?(function(){var ln=Server.lastNet();var conn=ln&&ln.ok;var sub=conn?('متصل — آخر مزامنة ناجحة '+new Date(ln.at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})):(ln?'غير متصل — التطبيق يعمل محليًا بآخر نسخة محفوظة':'لم تتم مزامنة مع الخادم بعد');return '<div class="card" style="display:flex;align-items:center;gap:10px"><span class="ic" style="background:'+(conn?'#0F8A5F':'#B7791F')+'22;color:'+(conn?'var(--g)':'#B7791F')+'">'+ic('globe')+'</span><span class="m" style="flex:1"><div class="tt" style="font-size:13px">الاتصال بالخادم</div><div class="st">'+sub+'</div></span><button class="pill" style="background:var(--g);color:#fff;border:0" onclick="Views.pingServer()">'+ic('refresh').replace('<svg','<svg style="width:14px;height:14px"')+' تحقق</button></div>';})():'')
    +'<div class="list">'
    +row('refresh','#0F8A5F','مراجعة كاملة','فحص البيانات وإصلاح العمليات المفقودة','Views.review()')
    +row('tools','#0F8A5F','إصلاح بيانات هذا الجهاز','يعيد تحميل بيانات حسابك إذا ظهرت أرقام أو عناصر غير محدثة','Views.repair()')
    +(Server.flag('enable_export')?row('imp','#0F8A5F','تصدير واستيراد','نسخة احتياطية JSON وتصدير CSV واستيراد نسخة',"App.go('backup')")
    +row('exp','#0F8A5F','نسخ احتياطي','حفظ نسخة JSON كاملة في مجلد التنزيلات',"Views.doExport('json')"):'')
    +row('trash','#0F8A5F','سلة المهملات','استرجاع العناصر المحذوفة إلى مواضعها الأصلية',"App.go('trash')")
    +row('wipe','#C0392B','تصفير البيانات','حذف بيانات حسابك كليًا أو حسب الأقسام بعد تحقق آمن','Views.wipe()')+'</div>';
  h+='<div class="sec">الحساب</div>';
  // subscription state (trial / expiry / grace) from the server config
  var sub=Server.on()?Server.subscription():null;
  if(sub&&!App.isGuest()){
    var pn=Server.planName(sub.planId)||'المجانية';
    var expired=sub.expiresAt&&Date.parse(sub.expiresAt)<Date.now()&&!sub.inGrace;
    var st='',warn=sub.expiringSoon||sub.inGrace||expired;
    if(expired)st=Server.content('expired_message')||'انتهت صلاحية الباقة — جدد للمتابعة';
    else if(sub.isTrial)st='نسخة تجريبية'+(sub.daysLeft!=null?' — متبقٍ '+sub.daysLeft+' يوم':'');
    else if(sub.inGrace)st='فترة سماح'+(sub.graceDays!=null?' — '+sub.graceDays+' يوم':'');
    else if(sub.daysLeft!=null)st='متبقٍ '+sub.daysLeft+' يوم';
    h+='<div class="card" style="border-color:'+(warn?'#B7791F':'var(--g)')+'"><div style="display:flex;align-items:center;gap:8px"><span class="ic" style="background:#B7791F22;color:#B7791F">'+ic('cash')+'</span><div style="flex:1"><b style="font-size:13px">باقتك: '+esc(pn)+'</b>'+(st?'<div class="st" style="color:'+(warn?'#B7791F':'var(--sub)')+';font-size:12px;margin-top:2px">'+esc(st)+'</div>':'')+(sub.expiresAt?'<div class="st" style="font-size:11px;margin-top:2px">تنتهي في '+adate(Date.parse(sub.expiresAt))+'</div>':'')+'</div></div></div>';
  }
  h+='<div class="list">';
  if(App.isGuest())h+=row('out','#B7791F','تسجيل الدخول أو إنشاء حساب','الخروج من وضع الضيف (تبقى بيانات الضيف محفوظة)','App.exitGuest()');
  else h+=(am==='browser'?row('shield','#0B2D5B','لوحة المدير','فتح لوحة التحكم في المتصفح','Views.openAdminPanel()'):(am==='local'?row('shield','#0B2D5B','لوحة المدير','إدارة الحسابات والباقات والرسائل','Views.adminGate()'):''))
    +row('mail','#0F8A5F','البريد الإلكتروني',esc(a.email),'Views.changeEmail()')
    +row('cash','#0F8A5F','الباقة',(function(){var c=Accounts.current();if(!c)return '';var sub0=Server.subscription();var sn=Server.planName((sub0&&sub0.planId)||c.plan);if(sn)return esc(sn);var p=Accounts.planById(c.plan);return esc(p?p.name:'المجانية');})(),'Views.planSheet()')
    +row('key','#0F8A5F','كلمة السر','تغيير كلمة السر','Views.changePw()')
    +row('out','#B7791F','تسجيل الخروج','الخروج من الحساب على هذا الجهاز','Views.signOut()')
    +row('trash','#C0392B','حذف الحساب','إرسال طلب حذف آمن خلال 30 يوم','Views.delAccount()');
  if(Server.content('about')||Server.content('support_phone')||Server.content('support_email')||Server.content('terms_url')||Server.content('privacy_url'))h+=row('info','#0F8A5F','حول التطبيق','الدعم والشروط والخصوصية','Views.aboutSheet()');
  h+='</div>';
  return h+'<div style="text-align:center;color:var(--sub);font-size:12px;margin-top:16px">مصاري · الإصدار 2.9.2</div></div>';
};
Views.langSheet=function(){
  Sheets.pickList('تغيير اللغة',[{v:'ar',label:'العربية · Arabic',on:true},{v:'en',label:'English'},{v:'fr',label:'Français'},{v:'es',label:'Español'},{v:'de',label:'Deutsch'},{v:'tr',label:'Türkçe'}],function(v){if(v!=='ar')toast('العربية هي اللغة المتاحة حاليًا');},'بحث');
};
Views.tzInfo=function(){toast('يستخدم التطبيق توقيت جهازك: Africa/Cairo');};
Views.notifSheet=function(){
  var s=Store.d.settings;
  Sheets.sheet('الإشعارات','<div class="li"><span class="m"><div class="tt">تنبيه العمليات المتكررة</div><div class="st">إشعار عند إضافة عمليات متكررة مستحقة عند فتح التطبيق</div></span><div class="sw '+(s.notifDue!==false?'on':'')+'" onclick="Views.togNotif()"></div></div>');
};
Views.togNotif=function(){var s=Store.d.settings;s.notifDue=(s.notifDue===false);Store.save();Sheets.close();Views.notifSheet();};
Views.tour=function(i){
  var steps=[['أضف','plus','زر (+) في الأسفل يفتح إضافة عملية جديدة: دخل أو مصروف أو تحويل بين المحافظ.'],['المحافظ','wallet','تبويب المحافظ يعرض أرصدتك ومحافظك، واضغط أي محفظة لعرض عملياتها.'],['الالتزامات','list','تبويب الالتزامات يدير الديون: لك وعليك، مع تسجيل الأقساط.'],['المزيد','more','تبويب المزيد يصل بك إلى بروفايلك والإعدادات والنسخ الاحتياطي.']];
  i=i||0;var st=steps[i],last=(i+1>=steps.length);
  Sheets.sheet('جولة إرشادية','<div style="text-align:center;padding:8px 0"><div style="color:var(--g);margin-bottom:10px">'+ic(st[1]).replace('<svg','<svg style="width:34px;height:34px"')+'</div><div style="font-weight:600;font-size:16px;margin-bottom:6px">'+st[0]+'</div><div style="color:var(--sub);font-size:13px;line-height:1.7">'+st[2]+'</div><div style="color:var(--sub);font-size:12px;margin-top:10px">'+(i+1)+' / '+steps.length+'</div></div>','<button class="btn" onclick="Sheets.close()">تخطي</button><button class="btn sol" style="flex:2" onclick="'+(last?'Sheets.close()':'Sheets.close();Views.tour('+(i+1)+')')+'">'+(last?'تم':'التالي')+'</button>');
};
Views.repair=function(){Store.load();Store.save();App.keepScroll();App.render();toast('تم إصلاح بيانات هذا الجهاز');};
Views.syncNow=function(){
  var t=time12(nowTime());Store.d.settings.lastSync=t;Store.save();
  try{var rb=JSON.parse(localStorage.getItem(Store.key()+'.rb')||'[]');rb.unshift({t:Date.now(),d:Backup.json()});localStorage.setItem(Store.key()+'.rb',JSON.stringify(rb.slice(0,3)));}catch(e){}
  App.keepScroll();App.render();toast('تم حفظ نسخة محلية');
};
// manual server reachability check from settings: proves the connection state
// on the device instead of leaving the user guessing why plans look local.
Views.pingServer=function(){
  if(!Server.on()){toast('الخادم غير مهيأ في هذا الإصدار');return;}
  toast('جارٍ التحقق من الاتصال...');
  Server.boot().then(function(cfg){
    if(cfg)toast('متصل بالخادم — تم تحديث الإعدادات');
    else toast('لا يوجد اتصال بالخادم حاليًا — تحقق من الإنترنت');
    App.keepScroll();App.render();
  });
};
Views.toggle=function(k){
  var s=Store.d.settings;
  if(k==='bio'&&!s.bio){
    if(!(window.Android&&Android.canBio&&Android.canBio())){toast('البصمة غير متاحة على هذا الجهاز');return;}
    window.onBio=function(ok){if(ok){s.bio=true;Store.save();App.keepScroll();App.render();}else toast('لم يتم التحقق من البصمة');};Android.bio();return;
  }
  s[k]=!s[k];Store.save();if(k==='dark')document.body.classList.toggle('dark',s.dark);App.keepScroll();App.render();
};
Views.pickCurrency=function(){
  var cur=Store.d.settings.currency;
  Sheets.pickList('العملة الافتراضية',['ج.م','$','€','ر.س','د.إ','د.ك'].map(function(c){return {v:c,label:c,on:c===cur};}),function(v){Store.d.settings.currency=v;Store.save();App.render();},'بحث');
};
Views.review=function(){
  var bad=0;Store.d.txs=Store.d.txs.filter(function(t){if(!Store.wallet(t.walletId)){bad++;return false;}return true;});
  Store.d.settings.lastReview=time12(nowTime());Store.save();App.keepScroll();App.render();toast(bad?'تم إصلاح '+bad+' عملية':'البيانات سليمة');
};
Views.form=function(title,fields,okLabel,fn){
  Sheets._fn=fn;
  Sheets.sheet(title,fields+'<div class="err" id="ferr"></div>','<button class="btn" onclick="Sheets.close()">إلغاء</button><button class="btn sol" style="flex:2" onclick="Sheets._run()">'+okLabel+'</button>');
};
Sheets._run=function(){var e=this._fn();if(e){$('ferr').textContent=e;return;}this.close();};
function pwf(id,l){return '<div class="fl"><label>'+l+'</label><input class="in" id="'+id+'" type="password" dir="ltr"></div>';}
Views.changeEmail=function(){Views.form('تغيير البريد الإلكتروني','<div class="fl"><label>البريد الجديد</label><input class="in" id="x1" type="email" dir="ltr"></div>'+pwf('x2','كلمة السر الحالية'),'حفظ',function(){var e=Auth.changeEmail($('x1').value,$('x2').value);if(!e)toast('تم تغيير البريد');return e;});};
Views.changePw=function(){Views.form('تغيير كلمة السر',pwf('x1','كلمة السر الحالية')+pwf('x2','كلمة السر الجديدة')+pwf('x3','تأكيد كلمة السر الجديدة'),'حفظ',function(){var cur=$('x1').value,nw=$('x2').value;var e=Auth.changePw(cur,nw,$('x3').value);if(!e){toast('تم تغيير كلمة السر');if(Server.on()&&Server.token()){Server.changePw(cur,nw).then(function(r){if(r.ok&&r.data&&r.data.token)Server.setToken(r.data.token);else if(!r.off)toast('تغيّرت محليًا — لم تُزامَن مع الخادم');});}}return e;});};
Views.signOut=function(){
  if(App.isGuest()){App.exitGuest();return;}
  Sheets.sheet('تسجيل الخروج','<div style="text-align:center;padding:6px 0"><div style="color:#B7791F;margin-bottom:10px">'+ic('out').replace('<svg','<svg style="width:34px;height:34px"')+'</div><div style="color:var(--sub);font-size:13px;line-height:1.7">سيتم تسجيل خروجك من هذا الجهاز. ستحتاج لإعادة تسجيل الدخول لاستخدام التطبيق.</div></div><button class="btn sol" style="width:100%;background:#B7791F;margin-bottom:8px" onclick="Sheets.close();Auth.signOut();App.s.stack=[];App.render()">تسجيل الخروج</button><button class="btn" style="width:100%" onclick="Sheets.close()">إلغاء</button>');
};
Views.delAccount=function(){
  Sheets.sheet('حذف الحساب','<div style="text-align:center;padding:6px 0"><div style="color:var(--red);margin-bottom:10px">'+ic('trash').replace('<svg','<svg style="width:34px;height:34px"')+'</div><div style="color:var(--sub);font-size:13px;line-height:1.7">سيتم إرسال طلب حذف الحساب وتسجيل خروجك تلقائيًا. سيتم إبقاء بيانات الدخول خلال 30 يومًا، ويمكنك إلغاء الطلب قبل هذه المدة بتسجيل الدخول مرة أخرى.</div></div><button class="btn sol" style="width:100%;background:var(--red);margin-bottom:8px" onclick="Views.doDelAccount()">إرسال طلب الحذف</button><button class="btn" style="width:100%" onclick="Sheets.close()">رجوع</button>');
};
Views.doDelAccount=function(){
  var c=Accounts.current();if(!c){Sheets.close();return;}
  if(c.role==='owner'){Sheets.close();toast('لا يمكن حذف حساب المالك من داخل التطبيق');return;}
  c.delReq=Date.now();Accounts.save();
  Accounts.signOut();Store.d.signedIn=false;
  Sheets.close();App.s.stack=[];App.render();toast('تم إرسال طلب حذف الحساب');
};
Views.wipe=function(){Views.form('تصفير البيانات','<div style="color:var(--sub);line-height:1.6">سيتم حفظ نسخة احتياطية في مجلد التنزيلات أولًا، ثم حذف كل المحافظ والعمليات. الحساب يبقى.</div>'+pwf('x1','كلمة السر للتأكيد'),'تصفير',function(){
  if(!Auth.check($('x1').value))return 'كلمة السر غير صحيحة';
  var r=Backup.save('masary-before-wipe-'+todayStr()+'.json',Backup.json(),'application/json');
  Store.d.wallets=[{id:uid(),name:'محفظتي',desc:'',icon:'w1_house',color:'#0F8A5F',isDefault:true,opening:0,baseInc:0,baseExp:0,archived:false}];Store.d.settings.defaultWallet=Store.d.wallets[0].id;Store.d.txs=[];Store.d.people=[];Store.d.debts=[];Store.d.trash=[];Store.save();App.s.stack=[];toast('تم التصفير وحُفظت نسخة قبل ذلك');return null;});};
Views.backup=function(){
  function row(i,c,t,s,fn){return '<button class="li" onclick="'+fn+'"><span class="ic" style="background:'+c+'22;color:'+c+'">'+ic(i)+'</span><span class="m"><div class="tt">'+t+'</div><div class="st">'+s+'</div></span></button>';}
  var rb=[];try{rb=JSON.parse(localStorage.getItem(Store.key()+'.rb')||'[]');}catch(e){}
  return Views.head('تصدير واستيراد',{center:true,left:'<span style="width:40px;order:3"></span>'})+'<div class="screen"><div class="sec">تصدير</div><div class="list">'+row('exp','#0F8A5F','نسخة احتياطية JSON','كل المحافظ والعمليات والمرفقات',"Views.doExport('json')")+row('exp','#2E6EB5','تصدير CSV','جدول العمليات لفتحه في Excel',"Views.doExport('csv')")+'</div><div class="sec">استيراد</div><div class="list">'+row('imp','#B7791F','استيراد من ملف نسخة احتياطية','يستبدل البيانات الحالية بمحتوى الملف','Views.doImport()')+row('refresh','#6B4FA0','استعادة آخر نسخة تلقائية',rb.length?'آخر نسخة: '+new Date(rb[0].t).toLocaleString('ar-EG'):'لا توجد نسخة بعد','Views.restoreRolling()')+'</div></div>';
};
Views.doExport=function(k){
  var r=k==='json'?Backup.save('masary-backup-'+todayStr()+'.json',Backup.json(),'application/json'):Backup.save('masary-transactions-'+todayStr()+'.csv',Backup.csv(),'text/csv');
  toast(r&&r!=='ok'?r:'تم الحفظ في مجلد التنزيلات');
};
Views.doImport=function(){
  var i=$('import-file');i.accept='application/json,.json';
  i.onchange=function(){var f=i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){
    Sheets.confirm('استبدال البيانات؟','سيتم استبدال المحافظ والعمليات الحالية بمحتوى الملف.','استيراد',function(){var e=Backup.restore(r.result);if(e)toast(e);else{toast('تم الاستيراد');App.s.stack=[];App.render();}});};r.readAsText(f);i.value='';};
  i.click();
};
Views.restoreRolling=function(){
  var rb=[];try{rb=JSON.parse(localStorage.getItem(Store.key()+'.rb')||'[]');}catch(e){}if(!rb.length){toast('لا توجد نسخة');return;}
  Sheets.confirm('استعادة النسخة التلقائية؟','سيتم استبدال البيانات الحالية بآخر نسخة محفوظة تلقائيًا.','استعادة',function(){var o=JSON.parse(rb[0].d);o.app='masarif';var e=Backup.restore(JSON.stringify(o));toast(e||'تمت الاستعادة');App.render();});
};
Views.trash=function(){
  var tr=Store.d.trash.slice().reverse();
  var rows=tr.map(function(x){var n=x.kind==='wallet'?'محفظة: '+esc(x.wallet.name):'عملية: '+esc(x.txs[0].title||'');
    return '<div class="li"><span class="m"><div class="tt">'+n+'</div><div class="st">'+new Date(x.at).toLocaleString('ar-EG')+'</div></span><button class="pill" onclick="Views.restoreTrash(\''+x.id+'\')">استرجاع</button></div>';}).join('');
  return Views.head('سلة المهملات',{center:true,left:'<span style="width:40px;order:3"></span>'})+'<div class="screen">'+(rows?'<div class="list">'+rows+'</div><button class="btn" style="margin:16px 18px;width:calc(100% - 36px);color:var(--red)" onclick="Views.emptyTrash()">تفريغ السلة</button>':'<div class="empty">السلة فارغة</div>')+'</div>';
};
Views.restoreTrash=function(id){
  var d=Store.d,x=d.trash.filter(function(t){return t.id===id;})[0];if(!x)return;
  if(x.kind==='wallet'){d.wallets.push(x.wallet);}
  x.txs.forEach(function(t){d.txs.push(t);});
  d.trash=d.trash.filter(function(t){return t.id!==id;});Store.save();App.render();toast('تم الاسترجاع');
};
Views.emptyTrash=function(){Sheets.confirm('تفريغ السلة؟','سيتم حذف العناصر نهائيًا.','تفريغ',function(){Store.d.trash=[];Store.save();App.render();},true);};
// More tab: 'more' view reached via App.tab; back button on settings returns here
Views.signin2=null;
