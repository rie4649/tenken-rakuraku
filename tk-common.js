/* =====================================================================
   点検ラクラク 共通の部品  版 12/16-1
   ・社員と車の一覧は、1日1回だけマスタ管理から読んで、この端末に覚える（どの画面でも同じものを使う）
     → 前は、ホーム・QR・日常点検を開くたびに約70件読んでいた
   ・毎晩スプレッドシートが作る小さいまとめ（tenkenSummary）を読む
   ===================================================================== */
(function(){
  var KEY = "tkMaster_v1";
  function today(){ var d = new Date(); return d.getFullYear() + "-" + (d.getMonth()+1) + "-" + d.getDate(); }
  function cached(){ try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch(e){ return null; } }
  function sekine(){
    var cfg = { apiKey:"AIzaSyD99Mx0MnGpLSQjV7830bS7-gdCBSM9DGY", authDomain:"sekine-store.firebaseapp.com", projectId:"sekine-store",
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
      r[0].forEach(function(d){ var v = d.data(); if (v.name) emp.push({ name:v.name, order:(v.order != null ? v.order : 9999) }); });
      emp.sort(function(a,b){ return a.order - b.order; });
      var staff = emp.map(function(x){ return x.name; }); if (staff[0] !== "未選択") staff.unshift("未選択");
      var vehicles = [], shaken = {};
      r[1].forEach(function(d){ var v = d.data(), disp = (v.nickname || "").trim() || (v.number || "").trim(); if (!disp) return; vehicles.push(disp); if (v.shakenDate) shaken[disp] = v.shakenDate; });
      vehicles.sort(function(a,b){ return a.localeCompare(b, "ja"); });
      if (staff.length < 2 || !vehicles.length) throw new Error("マスタが空です");
      var o = { day: today(), staff: staff, vehicles: vehicles, shaken: shaken, at: Date.now() };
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
  window.TKC = { master: master, cached: cached, summary: summary, esc: esc, safeKey: safeKey, VER: "版 12/16-1" };
})();
