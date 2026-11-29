// UI part 2: sheets (add transaction, pickers, dialogs)
var Sheets={
  f:null,
  root:function(){return $('sheet-root');},
  close:function(){this.root().innerHTML='';this.f=null;App.render();},
  open:function(html){this.root().innerHTML='<div class="ov" onclick="if(event.target===this)Sheets.tryClose()">'+html+'</div>';},
  tryClose:function(){if(this.f&&this.f.dirty)this.exitConfirm();else this.close();},
  confirm:function(title,msg,okLabel,fn,danger){
    Sheets._cb=fn;
    var o=document.createElement('div');o.className='ov';o.style.cssText='align-items:center;justify-content:center;z-index:40';
    o.innerHTML='<div class="card" style="margin:24px;padding:20px;width:100%"><div style="font-size:20px;font-weight:600;margin-bottom:8px">'+title+'</div><div style="color:var(--sub);line-height:1.6;margin-bottom:16px">'+msg+'</div><button class="btn sol" style="width:100%;background:'+(danger?'var(--red)':'#B7791F')+';margin-bottom:8px" id="cfok">'+okLabel+'</button><button class="btn" style="width:100%" id="cfno">متابعة</button></div>';
    document.body.appendChild(o);
    $('cfok').onclick=function(){o.remove();fn();};$('cfno').onclick=function(){o.remove();};
  },
  exitConfirm:function(){this.confirm('الخروج دون حفظ؟','لم تُحفظ هذه العملية بعد. إذا خرجت الآن سيضيع ما كتبته.','خروج دون حفظ',function(){Sheets.close();});},
  sheet:function(title,body,bar){
    this.open('<div class="sh"><div class="hd"><button class="ib" onclick="Sheets.tryClose()">'+ic('help')+'</button><span>'+title+'</span><span style="width:40px"></span></div><div class="body">'+body+'</div>'+(bar?'<div class="bar">'+bar+'</div>':'')+'</div>');
  },
  // ---- add / edit transaction ----
  addTx:function(editId,walletId){
    var d=Store.d,t=editId?d.txs.filter(function(x){return x.id===editId;})[0]:null;
    this.f=t?{type:t.type,amount:String(t.amount),cat:t.cat,date:t.date,time:t.time,walletId:(t.type==='transfer'&&t.dir==='in')?t.otherId:t.walletId,toId:t.type==='transfer'?(t.dir==='in'?t.walletId:t.otherId):'',title:t.title||'',desc:t.desc||'',method:t.method||'',fee:!!t.fee,notes:t.notes||'',tags:(t.tags||[]).slice(),attach:t.attach||null,recur:!!t.recur,editId:editId,more:false,other:true,dirty:false}
      :{type:'expense',amount:'',cat:'',date:todayStr(),time:nowTime(),walletId:walletId||d.settings.defaultWallet||d.wallets[0].id,toId:'',title:'',desc:'',method:'',fee:false,notes:'',tags:[],attach:null,recur:false,editId:null,more:false,other:false,dirty:false};
    this.drawTx();
  },
  drawTx:function(){
    var f=this.f,d=Store.d,w=Store.wallet(f.walletId),to=Store.wallet(f.toId),tr=f.type==='transfer';
    var types=[['expense','مصروف','🛒'],['income','دخل','💰'],['transfer','تحويل','🔁']],more=[['deposit','إيداع','⬆️'],['withdraw','سحب','⬇️'],['adjust','تسوية','⚖️']];
    function chip(a){return '<button class="chip '+(f.type===a[0]?'on '+(a[0]==='income'?'inc':(a[0]==='transfer'?'tr':'')):'')+'" onclick="Sheets.setType(\''+a[0]+'\')">'+a[2]+' '+a[1]+'</button>';}
    var c=Store.cat(f.cat);
    function wsel(lbl,wl,fn){return '<div class="fl"><label>'+lbl+'</label><button class="in" style="text-align:right;display:flex;justify-content:space-between;align-items:center" onclick="Sheets.pickWallet(\''+fn+'\')"><span>'+(wl?'<b>'+esc(wl.name)+'</b><div style="font-size:12px;color:var(--sub)">الرصيد الحالي: '+fmt(Store.balance(wl))+' ج.م</div>':'<span style="color:var(--sub)">–</span>')+'</span>'+ic('down')+'</button></div>';}
    var h='<div class="fl"><label>النوع</label><div class="chips">'+types.map(chip).join('')+'</div>'+(f.more?'<div class="chips" style="margin-top:8px">'+more.map(chip).join('')+'</div>':'')+'<button class="link" style="margin:4px 0 0" onclick="Sheets.f.more=!Sheets.f.more;Sheets.drawTx()">'+(f.more?'إخفاء ^':'عرض المزيد ⌄')+'</button></div>';
    h+='<div style="font-weight:600;margin-top:14px;font-size:17px">تفاصيل العملية</div>';
    h+='<div class="fl"><label>المبلغ *</label><div style="position:relative"><input class="in" id="f_amt" inputmode="decimal" placeholder="0.00" value="'+esc(f.amount)+'" oninput="Sheets.set(\'amount\',this.value)" style="padding-left:50px"><button class="ib" style="position:absolute;left:4px;top:4px;font-weight:600" onclick="Sheets.flip()">±</button></div></div>';
    if(!tr)h+='<div class="fl"><label>التصنيف</label><button class="in" style="text-align:right;display:flex;justify-content:space-between" onclick="Sheets.pickCat()"><span>'+(c?c.emoji+' '+esc(c.name):'بدون تصنيف')+'</span>'+ic('down')+'</button></div>';
    h+='<div class="fl"><label>التاريخ *</label><input class="in" type="date" value="'+f.date+'" onchange="Sheets.set(\'date\',this.value)"></div>';
    h+='<div class="fl"><label>الوقت *</label><input class="in" type="time" value="'+f.time+'" onchange="Sheets.set(\'time\',this.value)"></div>';
    h+=wsel(tr?'من المحفظة *':'المحفظة *',w,'walletId');
    if(tr){h+=wsel('تحويل إلى محفظة *',to,'toId');
      if(w&&to){var a=+f.amount||0;h+='<div class="card" style="margin:12px 0"><b>معاينة التحويل</b><div style="color:var(--sub);font-size:12px">سيُخصم المبلغ من المحفظة الأولى ويُضاف إلى الثانية.</div>'+
        [[w,-a,'من المحفظة'],[to,a,'إلى المحفظة']].map(function(x){var b=Store.balance(x[0]);return '<div style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-top:8px"><div style="color:'+(x[1]<0?'var(--red)':'var(--g)')+';font-size:12px">'+x[2]+'</div><b>'+esc(x[0].name)+'</b><div style="font-size:12px;color:var(--sub)">الرصيد الحالي '+fmt(b)+' ج.م<br>بعد التحويل '+fmt(b+x[1])+' ج.م</div></div>';}).join('')+'</div>';}}
    h+='<div class="fl"><label>العنوان</label><input class="in" placeholder="مثال: عشاء عمل" value="'+esc(f.title)+'" oninput="Sheets.set(\'title\',this.value)"></div>';
    h+='<div class="fl"><label>الوصف</label><textarea class="in" rows="2" placeholder="وصف اختياري" oninput="Sheets.set(\'desc\',this.value)">'+esc(f.desc)+'</textarea></div>';
    h+='<div class="card" style="margin:12px 0;display:flex;gap:10px;align-items:center"><div style="flex:1"><b>تفعيل عملية متكررة</b><div style="font-size:12px;color:var(--sub)">'+(tr?'التكرار متاح لعمليات المحفظة فقط وليس التحويلات.':'سيتم إنشاء عملية جديدة تلقائيًا في هذه المحفظة عند حلول الموعد.')+'</div></div><div class="sw '+(f.recur&&!tr?'on':'')+'" onclick="'+(tr?'':'Sheets.f.recur=!Sheets.f.recur;Sheets.f.dirty=true;Sheets.drawTx()')+'"></div></div>';
    h+='<button class="li" style="border:0;padding:8px 0" onclick="Sheets.f.other=!Sheets.f.other;Sheets.drawTx()"><span class="m"><b>تفاصيل أخرى</b></span><span style="color:var(--sub);font-size:12px">'+(f.other?'إخفاء':'عرض')+'</span></button>';
    if(f.other){
      h+='<div style="font-weight:600;font-size:15px;margin-top:6px">تفاصيل اختيارية</div>';
      h+='<div class="fl"><label>طريقة الدفع</label><button class="in" style="text-align:right;display:flex;justify-content:space-between" onclick="Sheets.pickMethod()"><span>'+(f.method||'–')+'</span>'+ic('down')+'</button></div>';
      h+='<div class="card" style="margin:12px 0;display:flex;gap:10px;align-items:center"><div style="flex:1"><b>هل تتضمن المعاملة رسومًا منفصلة؟</b><div style="font-size:12px;color:var(--sub)">تُخصم الرسوم من نفس المحفظة وبعملة المعاملة.</div></div><div class="sw '+(f.fee?'on':'')+'" onclick="Sheets.f.fee=!Sheets.f.fee;Sheets.f.dirty=true;Sheets.drawTx()"></div></div>';
      h+='<div class="fl"><label>ملاحظات</label><textarea class="in" rows="3" placeholder="ملاحظات إضافية" oninput="Sheets.set(\'notes\',this.value)">'+esc(f.notes)+'</textarea></div>';
      h+='<div class="fl"><label>الوسوم</label><div style="display:flex;gap:8px"><button class="ib" style="background:var(--g);color:#fff;border-radius:50%" onclick="Sheets.addTag()">'+ic('plus')+'</button><input class="in" id="f_tag" placeholder="اكتب وسمًا مثل عمل أو شخصي ثم اضغط +" onkeydown="if(event.key===\'Enter\')Sheets.addTag()"></div><div class="chips" style="margin-top:8px">'+f.tags.map(function(x,i){return '<span class="chip" onclick="Sheets.f.tags.splice('+i+',1);Sheets.drawTx()">#'+esc(x)+' ✕</span>';}).join('')+'</div></div>';
      h+='<div class="fl"><label>مرفق</label><button class="in" style="text-align:right;display:flex;gap:10px;align-items:center" onclick="Sheets.pickFile()"><span style="flex:1">'+(f.attach?'📎 '+esc(f.attach.name)+' (اضغط للتغيير)':'اضغط لاختيار مستند أو صورة')+'</span>'+ic('clip')+'</button></div>';
    }
    this.sheet(f.editId?'تعديل عملية':'إضافة عملية',h,'<button class="btn" onclick="Sheets.tryClose()">إلغاء</button><button class="btn sol" style="background:var(--g);flex:2" onclick="Sheets.saveTx()">حفظ العملية '+ic('check')+'</button>');
  },
  set:function(k,v){this.f[k]=v;this.f.dirty=true;},
  setType:function(t){this.f.type=t;this.f.dirty=true;this.drawTx();},
  flip:function(){var a=this.f.amount||'';this.f.amount=a[0]==='-'?a.slice(1):'-'+a;this.f.dirty=true;this.drawTx();},
  addTag:function(){var i=$('f_tag'),v=i.value.trim().replace(/^#/,'');if(v&&this.f.tags.indexOf(v)<0)this.f.tags.push(v);this.f.dirty=true;this.drawTx();},
  pickFile:function(){
    var i=$('import-file');i.accept='image/*,application/pdf,.doc,.docx';
    i.onchange=function(){var file=i.files[0];if(!file)return;if(file.size>1500000){toast('الملف كبير (الحد 1.5 ميجا)');return;}
      var r=new FileReader();r.onload=function(){Sheets.f.attach={name:file.name,type:file.type,data:r.result};Sheets.f.dirty=true;Sheets.drawTx();};r.readAsDataURL(file);i.value='';};
    i.click();
  },
  pickList:function(title,rows,onpick,searchPh){
    var o=document.createElement('div');o.className='ov';o.style.zIndex=30;
    o.innerHTML='<div class="sh" style="max-height:80%"><div style="width:40px;height:4px;background:var(--line);border-radius:2px;margin:8px auto"></div><div class="hd" style="padding-top:4px">'+title+'</div><div style="padding:0 16px"><input class="in" id="pk_q" placeholder="'+searchPh+'"></div><div class="body" id="pk_l"></div></div>';
    document.body.appendChild(o);
    function draw(){var q=$('pk_q').value.trim();$('pk_l').innerHTML=rows.filter(function(r){return !q||r.label.indexOf(q)>-1;}).map(function(r,i){return '<div class="card" data-i="'+rows.indexOf(r)+'" style="margin:8px 0;padding:12px;'+(r.on?'border:2px solid var(--g)':'')+'"><b>'+r.label+'</b>'+(r.sub?'<div style="font-size:12px;color:var(--sub)">'+r.sub+'</div>':'')+'</div>';}).join('');
      Array.prototype.forEach.call($('pk_l').children,function(el){el.onclick=function(){o.remove();onpick(rows[+el.getAttribute('data-i')].v);};});}
    o.onclick=function(e){if(e.target===o)o.remove();};$('pk_q').oninput=draw;draw();
  },
  pickWallet:function(field){
    var f=this.f,rows=Store.d.wallets.filter(function(w){return !w.archived&&(field!=='toId'||w.id!==f.walletId)&&(field!=='walletId'||true);}).map(function(w){return {v:w.id,label:esc(w.name),sub:'الرصيد الحالي<br><b style="color:var(--tx)">'+fmt(Store.balance(w))+' ج.م</b>',on:f[field]===w.id};});
    this.pickList('تحويل إلى محفظة'.replace('تحويل إلى محفظة',field==='toId'?'تحويل إلى محفظة':'المحفظة'),rows,function(v){f[field]=v;if(field==='walletId'&&f.toId===v)f.toId='';f.dirty=true;Sheets.drawTx();},'ابحث باسم المحفظة أو العملة');
  },
  pickMethod:function(){var f=this.f;this.pickList('طريقة الدفع',['–','كاش','بطاقة','تحويل بنكي','محفظة إلكترونية','أخرى'].map(function(m){return {v:m==='–'?'':m,label:m,on:(f.method||'–')===m};}),function(v){f.method=v;f.dirty=true;Sheets.drawTx();},'بحث');},
  pickCat:function(){var f=this.f,rows=[{v:'',label:'بدون تصنيف',on:!f.cat}].concat(Store.d.categories.map(function(c){return {v:c.id,label:c.emoji+' '+esc(c.name),on:f.cat===c.id};}));
    this.pickList('التصنيف',rows,function(v){f.cat=v;f.dirty=true;Sheets.drawTx();},'بحث');},
  saveTx:function(){
    var f=this.f,amt=parseFloat(f.amount);
    if(!amt||isNaN(amt)){toast('أدخل المبلغ');return;}
    if(!f.walletId){toast('اختر المحفظة');return;}
    if(!f.editId&&Server.limitHit('tx')){Views.limitSheet('tx');return;}
    var d=Store.d,base={title:f.title.trim(),desc:f.desc,date:f.date,time:f.time,cat:f.cat,method:f.method,fee:f.fee,notes:f.notes,tags:f.tags,attach:f.attach,recur:f.recur};
    if(f.editId){var old=d.txs.filter(function(x){return x.id===f.editId;})[0];d.txs=d.txs.filter(function(x){return x.id!==f.editId&&!(old&&old.linkId&&x.linkId===old.linkId);});}
    var neg=amt<0;amt=Math.abs(amt);
    if(f.type==='transfer'){
      if(!f.toId){toast('اختر المحفظة المحوَّل إليها');return;}
      var lid=uid(),tt=base.title||'تحويلات بين المحافظ';
      d.txs.push(Object.assign({},base,{id:uid(),type:'transfer',dir:'out',walletId:f.walletId,otherId:f.toId,linkId:lid,amount:amt,title:tt,cat:'transfer'}));
      d.txs.push(Object.assign({},base,{id:uid(),type:'transfer',dir:'in',walletId:f.toId,otherId:f.walletId,linkId:lid,amount:amt,title:tt,cat:'transfer'}));
    }else d.txs.push(Object.assign({},base,{id:f.editId||uid(),walletId:f.walletId,type:f.type,amount:(f.type==='adjust'&&neg)?-amt:amt}));
    if(f.fee&&f.type!=='transfer'){/* fee flag kept on the entry */}
    Store.save();this.f=null;this.root().innerHTML='';App.render();toast('تم حفظ العملية');
  },
  txMenu:function(id){
    var t=Store.d.txs.filter(function(x){return x.id===id;})[0];
    this.open('<div class="sh"><div class="hd">'+esc(t.title||'عملية')+'</div><div class="body"><button class="li" onclick="Sheets.root().innerHTML=\'\';Sheets.addTx(\''+id+'\')"><span class="ic" style="background:var(--mint);color:var(--g)">'+ic('edit')+'</span><span class="m tt">تعديل</span></button>'+(t.attach?'<button class="li" onclick="Sheets.viewAttach(\''+id+'\')"><span class="ic" style="background:var(--mint);color:var(--g)">'+ic('clip')+'</span><span class="m tt">عرض المرفق</span></button>':'')+'<button class="li" onclick="Sheets.delTx(\''+id+'\')"><span class="ic" style="background:var(--redbg);color:var(--red)">'+ic('trash')+'</span><span class="m tt" style="color:var(--red)">حذف</span></button></div></div>');
  },
  viewAttach:function(id){var t=Store.d.txs.filter(function(x){return x.id===id;})[0];
    this.open('<div class="sh"><div class="hd">'+esc(t.attach.name)+'</div><div class="body">'+(/^data:image/.test(t.attach.data)?'<img style="width:100%" src="'+t.attach.data+'">':'<a class="btn" href="'+t.attach.data+'" download="'+esc(t.attach.name)+'">حفظ الملف</a>')+'</div></div>');},
  delTx:function(id){
    var d=Store.d,t=d.txs.filter(function(x){return x.id===id;})[0],rm=t.linkId?d.txs.filter(function(x){return x.linkId===t.linkId;}):[t];
    d.trash.push({id:uid(),kind:'tx',at:Date.now(),txs:rm});
    var ids=rm.map(function(x){return x.id;});d.txs=d.txs.filter(function(x){return ids.indexOf(x.id)<0;});
    Store.save();this.root().innerHTML='';App.render();toast('نُقلت إلى سلة المهملات');
  },
  filter:function(){
    var cur=App.s.filter;
    this.open('<div class="sh"><div class="hd">حسب النوع</div><div class="body">'+[['all','الكل'],['income','دخل'],['expense','مصروف'],['transfer','تحويل']].map(function(x){return '<button class="li card" style="margin:6px 0;'+(cur===x[0]?'background:var(--mint);color:var(--gd)':'')+'" onclick="App.s.filter=\''+x[0]+'\';Sheets.root().innerHTML=\'\';App.render()"><span class="m tt">'+x[1]+'</span>'+(cur===x[0]?ic('check'):'')+'</button>';}).join('')+'</div></div>');
  },
  search:function(){
    this.open('<div class="sh"><div class="hd">بحث</div><div class="body"><input class="in" id="sq" value="'+esc(App.s.q)+'" placeholder="اسم أو وسم" oninput="App.s.q=this.value"><button class="btn sol" style="width:100%;margin-top:12px" onclick="Sheets.root().innerHTML=\'\';App.render()">بحث</button><button class="link" onclick="App.s.q=\'\';Sheets.root().innerHTML=\'\';App.render()">مسح</button></div></div>');
  },
  walletForm:function(id){
    var w=id?Store.wallet(id):{name:'',desc:'',opening:0,icon:'🏠',color:'#0F8A5F',currency:Store.d.settings.currency,isDefault:false,hasData:true,showInTotal:true,multiCurrency:false};
    this.wf={id:id,w:JSON.parse(JSON.stringify(w))};
    this.drawWf();
  },
  WF_ICONS:['🏠','💳','🧾','💵','👜','👝','📊','📱','🎁','✈️','🛒','🚗','💰','🏦','⚽','🎓'],
  WF_COLORS:['#E91E63','#F44336','#FF9800','#9C27B0','#2196F3','#0F8A5F','#7B1FA2','#00BCD4','#FF5722','#4CAF50','#607D8B','#3F51B5'],
  drawWf:function(){
    var w=this.wf.w,id=this.wf.id;
    function tog(key,title,sub){return '<div class="card" style="margin:8px 0;display:flex;gap:10px;align-items:center"><div style="flex:1"><b>'+title+'</b><div style="font-size:11px;color:var(--sub);margin-top:2px">'+sub+'</div></div><div class="sw '+(w[key]?'on':'')+'" onclick="Sheets.readWf();Sheets.wf.w.'+key+'=!Sheets.wf.w.'+key+';Sheets.drawWf()"></div></div>';}
    var h='<div class="card" style="margin:10px 0"><div class="sec" style="padding:4px 4px 10px;color:var(--tx);font-size:14px">البيانات الأساسية</div>'+
      '<div class="fl"><label>اسم المحفظة *</label><input class="in" id="wf_n" placeholder="مثال: محفظة الطوارئ" value="'+esc(w.name)+'"></div>'+
      '<div class="fl"><label>العملة *</label><button class="in" style="text-align:right;display:flex;justify-content:space-between;align-items:center" onclick="Sheets.wfCur()"><span>'+esc(w.currency)+'</span>'+ic('down')+'</button></div>'+
      '<div class="fl"><label>الوصف</label><input class="in" id="wf_d" placeholder="وصف اختياري" value="'+esc(w.desc)+'"></div></div>';
    h+='<div class="fl" style="padding:0 4px"><label>صورة المحفظة</label><div class="wimgb"><div class="wimgt"><b>اختيار صورة</b><div class="st">تظهر الصورة في بطاقة المحفظة وصفحة التفاصيل</div><button class="btn" style="padding:7px 13px;margin-top:8px" onclick="Sheets.wfPick()">'+ic('clip')+'اختيار صورة</button></div><div class="wimgp">'+Views.wimg(w)+'</div></div></div>';
    h+='<div class="fl" style="padding:0 4px"><label>الرصيد الافتتاحي *</label><input class="in" id="wf_o" inputmode="decimal" value="'+(w.opening||0)+'"></div>';
    h+=tog('isDefault','اجعلها المحفظة الافتراضية','ستظهر تلقائيًا في الصفحات الجديدة');
    h+=tog('hasData','تفعيل البيانات داخل المحفظة','سيتيح لك إضافة عناصر وربط العمليات والتفاصيل بها');
    h+=tog('showInTotal','إظهار في رصيدك الإجمالي','سيُحتسب رصيد هذه المحفظة ضمن إجمالي أرصدتك');
    h+=tog('multiCurrency','محفظة بعدة عملات','بعملة واحدة، ومستبعدة افتراضيًا من الإجمالي. لا يُضاف حد الالتزام إلى رصيدك');
    h+='<div class="card" style="margin:10px 0"><div style="display:flex;justify-content:space-between;align-items:center"><b>تخصيص الشكل</b><span style="width:34px;height:34px;border-radius:10px;overflow:hidden;display:inline-block">'+Views.wimg(w)+'</span></div>'+
      '<div style="font-size:12px;color:var(--sub);margin:10px 0 6px">اختر أيقونة</div><div class="wiconrow">'+this.WF_ICONS.map(function(e){return '<div class="wico '+(w.icon===e?'on':'')+'" onclick="Sheets.readWf();Sheets.wf.w.icon=\''+e+'\';Sheets.drawWf()">'+e+'</div>';}).join('')+'</div>'+
      '<div style="font-size:12px;color:var(--sub);margin:12px 0 6px">اختر لونًا</div><div class="wcols">'+this.WF_COLORS.map(function(c){return '<div class="wcol '+(w.color===c?'on':'')+'" style="background:'+c+'" onclick="Sheets.readWf();Sheets.wf.w.color=\''+c+'\';Sheets.drawWf()"></div>';}).join('')+'</div></div>';
    this.open('<div class="sh"><div class="hd" style="justify-content:center"><button class="ib" style="position:absolute;right:10px" onclick="Sheets.close()">'+ic('back')+'</button><span>'+(id?'تعديل المحفظة':'إنشاء محفظة')+'</span><button class="ib" style="position:absolute;left:10px" onclick="Views.help()">'+ic('help')+'</button></div><div class="body">'+h+'</div><div class="bar"><button class="btn" onclick="Sheets.close()">إلغاء</button><button class="btn sol" style="flex:2;background:var(--g)" onclick="Sheets.saveWallet()">'+(id?'حفظ التعديلات':ic('plus')+'إنشاء محفظة')+'</button></div></div>');
  },
  wfCur:function(){var w=this.wf.w;this.pickList('العملة',['ج.م','$','€','ر.س','د.إ','د.ك'].map(function(c){return {v:c,label:c,on:w.currency===c};}),function(v){Sheets.readWf();w.currency=v;Sheets.drawWf();},'بحث');},
  readWf:function(){var w=this.wf.w;if($('wf_n')){w.name=$('wf_n').value;w.desc=$('wf_d').value;w.opening=parseFloat($('wf_o').value)||0;}},
  wfPick:function(){
    var em='💵 💴 💶 💷 🏦 💳 🪙 🏠 🚗 🛒 🎁 📱 💊 ✈️ 🍔 ⛽ 📚 👶 🐈 ⚽ 🎓 💼 🏥 🕌 🎮 🧾 💰 🌟 ❤️ 🔑 👕 🍕 ☕ 🚌 🏋️ 🎵'.split(' ');
    var g='<div style="font-weight:600;margin:4px 0">إيموجي</div><div class="wgrid">'+em.map(function(e){return '<div class="wem" onclick="Sheets.wfSetEmoji(this.textContent)">'+e+'</div>';}).join('')+'</div>'+
      '<button class="li card" style="margin:12px 0;width:100%" onclick="Sheets.wfPhoto()"><span class="ic" style="background:var(--mint);color:var(--g)">'+ic('clip')+'</span><span class="m tt">من الموبايل</span></button>';
    this.sheet('صورة المحفظة',g);
  },
  wfSetEmoji:function(e){this.readWf();this.wf.w.icon=e;this.drawWf();},
  wfPhoto:function(){
    var i=$('import-file');i.accept='image/*';
    i.onchange=function(){var f=i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){
      var im=new Image();im.onload=function(){
        var cv=document.createElement('canvas'),k=Math.min(1,160/Math.max(im.width,im.height));
        cv.width=im.width*k;cv.height=im.height*k;cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
        Sheets.readWf();Sheets.wf.w.icon=cv.toDataURL('image/jpeg',0.82);Sheets.drawWf();
      };im.src=r.result;};r.readAsDataURL(f);i.value='';};
    i.click();
  },
  saveWallet:function(){
    this.readWf();var w=this.wf.w,id=this.wf.id,n=(w.name||'').trim();
    if(!n){toast('أدخل اسم المحفظة');return;}
    if(!id&&Server.limitHit('wallets')){Views.limitSheet('wallets');return;}
    if(id){Object.assign(Store.wallet(id),w);}
    else{Store.d.wallets.push({id:uid(),name:n,desc:w.desc,icon:w.icon,color:w.color,currency:w.currency,opening:w.opening,baseInc:0,baseExp:0,archived:false,isDefault:false,hasData:w.hasData!==false,showInTotal:w.showInTotal!==false,multiCurrency:!!w.multiCurrency});id=Store.d.wallets[Store.d.wallets.length-1].id;}
    if(w.isDefault){Store.d.wallets.forEach(function(x){x.isDefault=x.id===id;});Store.d.settings.defaultWallet=id;}
    Store.save();this.close();toast('تم الحفظ');
  },
  recurringList:function(id){
    var rs=Store.d.txs.filter(function(t){return t.recur&&t.walletId===id;});
    var rows=rs.map(function(t){return '<div class="li"><span class="m"><div class="tt">'+esc(t.title||'عملية متكررة')+'</div><div class="st">كل شهر يوم '+t.date.slice(8)+' · منذ '+t.date+'</div></span><b class="'+(t.type==='expense'?'red':'grn')+'">'+fmt(t.amount)+' ج.م</b><button class="pill" onclick="Sheets.stopRecur(\''+t.id+'\')">إيقاف</button></div>';}).join('');
    this.sheet('العمليات المتكررة',rows?'<div class="list" style="margin:0">'+rows+'</div>':'<div class="empty">لا توجد عمليات متكررة. فعّل "عملية متكررة" عند إضافة عملية لتتكرر شهريًا.</div>');
  },
  stopRecur:function(id){var t=Store.d.txs.filter(function(x){return x.id===id;})[0];if(t)t.recur=false;Store.save();this.close();toast('توقف التكرار');},
  catSummary:function(id){
    var map={},tot=0;Store.d.txs.forEach(function(t){if(t.walletId===id&&t.type==='expense'){var k=t.cat||'';map[k]=(map[k]||0)+t.amount;tot+=t.amount;}});
    var rows=Object.keys(map).sort(function(a,b){return map[b]-map[a];}).map(function(k){var c=Store.cat(k);return '<div class="li"><span class="m tt">'+(c?c.emoji+' '+esc(c.name):'بدون تصنيف')+'</span><b class="red">'+fmt(map[k])+' ج.م</b></div>';}).join('');
    this.sheet('ملخص التصنيفات',rows?'<div class="list" style="margin:0">'+rows+'</div>':'<div class="empty">لا توجد مصروفات مسجلة بتصنيفات</div>');
  },
  monthly:function(id){
    var m={};Store.d.txs.forEach(function(t){if(t.walletId===id&&t.type!=='transfer'){var k=t.date.slice(0,7);m[k]=m[k]||{i:0,e:0};if(Store.delta(t)>0)m[k].i+=t.amount;else m[k].e+=t.amount;}});
    var rows=Object.keys(m).sort().reverse().map(function(k){return '<div class="li"><span class="m tt">'+k+'</span><span class="grn">+'+fmt(m[k].i)+'</span><span class="red">\u2013'+fmt(m[k].e)+'</span></div>';}).join('');
    this.sheet('تقارير الشهور',rows?'<div class="list" style="margin:0">'+rows+'</div>':'<div class="empty">لا توجد عمليات</div>');
  }
};
