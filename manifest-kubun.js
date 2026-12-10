/* =====================================================================
   電子マニフェスト・紙マニフェストの区分（版 12/10-1）
   マスタ管理と点検ラクラクで同じファイルを使う。会社名のデータはここには書かない(GitHubは誰でも見られるため)。
   保存先：master_meta/manifest の1件だけ(読み取りは1回)
     items[{ n:会社名, al:[別の書き方], e:{"2026-04":件数…}(電子), es:[電子の事業場], p:紙の件数(今年度), pl:紙の件数(昨年度), ps:[紙の行先・事業場] }]
     ov[{ k:会社名, s:"電子"|"紙"|"両方" }] … 人が選んで決めたもの(自動より優先)
   ===================================================================== */
(function(){
  var SM = { "ァ":"ア","ィ":"イ","ゥ":"ウ","ェ":"エ","ォ":"オ","ッ":"ツ","ャ":"ヤ","ュ":"ユ","ョ":"ヨ" };
  function norm(s){
    return String(s || "").normalize("NFKC").replace(/株式会社|\(株\)|有限会社|\(有\)|合同会社|\(同\)/g, "").replace(/S\/S$/i, "").replace(/^日立(?=Astemo)/i, "")
      .replace(/[\s・.．,、。\-‐－―()]/g, "").replace(/[ァィゥェォッャュョ]/g, function(c){ return SM[c]; }).toLowerCase();
  }
  var sum = function(o){ return Object.keys(o || {}).reduce(function(a, k){ return a + (Number(o[k]) || 0); }, 0); };
  /* 会社名(旧社名など何個でも)に合うデータを探す。ぴったり同じ → 前の部分が同じ(3文字以上・いちばん長いもの) の順 */
  function find(names, d, exact){
    if (!d || !d.items) return null;
    var keys = []; (names || []).forEach(function(n){ String(n).split(/[／\/]/).concat([n]).forEach(function(x){ var k = norm(x); if (k.length > 1) keys.push(k); }); });
    var best = null, len = 0;
    d.items.forEach(function(x){ (x._k = x._k || [x.n].concat(x.al || []).map(norm)).forEach(function(a){
      keys.forEach(function(k){ var l = a === k ? 1000 + a.length : exact ? 0 : a.length >= 3 && k.indexOf(a) === 0 ? a.length : k.length >= 4 && a.indexOf(k) === 0 ? k.length - 0.5 : 0; if (l > len) { len = l; best = x; } }); }); });
    return best;
  }
  function ovOf(names, d){ var ks = (names || []).map(norm), r = ((d || {}).ov || []).filter(function(o){ return ks.indexOf(norm(o.k)) >= 0; })[0]; return r ? r.s : ""; }
  function auto(x){ if (!x) return ""; var e = sum(x.e) > 0, p = (x.p || 0) > 0; return e && p ? "両方" : e ? "電子" : p || x.pl ? "紙" : ""; }
  function info(names, d){ var x = find(names, d), o = ovOf(names, d); return { s: o || auto(x), x: x, ov: !!o }; }
  var COL = { "電子":["#dbeafe","#1d4ed8","💻 電子"], "紙":["#fef3c7","#92400e","📄 紙"], "両方":["#ede9fe","#6d28d9","💻📄 電子と紙"], "":["#f1f5f9","#64748b","記録なし"] };
  function esc(t){ return String(t == null ? "" : t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function badge(i, big){ var c = COL[i.s] || COL[""]; return '<span style="display:inline-block;white-space:nowrap;border-radius:8px;padding:' + (big ? '3px 10px;font-size:14px' : '2px 8px;font-size:11px') + ';font-weight:700;background:' + c[0] + ';color:' + c[1] + ';">' + c[2] + '</span>'; }
  function detail(i){ var x = i.x, a = []; if (!x) return i.ov ? "（マスタ管理で選んだもの）" : "";
    if (sum(x.e)) a.push("💻 電子：" + (x.es || []).join("・") + "（今年度 " + sum(x.e) + "件）");
    if (x.p) a.push("📄 紙：" + (x.ps || []).join("・") + "（今年度 " + x.p + "件）"); else if (!sum(x.e) && x.pl) a.push("📄 紙：昨年度 " + x.pl + "件（今年度はまだありません）");
    return a.map(esc).join("<br>"); }
  async function load(db){ var s = await db.collection("master_meta").doc("manifest").get(); return s.exists ? s.data() : { items: [], ov: [] }; }
  /* ---------- JWNETのCSV(マニフェスト情報) ---------- */
  function parseCsv(t){ var R = [], r = [], c = "", q = false;
    for (var i = 0; i < t.length; i++){ var h = t[i]; if (q){ if (h === '"'){ if (t[i+1] === '"'){ c += '"'; i++; } else q = false; } else c += h; }
      else if (h === '"') q = true; else if (h === ","){ r.push(c); c = ""; } else if (h === "\n"){ r.push(c.replace(/\r$/, "")); R.push(r); r = []; c = ""; } else c += h; }
    if (c || r.length){ r.push(c.replace(/\r$/, "")); R.push(r); } return R; }
  function decode(buf){ var u = new TextDecoder("utf-8").decode(buf); return u.indexOf("排出事業者の名称") >= 0 ? u.replace(/^﻿/, "") : new TextDecoder("shift_jis").decode(buf); }
  function coOf(s){ var t = String(s || "").normalize("NFKC").trim(); return t.split(/\s+/)[0]; }   // 「○○株式会社 △△工場」→「○○株式会社」
  function readCsv(buf){
    var R = parseCsv(decode(buf)), H = R[0] || [], ix = function(n){ return H.indexOf(n); }, no = ix("マニフェスト番号／予約番号"), dt = ix("引渡し日"), nm = ix("排出事業者の名称"), st = ix("排出事業場の名称");
    if (no < 0 || dt < 0 || nm < 0) throw new Error("JWNETのCSVではないようです");
    return R.slice(1).filter(function(r){ return r[no] && r[nm]; }).map(function(r){ return { no: r[no], m: r[dt].slice(0, 7).replace("/", "-"), n: coOf(r[nm]), s: String(r[st] || "").normalize("NFKC") }; }); }
  /* CSVを足す：月ごとの件数は、前の件数と新しい件数の多いほうにする(同じCSVを2回入れても増えない) */
  function merge(d, rows){
    var seen = {}, by = {}, add = []; rows.forEach(function(r){ if (seen[r.no]) return; seen[r.no] = 1; (by[r.n] = by[r.n] || []).push(r); });
    var G = new Map();
    Object.keys(by).forEach(function(n){ var x = find([n], d, true); if (!x){ x = { n: n.replace(/株式会社|有限会社/g, ""), al: [], e: {}, es: [], p: 0, pl: 0, ps: [] }; d.items.push(x); add.push(x.n); } G.set(x, (G.get(x) || []).concat(by[n])); });
    G.forEach(function(L, x){ var c = {}; x.e = x.e || {}; L.forEach(function(r){ c[r.m] = (c[r.m] || 0) + 1;
        var s = r.s.replace(/株式会社|\(株\)|日立/g, "").replace(/\s+/g, ""); if (norm(s).indexOf(norm(x.n)) === 0) s = s.slice(x.n.replace(/\s+/g, "").length) || "本社"; x.es = x.es || []; if (x.es.length < 8 && x.es.indexOf(s) < 0) x.es.push(s); });
      Object.keys(c).forEach(function(m){ x.e[m] = Math.max(x.e[m] || 0, c[m]); }); });
    return { n: Object.keys(seen).length, add: add }; }
  function clean(d){ return { items: d.items.map(function(x){ return { n: x.n, al: x.al || [], e: x.e || {}, es: x.es || [], p: x.p || 0, pl: x.pl || 0, ps: x.ps || [] }; }), ov: d.ov || [], csvTo: d.csvTo || "", updatedMs: Date.now() }; }
  window.MfKubun = { norm: norm, find: find, info: info, badge: badge, detail: detail, load: load, readCsv: readCsv, merge: merge, clean: clean, sum: sum, STAT: ["電子", "両方", "紙", ""] };
})();
