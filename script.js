const defaultVehicles=[
"340","567","アームロール","いすゞ25t","265","25tセルフ",
"6ヒアロング","5t","3tワイド","576","440","青パッカー",
"5ヒア","620","ヒノ8t","ツートン","3tパッカー","白パッカー",
"3ヒア","640","950","2-9","ヒノ","10t①",
"230","8t","セルフ","3t","新10t","三菱ワイド","軽トラ"
];

const defaultStaff=["未選択","社長","常務"];   /* 版 12/15-2：公開の置き場に名前を書かない。名前はマスタ管理(従業員)と設定から読む */

const firebaseConfig={
 apiKey:"AIzaSyA1GSV7KX6qMbIFIFz2ZhPNBVksiGxanKA",
 authDomain:"tenken-rakuraku.firebaseapp.com",
 databaseURL:"https://tenken-rakuraku-default-rtdb.firebaseio.com",
 projectId:"tenken-rakuraku",
 storageBucket:"tenken-rakuraku.firebasestorage.app",
 messagingSenderId:"546571524606",
 appId:"1:546571524606:web:dbe38f12c4b6ab4ad148af"
};

if(!firebase.apps.length){
 firebase.initializeApp(firebaseConfig);
}

const tenkenDB=firebase.database();

// 車両はマスタ管理(sekine-store)を大元として読む
const sekineConfig={
 apiKey:"AIzaSyD99Mx0MnGplSQjV7830bS7-gdCBSM9DGY",
 authDomain:"sekine-store.firebaseapp.com",
 projectId:"sekine-store",
 storageBucket:"sekine-store.firebasestorage.app",
 messagingSenderId:"781856496751",
 appId:"1:781856496751:web:e2e1e5de4cd803415a819a"
};
let sekineApp=null;
try{sekineApp=firebase.app("sekine");}catch(e){
 try{sekineApp=firebase.initializeApp(sekineConfig,"sekine");}catch(e2){sekineApp=null;}
}
/* 版 12/16-1：社員と車の一覧は tk-common.js で1日1回だけ読む（前は開くたびに約70件読んでいた） */
function loadMasterStaff(){return TKC.master().then(function(o){return o.staff;});}
function loadMasterVehicles(){return TKC.master().then(function(o){return {vehicles:o.vehicles,shaken:o.shaken};});}

let pendingVehicle="";
let pendingType="";

function getVehicles(){
 return JSON.parse(localStorage.getItem("tenken_vehicles")||JSON.stringify(defaultVehicles));
}

function getStaff(){
 return JSON.parse(localStorage.getItem("tenken_staff")||JSON.stringify(defaultStaff));
}

function getShaken(){
 return JSON.parse(localStorage.getItem("tenken_shaken")||"{}");
}

function getCurrentYear(){return new Date().getFullYear();} function getCurrentMonth(){return new Date().getMonth()+1;} function todayDay(){return new Date().getDate();}

// 今日の点検は常に今日の日付で扱う（端末に残った古い値は使わない）
try{localStorage.removeItem("tenken_view_year");localStorage.removeItem("tenken_view_month");}catch(e){}
function getViewYear(){
 return getCurrentYear();
}

function getViewMonth(){
 return getCurrentMonth();
}

/* ===== 月間一覧用の表示月(過去の月も選択可能) ===== */
let mvYear=null;
let mvMonth=null;

function getMonthViewYear(){
 return mvYear||getViewYear();
}

function getMonthViewMonth(){
 return mvMonth||getViewMonth();
}

function changeMonthView(delta){
 let y=getMonthViewYear();
 let m=getMonthViewMonth()+delta;
 if(m<1){m=12;y--;}
 if(m>12){m=1;y++;}

 const now=new Date();
 if(y>now.getFullYear()||(y===now.getFullYear()&&m>now.getMonth()+1)){
  alert("未来の月は表示できません");
  return;
 }

 mvYear=y;
 mvMonth=m;
 renderMonth();
 loadMonth(y,m).then(function(){renderMonth();}).catch(function(){
  alert("この月の記録の読み込みに失敗しました。通信を確認してください。");
 });
}

function daysInMonth(year,month){
 return new Date(year,month,0).getDate(); }

function makeKey(year,month,day){
 return "tenken_"+year+"_"+month+"_"+day; }

function getData(day){
 return JSON.parse(localStorage.getItem(makeKey(getViewYear(),getViewMonth(),day))||"{}");
}

// 端末への保存（容量オーバーでも止まらないように）
const DAY_KEY_RE=/^tenken_(\d+)_(\d+)_(\d+)$/;
function purgeOldDays(keepMonths){
 try{
  const del=[];
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);
   const m=k&&k.match(DAY_KEY_RE);
   if(m&&keepMonths.indexOf(m[1]+"_"+m[2])<0)del.push(k);
  }
  del.forEach(function(k){localStorage.removeItem(k);});
 }catch(e){}
}
function recentMonths(){
 const y=getCurrentYear(),m=getCurrentMonth();
 const py=m===1?y-1:y,pm=m===1?12:m-1;
 return [y+"_"+m,py+"_"+pm];
}
function safeSet(k,v){
 try{localStorage.setItem(k,v);}catch(e){
  // いっぱいのときは今月・先月以外を消してもう一度
  purgeOldDays(recentMonths());
  try{localStorage.setItem(k,v);}catch(e2){}
 }
}
// その月の記録だけをサーバーから読む（全期間は読まない）
const loadedMonths={};
function loadMonth(year,month){
 const tag=year+"_"+month;
 if(loadedMonths[tag])return Promise.resolve();
 const prefix="tenken_"+year+"_"+month+"_";
 return tenkenDB.ref("tenkenData").orderByKey().startAt(prefix).endAt(prefix+"\uf8ff").once("value").then(function(snap){
  const all=snap.val()||{};
  for(let d=1;d<=31;d++){
   const k=prefix+d;
   if(all[k])safeSet(k,JSON.stringify(all[k]));
   else{try{localStorage.removeItem(k);}catch(e){}}
  }
  loadedMonths[tag]=true;
 });
}

function getDataFor(year,month,day){
 return JSON.parse(localStorage.getItem(makeKey(year,month,day))||"{}");
}

// その車両の、変えた項目だけを保存する（ほかの車両・ほかの人の記録には一切さわらない）
// fieldsの値がnullの項目は削除される
function saveVehicleFields(day,vehicle,fields){
 const k=makeKey(getViewYear(),getViewMonth(),day);
 const data=getData(day);
 const rec=data[vehicle]||{};
 Object.keys(fields).forEach(function(f){
  if(fields[f]===null){delete rec[f];}else{rec[f]=fields[f];}
 });
 data[vehicle]=rec;
 safeSet(k,JSON.stringify(data));
 return tenkenDB.ref("tenkenData/"+k+"/"+vehicle).update(fields);
}
function loadSettings(){
 // 版 12/16-1：マスタ管理を大元に、1日1回だけ読む。読めないときだけ点検ラクラクの設定を読む
 return TKC.master().then(function(o){
  safeSet("tenken_vehicles", JSON.stringify(o.vehicles));
  safeSet("tenken_staff", JSON.stringify(o.staff));
  safeSet("tenken_shaken", JSON.stringify(o.shaken||{}));
 }).catch(function(){
  return Promise.all([tenkenDB.ref("settings/staff").once("value"),tenkenDB.ref("settings/vehicles").once("value"),tenkenDB.ref("settings/shaken").once("value")]).then(function(r){
   if(r[0].val())safeSet("tenken_staff",JSON.stringify(r[0].val()));
   if(r[1].val())safeSet("tenken_vehicles",JSON.stringify(r[1].val()));
   if(r[2].val())safeSet("tenken_shaken",JSON.stringify(r[2].val()));
  });
 });
}
function loadFirebase(){
 // 版 12/16-1：はじめに読むのは「今日」の分だけ。月の記録は、月間一覧を開いたときだけ読む
 purgeOldDays(recentMonths());
 watchToday();
 renderToday();
 return Promise.resolve();
}
// 今日の記録をリアルタイムで見張る（トラックでQR保存したらPCにもすぐ出る）
let watchingKey="";
function watchToday(){
 const k=makeKey(getCurrentYear(),getCurrentMonth(),todayDay());
 if(k===watchingKey)return;
 if(watchingKey)tenkenDB.ref("tenkenData/"+watchingKey).off("value");
 watchingKey=k;
 tenkenDB.ref("tenkenData/"+k).on("value",function(snap){
  safeSet(k,JSON.stringify(snap.val()||{}));
  renderToday();
  renderMonth();
  renderHome();
 });
}
// 開きっぱなしで日付が変わったときも、新しい日を見張り直す
// （画面つけっぱなしのPCでは「画面に戻る」が起きないので、1分ごとにも確認する）
function checkDayChange(){
 if(!watchingKey)return;
 const k=makeKey(getCurrentYear(),getCurrentMonth(),todayDay());
 if(k!==watchingKey){
  loadMonth(getCurrentYear(),getCurrentMonth()).catch(function(){});
  watchToday();
  renderToday();
  renderMonth();
 }
}
document.addEventListener("visibilitychange",function(){
 if(document.visibilityState==="visible")checkDayChange();
});
setInterval(checkDayChange,60000);

function nowTime(){
 const d=new Date();
 return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
}

function isCurrentMonth(){
 return getViewYear()===getCurrentYear()&&getViewMonth()===getCurrentMonth();
}

function showScreen(id){
 document.querySelectorAll(".screen").forEach(function(s){
  s.classList.remove("active");
 });
 const screen=document.getElementById(id);
 if(screen)screen.classList.add("active");
 renderToday();
 renderMonth();
 if(id==="month"){
  loadMonth(getMonthViewYear(),getMonthViewMonth()).then(function(){renderMonth();}).catch(function(){alert("この月の記録の読み込みに失敗しました。通信を確認してください。");});
 }
 if(id==="home")renderHome();
}

function statusColor(done){
 return done ? "#2e9d45" : "#1976d2";
}

function daysUntil(dateStr){
 const target=new Date(dateStr);
 const today=new Date();
 today.setHours(0,0,0,0);
 target.setHours(0,0,0,0);
 return Math.round((target-today)/(1000*60*60*24));
}

function renderShakenWarning(){
 const box=document.getElementById("shakenWarning");
 if(!box)return;

 const shaken=getShaken();
 const list=Object.keys(shaken).map(function(v){
  return {vehicle:v,date:shaken[v],days:daysUntil(shaken[v])};
 }).filter(function(item){
  return item.date && item.days<=31;
 }).sort(function(a,b){return a.days-b.days;});

 if(!list.length){
  box.style.display="none";
  return;
 }

 box.style.display="block";
 box.innerHTML="<b>⚠️ 車検満了が近い車両</b><br>"+list.map(function(item){
  const label=item.days<0?"（期限切れ！）":"（残り"+item.days+"日）";
  return item.vehicle+"："+item.date+" "+label;
 }).join("<br>");
}

function openCheckModal(vehicle,type){
 if(!isCurrentMonth()){
  alert("過去の点検は変更できません。設定から今日に戻ってください。");
  return;
 }

 pendingVehicle=vehicle;
 pendingType=type;

 let modal=document.getElementById("checkModal");

 if(!modal){
  modal=document.createElement("div");
  modal.id="checkModal";
  modal.style.cssText="display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;align-items:center;justify-content:center;padding:18px;";

  modal.innerHTML=`
  <div style="background:white;width:100%;max-width:520px;border-radius:18px;padding:24px;text-align:center;">
   <h2 id="modalTitle" style="font-size:28px;margin:0 0 18px;">確認</h2>
   <label style="font-size:22px;font-weight:bold;">担当者</label>
   <select id="modalStaffSelect" style="width:100%;padding:16px;font-size:22px;border-radius:12px;margin:14px 0;border:2px solid #1976d2;"></select>
   <button onclick="saveModalCheck()" style="width:100%;padding:18px;border:none;border-radius:14px;background:#2e9d45;color:white;font-size:24px;font-weight:bold;margin-top:10px;">🟢 保存</button>
   <button onclick="closeCheckModal()" style="width:100%;padding:16px;border:none;border-radius:14px;background:#555;color:white;font-size:20px;font-weight:bold;margin-top:12px;">❌ キャンセル</button>
   <div id="saveMessage" style="display:none;margin-top:14px;font-size:22px;font-weight:bold;color:#2e9d45;">✅ 保存しました</div>
  </div>`;
  document.body.appendChild(modal);
 }

 document.getElementById("modalTitle").textContent=
  vehicle+"　"+(type==="morning"?"午前点検":"午後点検");

 const select=document.getElementById("modalStaffSelect");
 select.innerHTML="";

 getStaff().forEach(function(name){
  const option=document.createElement("option");
  option.value=name;
  option.textContent=name;
  select.appendChild(option);
 });

 document.getElementById("saveMessage").style.display="none";
 modal.style.display="flex";
}

function closeCheckModal(){
 const modal=document.getElementById("checkModal");
 if(modal)modal.style.display="none";
}

function saveModalCheck(){
 const staff=document.getElementById("modalStaffSelect").value;

 if(!staff||staff==="未選択"){
  alert("担当者を選んでください");
  return;
 }

 const day=todayDay();
 const fields={};
 fields[pendingType]=true;
 fields[pendingType+"Time"]=nowTime();
 fields[pendingType+"Staff"]=staff;

 saveVehicleFields(day,pendingVehicle,fields).then(function(){
  document.getElementById("saveMessage").style.display="block";
  closeCheckModal();
  renderToday();
  renderMonth();
 }).catch(function(){
  alert("保存に失敗しました。通信を確認してください。");
 });
}

function toggleCheck(vehicle,type){
 const day=todayDay();
 const data=getData(day);
 const record=data[vehicle]||{};

 if(record[type]){
  const label=type==="morning"?"午前":"午後";
  if(!confirm(vehicle+" の"+label+"確認を取り消しますか？"))return;

  const fields={};
  fields[type]=false;
  fields[type+"Time"]=null;
  fields[type+"Staff"]=null;

  saveVehicleFields(day,vehicle,fields).then(function(){
   renderToday();
   renderMonth();
  }).catch(function(){
   alert("取り消しに失敗しました。通信を確認して、画面を開き直してください。");
  });
  return;
 }

 openCheckModal(vehicle,type);
}

function renderToday(){
 const vehicles=getVehicles();
 const year=getViewYear();
 const month=getViewMonth();
 const day=todayDay();
 const data=getData(day);

 const list=document.getElementById("todayList");
 if(!list)return;

 list.innerHTML="";

 let morningCount=0;
 let afternoonCount=0;

 vehicles.forEach(function(vehicle){
  const r=data[vehicle]||{};
  if(r.morning)morningCount++;
  if(r.afternoon)afternoonCount++;

  const row=document.createElement("div");
  row.style.cssText="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:8px;align-items:center;background:white;margin:12px auto;padding:16px;border-radius:14px;max-width:760px;box-shadow:0 2px 8px rgba(0,0,0,.12);box-sizing:border-box;";

  const name=document.createElement("div");
  name.textContent=vehicle;
  name.style.cssText="text-align:left;font-size:24px;font-weight:bold;";

  const morningBtn=document.createElement("button");
  morningBtn.innerHTML=r.morning
?"確認済<br><span style='font-size:14px;'>🕒"+(r.morningTime||"-")+"<br>👤"+(r.morningStaff||"-")+"</span>"+(r.dailyDone?"<br><span style='font-size:13px;'>📋日常点検済</span>":"")
:"確認";
  morningBtn.style.cssText="padding:12px 6px;border:none;border-radius:14px;font-size:18px;font-weight:bold;color:white;background:"+statusColor(r.morning)+";";
  morningBtn.onclick=function(){toggleCheck(vehicle,"morning");};

  const afternoonBtn=document.createElement("button");
  afternoonBtn.innerHTML=r.afternoon
   ?"確認済<br><span style='font-size:14px;'>🕒"+(r.afternoonTime||"-")+"<br>👤"+(r.afternoonStaff||"-")+"</span>"
   :"確認";
  afternoonBtn.style.cssText="padding:12px 6px;border:none;border-radius:14px;font-size:18px;font-weight:bold;color:white;background:"+statusColor(r.afternoon)+";";
  afternoonBtn.onclick=function(){toggleCheck(vehicle,"afternoon");};

  const dailyBtn=document.createElement("button");
  dailyBtn.innerHTML=(r.dailyDone||r.dailyCheck)?"📋実施済":"📋日常点検";
  dailyBtn.style.cssText="padding:12px 6px;border:none;border-radius:14px;font-size:16px;font-weight:bold;color:white;background:"+((r.dailyDone||r.dailyCheck)?"#2e9d45":"#ff9800")+";";
  dailyBtn.onclick=function(){location.href="daily.html?vehicle="+encodeURIComponent(vehicle);};

  row.appendChild(name);
  row.appendChild(morningBtn);
  row.appendChild(afternoonBtn);
  row.appendChild(dailyBtn);
  list.appendChild(row);
 });

 const mc=document.getElementById("morningCount");
 const ac=document.getElementById("afternoonCount");
 if(mc)mc.textContent=morningCount;
 if(ac)ac.textContent=afternoonCount;

 const tc1=document.getElementById("totalCount1");
 const tc2=document.getElementById("totalCount2");
 if(tc1)tc1.textContent=vehicles.length;
 if(tc2)tc2.textContent=vehicles.length;

 const dayTitle=document.getElementById("dayTitle");
 if(dayTitle)dayTitle.textContent="☀ "+month+"月"+day+"日の点検";

 const headerText=document.querySelector("header p");
 if(headerText)headerText.textContent=year+"年"+month+"月 点検表";
}

function renderMonth(){
 const vehicles=getVehicles();
 const year=getMonthViewYear();
 const month=getMonthViewMonth();
 const totalDays=daysInMonth(year,month);
 const list=document.getElementById("monthList");
 if(!list)return;

 const label=document.getElementById("monthViewLabel");
 if(label)label.textContent=year+"年"+month+"月";

 list.innerHTML="";

 for(let day=1;day<=totalDays;day++){
  const data=getDataFor(year,month,day);
  let morningCount=0;
  let afternoonCount=0;

  vehicles.forEach(function(vehicle){
   const r=data[vehicle]||{};
   if(r.morning)morningCount++;
   if(r.afternoon)afternoonCount++;
  });

  const box=document.createElement("div");
  box.style.cssText="background:white;margin:14px auto;padding:16px;border-radius:16px;max-width:760px;box-shadow:0 2px 8px rgba(0,0,0,.12);text-align:left;";

  box.innerHTML=
   "<div style='font-size:24px;font-weight:bold;margin-bottom:8px;'>📅 "+month+"月"+day+"日</div>"+
   "<div style='font-size:18px;margin-bottom:12px;line-height:1.7;'>"+
   "🟢 午前 "+morningCount+"/"+vehicles.length+"台　🔴 残り "+(vehicles.length-morningCount)+"台<br>"+
   "🟢 午後 "+afternoonCount+"/"+vehicles.length+"台　🔴 残り "+(vehicles.length-afternoonCount)+"台"+
   "</div>"+
   "<button onclick='showMonthDetail("+day+")' style='width:100%;padding:14px;border:none;border-radius:12px;background:#1976d2;color:white;font-size:20px;font-weight:bold;'>この日の車両一覧を見る</button>"+
   "<button onclick=\"location.href='print-day.html?year="+year+"&month="+month+"&day="+day+"'\" style='width:100%;padding:12px;border:none;border-radius:12px;background:#555;color:white;font-size:17px;font-weight:bold;margin-top:8px;'>📄 この日をPDF保存</button>"+
   "<div id='detail-"+day+"' style='display:none;margin-top:14px;'></div>";

  list.appendChild(box);
 }
}

function statusDetail(done,time,staff){
 if(!done){
  return "<span style='color:#d60000;font-weight:bold;'>🔴未確認</span>";
 }
 return "🟢確認済<br><span style='font-size:14px;'>🕒"+(time||"-")+"<br>👤"+(staff||"-")+"</span>";
}

function showMonthDetail(day){
 const vehicles=getVehicles();
 const year=getMonthViewYear();
 const month=getMonthViewMonth();
 const detail=document.getElementById("detail-"+day);
 if(!detail)return;

 if(detail.style.display==="block"){
  detail.style.display="none";
  return;
 }

 const data=getDataFor(year,month,day);

 detail.innerHTML=
  "<div style='background:#fff;border-radius:16px;padding:16px;margin-top:14px;border:2px solid #ddd;'>"+
  "<div style='font-size:22px;font-weight:bold;margin-bottom:14px;'>📅 "+year+"年"+month+"月"+day+"日</div>"+
  "<div style='display:grid;grid-template-columns:2fr 1.3fr 1.3fr;font-weight:bold;font-size:18px;margin:12px 0;'>"+
  "<span>車両</span><span style='text-align:center;'>午前</span><span style='text-align:center;'>午後</span>"+
  "</div>"+
  "<div id='detailList-"+day+"'></div>"+
  "</div>";

 const detailList=document.getElementById("detailList-"+day);

 vehicles.forEach(function(vehicle){
  const r=data[vehicle]||{};
  const row=document.createElement("div");
  row.style.cssText="display:grid;grid-template-columns:2fr 1.3fr 1.3fr;padding:9px 0;border-bottom:1px solid #eee;font-size:17px;align-items:center;";

 let dailyText = "";

if(r.dailyDone || r.dailyCheck){
  dailyText += "<br><span style='color:#ff9800;font-weight:bold;'>📋日常点検済</span>";
}

if(r.dailyCheck && r.dailyCheck.badItems && r.dailyCheck.badItems.length > 0){
dailyText += "<br><span onclick='showBadItems(\""+vehicle+"\","+day+")' style='color:#d60000;font-weight:bold;cursor:pointer;text-decoration:underline;'>⚠️否 " + r.dailyCheck.badItems.length + "件</span>";
}

row.innerHTML =
  "<span style='color:#0645d9;font-weight:bold;'>" + vehicle + "</span>" +
  "<span style='text-align:center;'>" + statusDetail(r.morning, r.morningTime, r.morningStaff) + dailyText + "</span>" +
  "<span style='text-align:center;'>" + statusDetail(r.afternoon, r.afternoonTime, r.afternoonStaff) + "</span>";
  
  detailList.appendChild(row);
 });

 detail.style.display="block";
}
function showBadItems(vehicle,day){
  const data = getDataFor(getMonthViewYear(),getMonthViewMonth(),day);
  const r = data[vehicle] || {};

  if(!r.dailyCheck || !r.dailyCheck.badItems || r.dailyCheck.badItems.length === 0){
    alert("否の項目はありません");
    return;
  }

  const text = r.dailyCheck.badItems
    .map(function(item){
      return item.no + "　" + item.name;
    })
    .join("\n");

  alert(vehicle + " の否の項目\n\n" + text);
}
/* ===== 版 12/16-1：ホームのいまのようす ===== */
let homeReports=null, homeUnchecked=null;
// 版 12/16-3：「本日の点検」を押すと、車ごとに、だれがいつ点検したかを出す（今ある今日の記録を使うので、読み込みは増えない）
let twOpen="";   // 版 12/19-1：押して開いている車
function showTodayWho(){
 const vehicles=getVehicles(), data=getData(todayDay()), E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const d=new Date(); document.getElementById("twDay").textContent=(d.getMonth()+1)+"月"+d.getDate()+"日（"+"日月火水木金土"[d.getDay()]+"）";
 const rows=vehicles.map(function(v,i){const r=data[v]||{}, dl=!!(r.dailyDone||r.dailyCheck); return {v:v,i:i,r:r,dl:dl,n:(r.morning?1:0)+(r.afternoon?1:0)+(dl?1:0)};});
 rows.sort(function(a,b){return (b.n>0)-(a.n>0)||a.i-b.i;});   // 点検した車が上、まだの車が下（中は元の並び）
 const am=rows.filter(x=>x.r.morning).length, pm=rows.filter(x=>x.r.afternoon).length, dl=rows.filter(x=>x.dl).length;
 const who=function(t,w){return E((t||"")+(t&&w?" ":"")+(w||""));};
 const anim=!document.getElementById("twBg").classList.contains("on");   // 版 12/19-4：開いたときだけ、数字がかけ上がって光る
 const num=function(n,u){return "<b"+(anim?" class='pop' data-n='"+n+"'":"")+">"+(anim?0:n)+"<span>"+u+"</span></b>";};
 let h="<div class='t3'><div><small>午前</small>"+num(am,"台")+"</div><div><small>午後</small>"+num(pm,"台")+"</div><div><small>日常点検</small>"+num(dl,"／"+rows.length+"台")+"</div></div><div class='tg'>";
 const tiles=[], cols=window.innerWidth<=380?3:4; let det="", openAt=-1;
 rows.forEach(function(x,k){
  const r=x.r, first=r.morning?who(r.morningTime,r.morningStaff):r.afternoon?who(r.afternoonTime,r.afternoonStaff):x.dl?E(r.dailyStaff||""):"";
  tiles.push("<button class='tl"+(x.n?" ok":"")+"' onclick='twToggle("+JSON.stringify(x.v).replace(/'/g,"&#39;")+")'>"+E(x.v)+"<span class='d'><i class='"+(r.morning?"y":"")+"'>午前</i><i class='"+(r.afternoon?"y":"")+"'>午後</i><i class='"+(x.dl?"y":"")+"'>日常</i></span><small>"+(first||"&nbsp;")+"</small></button>");
  if(twOpen===x.v){
   openAt=k; det="<div class='tdet'><b>"+E(x.v)+"</b><br>午前："+(r.morning?(who(r.morningTime,r.morningStaff)||"済"):"まだ")+"<br>午後："+(r.afternoon?(who(r.afternoonTime,r.afternoonStaff)||"済"):"まだ")+"<br>日常点検："+(x.dl?(E(r.dailyStaff||r.morningStaff||"")||"済"):"まだ")+"</div>";
  }
 });
 if(openAt>=0) tiles.splice(Math.min(tiles.length, openAt-openAt%cols+cols), 0, det);   // くわしくは、その段のすぐ下に出す
 document.getElementById("twBody").innerHTML=h+tiles.join("")+"</div>";
 document.getElementById("twBg").classList.add("on");
 if(anim){   // 版 12/19-5：1・2・3…と1つずつ数えあがって、さいごにぱっと光る
  document.querySelectorAll("#twBody .t3 b[data-n]").forEach(function(b){
   const n=+b.dataset.n, gap=Math.max(60,Math.min(220,1800/Math.max(1,n))); let v=0; b.classList.remove("pop"); b.firstChild.nodeValue="0";
   if(!n){b.classList.add("pop");return;}
   const tick=function(){ v++; b.firstChild.nodeValue=String(v); b.classList.remove("tk"); void b.offsetWidth; b.classList.add("tk");
    if(v<n) setTimeout(tick,gap); else { b.classList.remove("tk"); void b.offsetWidth; b.classList.add("pop"); } };
   setTimeout(tick,250);
  });
 }
}
function twToggle(v){twOpen=(twOpen===v?"":v);showTodayWho();}

function renderHome(){
 const box=document.getElementById("homeNow"); if(!box)return;
 const vehicles=getVehicles(), data=getData(todayDay());
 // 版 12/16-2：午前・午後の台数、日常点検の台数、出発ボード（日常点検がまだの車）
 let done=0, am=0, pm=0; vehicles.forEach(function(v){const r=data[v]||{}; if(r.dailyDone||r.dailyCheck)done++; if(r.morning)am++; if(r.afternoon)pm++;});
 const td=new Date(), hd=document.getElementById("hnDate"); if(hd)hd.textContent=(td.getMonth()+1)+"/"+td.getDate()+"（"+"日月火水木金土"[td.getDay()]+"）";   // 版 12/19-4：今日の日付
 hmStep("hnAm",am,"","");
 hmStep("hnPm",pm,"","");
 hmStep("hnDone",done,"日常点検 ","／"+vehicles.length+"台");
 hmStep("hnLeft",vehicles.length-done,"","<span>台まだ</span>");
 rotBuild();
}
/* 版 12/19-6：ホームの数字も、1・2・3…と1つずつ数えあがって、さいごにぱっと光る（数が変わったときだけ） */
const HM={};
function hmStep(id,n,pre,suf){
 const el=document.getElementById(id); if(!el)return;
 const o=HM[id]||(HM[id]={v:0,to:null,t:0});
 if(o.to===n){ if(o.v===n) el.innerHTML=pre+n+suf; return; }
 o.to=n; clearTimeout(o.t);
 const diff=Math.abs(n-o.v), dir=n>o.v?1:-1, gap=Math.max(25,Math.min(160,1600/Math.max(1,diff))), step=Math.max(1,Math.round(diff/(1600/gap)));
 const tick=function(){
  if(o.v!==n){ o.v+=dir*step; if((dir>0&&o.v>n)||(dir<0&&o.v<n))o.v=n; }
  el.innerHTML=pre+o.v+suf; el.classList.remove("hmtk"); void el.offsetWidth; el.classList.add("hmtk");
  if(o.v!==n) o.t=setTimeout(tick,gap); else { el.classList.remove("hmtk","hmpop"); void el.offsetWidth; el.classList.add("hmpop"); }
 };
 o.t=setTimeout(tick,200);
}
let homeOld=0;
function loadHomeNumbers(){
 // 不具合報告の未対応・検討中（対応済・対応不可は数えない）。7日以上たったものも数える
 tenkenDB.ref("reports").once("value").then(function(s){
  const all=s.val()||{}; let n=0, o=0;
  Object.keys(all).forEach(function(k){const r=all[k]||{}; if(r.status==="未対応"||r.status==="検討中"||(!r.status)){n++; const t=r.createdAt||0; if(t&&(Date.now()-t)/864e5>=7)o++;}});
  homeReports=n; homeOld=o; renderHome();
 }).catch(function(){});
 rotLoad();
}

/* ===== 版 12/19-6：3つ目の札に、いろいろな情報を4秒ごとに流す ===== */
const ROT={i:-1,t:0,list:[],pick:null,gai:null,radar:null,board:null};
const rotEsc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};
const rotYmd=function(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const rotMd=function(ds){const t=new Date(String(ds).replace(/\//g,"-")+"T00:00:00");return isNaN(t)?String(ds):(t.getMonth()+1)+"/"+t.getDate()+"（"+"日月火水木金土"[t.getDay()]+"）";};
const rotDays=function(ds){const t=new Date(String(ds).replace(/\//g,"-")+"T00:00:00"), n=new Date(); n.setHours(0,0,0,0); return Math.round((t-n)/864e5);};
function rotCache(k,ms,v){try{if(v!==undefined){localStorage.setItem(k,JSON.stringify({at:Date.now(),v:v}));return v;} const c=JSON.parse(localStorage.getItem(k)||"null"); return c&&Date.now()-c.at<ms?c.v:undefined;}catch(e){return undefined;}}
function rotBuild(){
 const L=[];
 if(homeReports!=null&&homeReports>0)L.push({t:"不具合報告　未対応",n:homeReports,u:"件",c:"o",s:homeOld?"7日以上たった "+homeOld+"件":"",go:"report-list.html?v=2"});
 try{ const m=(window.TKC&&TKC.cached&&TKC.cached())||{}, sh=m.shaken||{}; let best=null;
  Object.keys(sh).forEach(function(v){const d=rotDays(sh[v]); if(d>=0&&d<=60&&(!best||d<best.d))best={v:v,d:d,ds:sh[v]};});
  /* 版 12/21-3：車検は流れる札に出さない（今日の点検の上の帯に出す） */
  shkTicker();
 }catch(e){}
 if(ROT.pick&&ROT.pick.n>0)L.push({t:"引き取りの依頼",n:ROT.pick.n,u:"件",pre:"未回収 ",c:"o",s:ROT.pick.u?"大至急・至急 "+ROT.pick.u+"件":"",go:"denwa.html"});
 if(ROT.gai)L.push({t:"外注の予定",x:ROT.gai.name,c:"bl",s:rotMd(ROT.gai.date)+(rotDays(ROT.gai.date)===0?"　きょう":"　あと"+rotDays(ROT.gai.date)+"日"),go:"https://rie4649.github.io/gaichu-schedule/"});
 if(ROT.radar&&ROT.radar.hi)L.push({t:"関根レーダー　要警戒",x:ROT.radar.text,tx:1,c:"y",s:ROT.radar.from||"",go:"daily.html"});
 if(ROT.board)L.push({t:"本日の指令",x:ROT.board.replace(/\s+/g," ").slice(0,40)+(ROT.board.length>40?"…":""),tx:1,c:"bl",s:"押すと全文",go:"#order"});
 ROT.list=L;
 const dots=document.getElementById("rDots"); if(dots)dots.innerHTML=L.length>1?L.map(function(_,i){return "<i"+(i===ROT.i?" class='on'":"")+"></i>";}).join(""):"";
 if(ROT.i<0&&L.length){ROT.i=0;rotShow(true);clearInterval(ROT.t);ROT.t=setInterval(rotNext,4000);}
 else if(!L.length){const b=document.getElementById("rsBox"); if(b&&homeReports!=null)b.innerHTML="<small>不具合報告　未対応</small><b>0<span>件</span></b>";}
}
/* 版 12/21-3：今日の点検のすぐ上に、車検の予定を流す帯（車検中＋1か月以内の予約）。予定がなければ出さない */
function shkTicker(){
 const el=document.getElementById("shkTk"); if(!el)return;
 const SY=ROT.shaken||[], td=rotYmd(new Date()), lim=new Date(); lim.setMonth(lim.getMonth()+1); const ls=rotYmd(lim);   /* 版 12/21-4：1か月先までの予約を出す */
 const now=SY.filter(function(e){return e.a<=td&&e.b>=td;}), nx=SY.filter(function(e){return e.a>td&&e.a<=ls;});
 if(!now.length&&!nx.length){el.style.display="none";return;}
 const p=function(x){return x?"　<i style='font-style:normal;color:#64748b;font-weight:600'>"+rotEsc(x)+"</i>":"";};
 const h=now.map(function(e){return "<span><b style='color:#92400e'>車検中</b>　"+rotEsc(e.v)+"　<b style='color:#15803d'>"+rotEsc(rotMd(e.b))+"にもどる</b>"+p(e.p)+"</span>";}).concat(
  nx.map(function(e){return "<span><b style='color:#92400e'>車検の予定</b>　"+rotEsc(e.v)+"　<b style='color:#b45309'>"+rotEsc(rotMd(e.a))+" 入庫</b> → <b style='color:#15803d'>"+rotEsc(rotMd(e.b))+" もどる</b>"+p(e.p)+"</span>";})).join("");
 const run=el.querySelector(".shkIn"); if(run.innerHTML===h&&el.style.display==="flex")return;
 run.innerHTML=h; el.style.display="flex";
 const sec=Math.max(12,Math.round(run.scrollWidth/45)); run.style.animationDuration=sec+"s";
}
function rotShow(first){
 const L=ROT.list, x=L[ROT.i]; if(!x)return;
 const box=document.getElementById("rsBox"); if(!box)return;
 const put=function(){
  box.className="rs"; void box.offsetWidth;
  box.innerHTML="<small>"+rotEsc(x.t)+"</small>"+(x.n!=null?"<b class='"+x.c+"'>"+(x.pre?"<span style='font-size:15px'>"+rotEsc(x.pre)+"</span>":"")+"<span id='rsN' style='font-size:inherit;color:inherit'>0</span><span>"+x.u+"</span></b>":"<b class='"+x.c+(x.tx?" tx":" nm")+"'>"+rotEsc(x.x)+"</b>")+(x.fl?"<em>"+(x.fl[0]?"<span style='color:#b45309;font-weight:800'>"+rotEsc(x.fl[0])+"</span> → ":"")+"<span style='color:#15803d;font-weight:800'>"+rotEsc(x.fl[1])+"</span>"+(x.s2?"　"+rotEsc(x.s2):"")+"</em>":(x.s?"<em>"+rotEsc(x.s)+"</em>":""));
  ROT.shown=x;   /* 版 12/19-9：いま画面に出ている札を覚える(押したらその画面へ) */
  document.querySelectorAll("#rDots i").forEach(function(d,i){d.className=i===ROT.i?"on":"";});
  if(x.n!=null){ const el=document.getElementById("rsN"); let v=0; const n=x.n, gap=Math.max(30,Math.min(150,1300/n)), st=Math.max(1,Math.round(n/(1300/gap)));
   const tk=function(){ if(!el.isConnected)return; v=Math.min(n,v+st); el.textContent=v; el.classList.remove("hmtk"); void el.offsetWidth; el.classList.add("hmtk"); if(v<n)setTimeout(tk,gap); else {el.classList.remove("hmtk"); void el.offsetWidth; el.classList.add("hmpop");} };
   setTimeout(tk,150); }
 };
 if(first){put();return;}
 box.classList.add("out"); setTimeout(put,330);
}
function rotNext(){ if(ROT.list.length<2){ if(ROT.list.length===1&&ROT.i!==0){ROT.i=0;rotShow();} return; } ROT.i=(ROT.i+1)%ROT.list.length; rotShow(); }
function hRotGo(){ const x=ROT.shown||ROT.list[ROT.i]; if(x&&x.go==="#order"){ document.getElementById("ordTx").textContent=ROT.board; document.getElementById("ordBy").textContent="電話依頼から"+(ROT.boardBy?"（"+ROT.boardBy+"）":""); document.getElementById("ordBg").classList.add("on"); return; } location.href=x?x.go:"report-list.html?v=2"; }
function rotLoad(){
 const today=rotYmd(new Date());
 let fs=null; try{ fs=firebase.app("sekine").firestore(); }catch(e){}
 // 引き取りの依頼：未回収の数。朝と昼の1回ずつだけ読む（版 12/19-7）
 const slot=today+(new Date().getHours()>=12?"_pm":"_am"), pc=rotCache("tkRotPick",86400000*2);
 if(pc&&pc.slot===slot){ROT.pick=pc;rotBuild();}
 else if(fs){ const from=new Date(); from.setMonth(from.getMonth()-1);
  if(pc){ROT.pick=pc;rotBuild();}   // 読み直すまでは前の数を出しておく
  fs.collection("phoneRequests").where("requestDate",">=",rotYmd(from)).get().then(function(snap){
   let n=0,u=0; snap.forEach(function(d){const r=d.data()||{}, c=r.contents||[];
    if(c.indexOf("引き取り希望")<0||r.status==="対応済み"||r.pickupResult==="done")return;
    if(!r.pickupResult&&String(r.requestDate||"")<="2026-12-11")return;
    n++; if(r.urgency==="大至急"||r.urgency==="至急")u++;});
   ROT.pick=rotCache("tkRotPick",0,{n:n,u:u,slot:slot}); rotBuild();
  }).catch(function(){}); }
 // 版 12/19-10：本日の指令（電話依頼で書く）。この端末で1時間に1回まで読む。社内掲示板は使わなくなった
 try{ TKC.order().then(function(o){ ROT.board=(o&&o.text)?o.text:""; ROT.boardBy=(o&&o.by)||""; rotBuild(); }); }catch(e){}
 // 誕生日（マスタ管理の従業員。おぼえた名簿から。読み込み0回）
 try{ const bd=TKC.birthdaysToday(), el=document.getElementById("bdayLine"); if(el&&bd.length){ el.innerHTML="🎂 今日は <b>"+bd.map(rotEsc).join("さん・")+"さん</b> のお誕生日です";   /* 版 12/29-1：札の形に合わせて1行に */ el.style.display="block"; } }catch(e){}
 // 外注スケジュール：きょうから先でいちばん近い1件（1日おぼえる）
 const gk="tkRotGai_"+today, ga=rotCache(gk,86400000);
 if(ga!==undefined){ROT.gai=ga;rotBuild();}
 else{ try{
  let app; try{app=firebase.app("gaichu");}catch(e){app=firebase.initializeApp({apiKey:"AIzaSyBziXuFLpPPOoBoL1rz-1xLd3PUhTxBaO0",authDomain:"gaichu-shedule.firebaseapp.com",databaseURL:"https://gaichu-shedule-default-rtdb.firebaseio.com",projectId:"gaichu-shedule",storageBucket:"gaichu-shedule.firebasestorage.app",messagingSenderId:"93773507733",appId:"1:93773507733:web:2fce361b242929a15b3f9c"},"gaichu");}
  /* 版 12/20-1：外注スケジュールの見えないログインがすんでから読む */
  const gaRead=function(){ return app.database().ref("schedules").orderByChild("date").startAt(today).limitToFirst(1).once("value"); };
  (app.auth? app.auth().signInAnonymously().then(gaRead,gaRead) : gaRead()).then(function(s){
   let x=null; s.forEach(function(c){const v=c.val()||{}; if(v.date&&v.date>=today)x={name:v.contractor||"外注",date:v.date};});
   ROT.gai=rotCache(gk,0,x); rotBuild();}).catch(function(){});
 }catch(e){} }
 // 版 12/21-1：車検の予約（ISO管理のカレンダーの「車検」）。1日1回だけ読む
 const sk="tkRotShaken_"+today, sy=rotCache(sk,86400000);
 if(sy!==undefined){ROT.shaken=sy;rotBuild();}
 else if(fs){ const f=new Date(), lim=new Date(); f.setDate(f.getDate()-14); lim.setDate(lim.getDate()+45);
  fs.collection("isoEvents").where("date",">=",rotYmd(f)).where("date","<=",rotYmd(lim)).get().then(function(snap){
   const a=[]; snap.forEach(function(d){const x=d.data()||{}; if(!x.date||!/車検/.test((x.title||"")+" "+(x.mark||"")))return;
    const b=x.endDate&&x.endDate>x.date?x.endDate:x.date; if(b<today)return;
    a.push({v:x.vehicle||String(x.title||"").replace(/車検/g,"").trim()||"車両",a:x.date,b:b,p:x.place||""});});
   a.sort(function(p,q){return p.a.localeCompare(q.a);});
   ROT.shaken=rotCache(sk,0,a); rotBuild();}).catch(function(){}); }
 // 関根レーダー：日常点検と同じ札のおぼえ(その日)を使う。要警戒の日だけ出す
 try{ const c=JSON.parse(localStorage.getItem("rdNote_tenken_"+new Date().getFullYear()+"_"+(new Date().getMonth()+1)+"_"+new Date().getDate())||"null"); if(c){ROT.radar=c;rotBuild();} }catch(e){}
}

function saveToday(){
 alert("保存済みです");
}

function exportMonthCSV(){
 const vehicles=getVehicles();
 const year=getMonthViewYear();
 const month=getMonthViewMonth();
 const totalDays=daysInMonth(year,month);

 let rows=[["日付","車両","午前","午前時刻","午前担当","午後","午後時刻","午後担当","日常点検","否件数"]];

 for(let day=1;day<=totalDays;day++){
  const data=getDataFor(year,month,day);
  vehicles.forEach(function(vehicle){
   const r=data[vehicle]||{};
   const badCount=(r.dailyCheck&&r.dailyCheck.badItems)?r.dailyCheck.badItems.length:0;
   rows.push([
    year+"/"+month+"/"+day,
    vehicle,
    r.morning?"確認済":"未確認",
    r.morningTime||"",
    r.morningStaff||"",
    r.afternoon?"確認済":"未確認",
    r.afternoonTime||"",
    r.afternoonStaff||"",
    (r.dailyDone||r.dailyCheck)?"実施済":"",
    badCount
   ]);
  });
 }

 const csv=rows.map(function(row){
  return row.map(function(cell){
   return "\""+String(cell).replace(/"/g,'""')+"\"";
  }).join(",");
 }).join("\r\n");

 const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 a.href=url;
 a.download="点検データ_"+year+"年"+month+"月.csv";
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 URL.revokeObjectURL(url);
}

document.addEventListener("DOMContentLoaded",function(){
 // 版 12/16-1：前に見た中身をすぐ出してから、新しい記録を読む
 renderToday(); renderHome();
 loadSettings().then(function(){
  renderShakenWarning();
  renderHome();
  loadHomeNumbers();
  return loadFirebase();
 }).catch(function(){
  alert("データの読み込みに失敗しました。通信を確認して、画面を開き直してください。");
 });
});
