/* =====================================================================
   点検ラクラク 共通の部品  版 12/19-1（本日の指令・誕生日を足した）
   ・社員と車の一覧は、1日1回だけマスタ管理から読んで、この端末に覚える（どの画面でも同じものを使う）
     → 前は、ホーム・QR・日常点検を開くたびに約70件読んでいた
   ・毎晩スプレッドシートが作る小さいまとめ（tenkenSummary）を読む
   ===================================================================== */
(function(){
  var KEY = "tkMaster_v1";
  function today(){ var d = new Date(); return d.getFullYear() + "-" + (d.getMonth()+1) + "-" + d.getDate(); }
  function cached(){ try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch(e){ return null; } }
  function sekine(){
    var cfg = { apiKey:"AIzaSyD99Mx0MnGplSQjV7830bS7-gdCBSM9DGY", authDomain:"sekine-store.firebaseapp.com", projectId:"sekine-store",
      storageBucket:"sekine-store.firebasestorage.app", messagingSenderId:"781856496751", appId:"1:781856496751:web:e2e1e5de4cd803415a819a" };
    try { return firebase.app("sekine"); } catch(e){ try { return firebase.initializeApp(cfg, "sekine"); } catch(e2){ return null; } }
  }
  var pending = null;
  /* 社員・車・車検日。同じ日は端末に覚えたものを使う（読み取り0件） */
  function master(force){
    var c = cached();
    if (!force && c && c.day === today() && c.staff && c.staff.length) return Promise.resolve(c);
    if (pending) return pending;
    var app = sekine();
    if (!app || !firebase.firestore) return c ? Promise.resolve(c) : Promise.reject(new Error("マスタを読めません"));
    var fs = app.firestore();
    pending = Promise.all([fs.collection("employees").get(), fs.collection("master_vehicles").get()]).then(function(r){
      var emp = [];
      r[0].forEach(function(d){ var v = d.data(); if (v.name) emp.push({ name:v.name, order:(v.order != null ? v.order : 9999), bd:String(v.birthday || "") }); });
      emp.sort(function(a,b){ return a.order - b.order; });
      var staff = emp.map(function(x){ return x.name; }); if (staff[0] !== "未選択") staff.unshift("未選択");
      var vehicles = [], shaken = {};
      r[1].forEach(function(d){ var v = d.data(), disp = (v.nickname || "").trim() || (v.number || "").trim(); if (!disp) return; vehicles.push(disp); if (v.shakenDate) shaken[disp] = v.shakenDate; });
      vehicles.sort(function(a,b){ return a.localeCompare(b, "ja"); });
      if (staff.length < 2 || !vehicles.length) throw new Error("マスタが空です");
      var bdays = emp.filter(function(x){ return /^\d{2}-\d{2}$/.test(x.bd); }).map(function(x){ return { name:x.name, md:x.bd }; });   // 版 12/19-1：誕生日(マスタ管理の従業員)
      var o = { day: today(), staff: staff, vehicles: vehicles, shaken: shaken, bdays: bdays, at: Date.now() };
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch(e){}
      return o;
    }).catch(function(e){ if (c) return c; throw e; }).then(function(o){ pending = null; return o; }, function(e){ pending = null; throw e; });
    return pending;
  }
  /* 毎晩のまとめ（スプレッドシートが書く）。なければ null */
  function summary(path){
    try { return firebase.database().ref("tenkenSummary/" + path).once("value").then(function(s){ return s.val(); }).catch(function(){ return null; }); }
    catch(e){ return Promise.resolve(null); }
  }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]; }); }
  function safeKey(n){ return String(n).replace(/[.#$\[\]\/]/g, "_"); }
  /* 版 12/19-1：本日の指令（電話依頼で書く。keijiban/orders の1件の days[日付]）。
     読むのは、この端末で1時間に1回まで（ホームと日常点検で同じものを使う） */
  function ymd(d){ d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
  var OK_ = "tkOrder_v1", opend = null;
  function order(){
    var ds = ymd(), slot = ds + "_" + new Date().getHours(), c = null;   // 1時間に1回まで読む
    try { c = JSON.parse(localStorage.getItem(OK_) || "null"); } catch(e){}
    if (c && c.slot === slot) return Promise.resolve(c);
    if (opend) return opend;
    var app = sekine(); if (!app || !firebase.firestore) return Promise.resolve(c && c.ds === ds ? c : { ds:ds, text:"" });
    opend = app.firestore().collection("keijiban").doc("orders").get().then(function(d){
      var v = d.exists ? d.data() : {}, t = ((v.days || {})[ds] || {}), o = { ds:ds, slot:slot, text:String(t.text || "").trim(), by:t.by || "" };
      try { localStorage.setItem(OK_, JSON.stringify(o)); } catch(e){}
      return o;
    }).catch(function(){ return c && c.ds === ds ? c : { ds:ds, text:"" }; }).then(function(o){ opend = null; return o; });
    return opend;
  }
  /* 日常点検で保存した人に「伝わった」を残す（同じ日・同じ人は1回だけ） */
  function orderSeen(name){
    var ds = ymd(), lk = "tkOrderSeen_" + ds + "_" + name, c = null;
    try { if (localStorage.getItem(lk)) return Promise.resolve(); c = JSON.parse(localStorage.getItem(OK_) || "null"); } catch(e){}
    if (!name || !c || c.ds !== ds || !c.text) return Promise.resolve();
    var app = sekine(); if (!app) return Promise.resolve();
    var o = { seen:{} }; o.seen[ds] = firebase.firestore.FieldValue.arrayUnion(name);
    var p = app.firestore().collection("keijiban").doc("orders").set(o, { merge:true }).then(function(){ try { localStorage.setItem(lk, "1"); } catch(e){} }).catch(function(){});
    return Promise.race([p, new Promise(function(r){ setTimeout(r, 2000); })]);
  }
  /* 今日が誕生日の人（マスタのおぼえた中身から。読み込み0回） */
  function birthdaysToday(){ var c = cached(), md = ymd().slice(5); return ((c && c.bdays) || []).filter(function(x){ return x.md === md; }).map(function(x){ return x.name; }); }
  window.TKC = { master: master, cached: cached, summary: summary, esc: esc, safeKey: safeKey, order: order, orderSeen: orderSeen, birthdaysToday: birthdaysToday, ymd: ymd, VER: "版 12/19-1" };
})();
