/* وكيل — العميل */
(function(){
  "use strict";
  var API = "https://goymhobiztqmzudzmcsh.supabase.co/functions/v1/agent-api";
  var SUPA = "https://goymhobiztqmzudzmcsh.supabase.co";
  var SUPA_KEY = "sb_publishable_ASdNcCNO3ZP8OmM7vo0sXA_TGs7FnN9";
  var SKEY = "wakeel.session.v1";

  function getSession(){ try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch(e){ return null; } }
  function setSession(s){ try { if(s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch(e){} }
  function fresh(s){ return !!(s && s.access_token && s.expires_at && s.expires_at > Date.now()/1000 + 60); }
  function showGate(msg){
    var g = document.getElementById("gate"); if(!g) return;
    g.hidden = false;
    if(msg){ var m = document.getElementById("loginMsg"); if(m){ m.hidden = false; m.textContent = msg; } }
  }
  function hideGate(){ var g = document.getElementById("gate"); if(g) g.hidden = true; }

  function authFetch(path, body){
    return fetch(SUPA + path, {
      method: "POST",
      headers: { "apikey": SUPA_KEY, "content-type": "application/json" },
      body: JSON.stringify(body)
    }).then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); });
  }

  function signIn(email, pass){
    return authFetch("/auth/v1/token?grant_type=password", { email: email, password: pass }).then(function(res){
      if(!res.ok || !res.j.access_token) throw new Error("الإيميل أو كلمة السر مش مظبوطين");
      var s = { access_token: res.j.access_token, refresh_token: res.j.refresh_token, expires_at: (res.j.expires_at || (Date.now()/1000 + (res.j.expires_in||3600))) };
      setSession(s); return s;
    });
  }

  function refreshSession(s){
    if(!s || !s.refresh_token) return Promise.reject(new Error("مفيش جلسة"));
    return authFetch("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh_token }).then(function(res){
      if(!res.ok || !res.j.access_token) throw new Error("الجلسة انتهت");
      var n = { access_token: res.j.access_token, refresh_token: res.j.refresh_token || s.refresh_token, expires_at: (res.j.expires_at || (Date.now()/1000 + (res.j.expires_in||3600))) };
      setSession(n); return n;
    });
  }

  function token(){
    var s = getSession();
    if(fresh(s)) return Promise.resolve(s.access_token);
    return refreshSession(s).then(function(n){ return n.access_token; });
  }

  var $ = function(s){ return document.querySelector(s); };
  var thread = $("#thread"), intro = $("#intro"), orderEl = $("#order");
  var sendBtn = $("#sendBtn"), micBtn = $("#micBtn"), attachBtn = $("#attachBtn");
  var fileInput = $("#fileInput"), attachInfo = $("#attachInfo"), attachName = $("#attachName");
  var attachDrop = $("#attachDrop"), recState = $("#recState"), stateEl = $("#state");
  var file = null;             // {name, text, chars}
  var busy = false;

  var EXAMPLES = [
    "سعر الدولار النهاردة في مصر وقارنه بالشهر اللي فات",
    "أخبار الذكاء الاصطناعي الأسبوع ده",
    "اعملي خطة فيديو ٣٠ ثانية عن التوفير",
    "احسبلي ١٧٪ ضريبة على ٢٤٥٠ جنيه + ٥٪ مصاريف",
    "لخصلي الملف اللي هبعته في ٥ نقط"
  ];

  /* ---------- utils ---------- */
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function setState(t, live){ stateEl.textContent = t; if(live) stateEl.style.color = "var(--accent)"; else stateEl.style.color = ""; }
  function scrollDown(){ requestAnimationFrame(function(){ window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }); }); }

  function api(body, retried){
    return token().then(function(tk){
      return fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json", "authorization": "Bearer " + tk },
        body: JSON.stringify(body)
      }).then(function(r){
        if((r.status === 401 || r.status === 403) && !retried){
          if(r.status === 403){
            setSession(null);
            showGate("الحساب ده مش صاحب التطبيق — سجّل دخول بحسابك.");
            return handle(r);
          }
          return refreshSession(getSession()).then(function(){ return api(body, true); });
        }
        return handle(r);
      });
    });
  }

  function handle(r){
    return new Promise(function(resolve, reject){
      return r.text().then(function(t){
        var j = null;
        try { j = JSON.parse(t); } catch(e) {}
        if(!r.ok || !j) throw new Error((j && j.error) || ("الخدمة ردت بـ " + r.status));
        if(j.error) reject(new Error(j.error));
        else resolve(j);
      });
    });
  }

  /* ---------- markdown-lite ---------- */
  function md(src){
    var s = esc(src || "");
    var blocks = [];
    s = s.replace(/```([\s\S]*?)```/g, function(_, code){
      blocks.push('<div class="out">' + code.replace(/^\n+|\n+$/g,"") + "</div>");
      return "\u0000B" + (blocks.length-1) + "\u0000";
    });
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    var lines = s.split(/\n/), out = [], list = null;
    function closeList(){ if(list){ out.push("</"+list+">"); list = null; } }
    for(var i=0;i<lines.length;i++){
      var line = lines[i].trim();
      if(!line){ closeList(); continue; }
      var h = line.match(/^#{2,4}\s+(.*)$/);
      if(h){ closeList(); out.push("<h3>"+h[1]+"</h3>"); continue; }
      var ul = line.match(/^[-*•]\s+(.*)$/);
      var ol = line.match(/^\d+[.)]\s+(.*)$/);
      if(ul){ if(list!=="ul"){ closeList(); out.push("<ul>"); list="ul"; } out.push("<li>"+ul[1]+"</li>"); continue; }
      if(ol){ if(list!=="ol"){ closeList(); out.push("<ol>"); list="ol"; } out.push("<li>"+ol[1]+"</li>"); continue; }
      closeList(); out.push("<p>"+line+"</p>");
    }
    closeList();
    var html = out.join("");
    html = html.replace(/\u0000B(\d+)\u0000/g, function(_, n){ return blocks[+n]; });
    return html;
  }

  /* ---------- code tool (client) ---------- */
  function runJs(code){
    return new Promise(function(resolve){
      var body = "self.onmessage=function(){" +
        "try{self.fetch=undefined;self.XMLHttpRequest=undefined;self.WebSocket=undefined;self.EventSource=undefined;self.importScripts=undefined;self.indexedDB=undefined;self.caches=undefined;self.navigator=undefined}catch(e){}" +
        "var out=[];var log=function(){var a=[].slice.call(arguments).map(function(x){try{return (typeof x==='object')?JSON.stringify(x):String(x)}catch(e){return String(x)}});out.push(a.join(' '))};" +
        "console.log=log;console.info=log;console.warn=log;" +
        "try{var r=(function(){" + code + "})();" +
        "self.postMessage({ok:true,out:out.join('\\n'),value:(r===undefined?'':(typeof r==='object'?JSON.stringify(r,null,0):String(r)))})}" +
        "catch(err){self.postMessage({ok:false,err:String((err&&err.message)||err)})}};";
      var url = URL.createObjectURL(new Blob([body], { type: "text/javascript" }));
      var w;
      try { w = new Worker(url); } catch(e){ resolve({ ok:false, err:"المتصفح مش سامح بتشغيل الكود" }); return; }
      var timer = setTimeout(function(){ try{w.terminate()}catch(e){} resolve({ ok:false, err:"الكود خد أكتر من ٦ ثواني" }); }, 6000);
      w.onmessage = function(e){ clearTimeout(timer); try{w.terminate()}catch(_){} resolve(e.data); };
      w.onerror = function(e){ clearTimeout(timer); try{w.terminate()}catch(_){} resolve({ ok:false, err:String((e && e.message) || "خطأ في الكود") }); };
      w.postMessage("go");
    });
  }

  window.__runJs = runJs; // للاختبار فقط

  /* ---------- pdf / file ---------- */
  function loadPdf(){
    if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise(function(res, rej){
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
      s.onload = function(){
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"; } catch(e){}
        res(window.pdfjsLib);
      };
      s.onerror = function(){ rej(new Error("مش قادر أحمّل قارئ PDF")); };
      document.head.appendChild(s);
    });
  }

  function readPdf(f){
    return loadPdf().then(function(pdfjs){
      return f.arrayBuffer().then(function(buf){
        return pdfjs.getDocument({ data: buf }).promise;
      }).then(function(doc){
        var pages = Math.min(doc.numPages, 20), chunks = [], i = 1;
        function next(){
          if(i > pages) return chunks;
          return doc.getPage(i).then(function(p){
            return p.getTextContent().then(function(tc){
              chunks.push(tc.items.map(function(it){ return it.str; }).join(" "));
              i++; return next();
            });
          });
        }
        return Promise.resolve(next()).then(function(){
          return { text: chunks.join("\n").replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n").trim(), pages: doc.numPages };
        });
      });
    });
  }

  function handleFile(f){
    if(!f) return;
    setState("بيقرا الملف…", true);
    var p;
    if(/\.pdf$/i.test(f.name) || f.type === "application/pdf") p = readPdf(f);
    else p = f.text().then(function(t){ return { text: t, pages: 0 }; });
    p.then(function(r){
      var text = (r.text || "").slice(0, 24000);
      if(!text.trim()) throw new Error("الملف مفيهوش نص مقروء (يمكن صورة ممسوحة)");
      file = { name: f.name, text: text, chars: text.length, pages: r.pages || 0 };
      attachName.textContent = f.name + " · " + text.length.toLocaleString("ar-EG") + " حرف";
      attachInfo.hidden = false;
      setState("جاهز");
    }).catch(function(err){
      setState("جاهز");
      addError("مش قادر أقرا الملف: " + err.message);
    });
  }

  /* ---------- voice ---------- */
  var rec = null, chunks = [], recording = false;

  function toggleMic(){
    if(recording){ if(rec && rec.state !== "inactive") rec.stop(); return; }
    if(!navigator.mediaDevices || !window.MediaRecorder){ addError("المتصفح ده مش بيسجل صوت"); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream){
      var mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus"
               : (MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "");
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks = []; recording = true;
      micBtn.classList.add("on"); recState.hidden = false; setState("بيسمع…", true);
      rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function(){
        recording = false; micBtn.classList.remove("on"); recState.hidden = true;
        stream.getTracks().forEach(function(t){ t.stop(); });
        var blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if(blob.size < 1200){ setState("جاهز"); return; }
        setState("بيفرّغ الكلام…", true);
        var fr = new FileReader();
        fr.onload = function(){
          var b64 = String(fr.result).split(",")[1] || "";
          api({ action: "transcribe", audio: b64, mime: rec.mimeType || "audio/webm" })
            .then(function(r){
              setState("جاهز");
              if(r.text){ orderEl.value = r.text; autoGrow(); orderEl.focus(); }
              else addError("مسمعتش كلام واضح، جرّب تاني");
            })
            .catch(function(e){ setState("جاهز"); addError("التفريغ فشل: " + e.message); });
        };
        fr.readAsDataURL(blob);
      };
      rec.start();
    }).catch(function(){
      setState("جاهز");
      addError("محتاج إذن الميكروفون من المتصفح");
    });
  }

  function speak(text){
    try {
      var u = new SpeechSynthesisUtterance(String(text).replace(/[#*`_>]/g,"").slice(0, 3000));
      u.lang = "ar-EG"; u.rate = 1;
      var vs = speechSynthesis.getVoices() || [];
      var ar = vs.filter(function(v){ return /ar/i.test(v.lang); });
      if(ar.length) u.voice = ar[0];
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch(e){ addError("الصوت مش متاح على المتصفح ده"); }
  }

  /* ---------- rendering ---------- */
  function clearIntro(){ if(intro && intro.parentNode){ intro.parentNode.removeChild(intro); } }

  function addUser(text){
    clearIntro();
    var d = document.createElement("div");
    d.className = "turn";
    d.innerHTML = '<div class="msg-user">' + esc(text) + "</div>";
    thread.appendChild(d); scrollDown();
    return d;
  }

  function addError(msg){
    clearIntro();
    var d = document.createElement("div");
    d.className = "card err";
    d.textContent = msg;
    thread.appendChild(d); scrollDown();
  }

  function agentTurn(){
    var d = document.createElement("div");
    d.className = "turn";
    d.innerHTML = '<div class="card plan" hidden>' +
        '<div class="plan-head"><span class="ttl"></span><span class="badge"></span></div>' +
        '<ol class="steps"></ol></div>' +
      '<div class="card think"><div class="typing"><i></i><i></i><i></i><span class="lbl">بيفكر…</span></div></div>' +
      '<div class="card answer-card" hidden><div class="answer"></div><div class="sources"></div>' +
        '<div class="acts"><button class="act listen">🔊 اسمع</button><button class="act copy">⧉ انسخ</button>' +
        '<button class="act share">↗ شارك</button></div>' +
        '<div class="note"></div></div>';
    thread.appendChild(d); scrollDown();
    return d;
  }

  function renderPlan(turn, plan){
    var box = turn.querySelector(".plan");
    box.hidden = false;
    turn.querySelector(".think .lbl").textContent = "بينفّذ الخطوات…";
    turn.querySelector(".plan-head .ttl").textContent = plan.title || "فهمت الطلب";
    turn.querySelector(".plan-head .badge").textContent = (plan.steps || []).length
      ? (plan.steps.length.toLocaleString("ar-EG") + " خطوة") : "على طول";
    var ol = turn.querySelector(".steps");
    ol.innerHTML = "";
    (plan.steps || []).forEach(function(s, i){
      var li = document.createElement("li");
      li.className = "step"; li.dataset.state = "wait"; li.dataset.i = i;
      li.innerHTML = '<span class="dot"></span><span class="label">' + esc(s.label || "") + '</span><span class="meta"></span>';
      ol.appendChild(li);
    });
    scrollDown();
  }

  function stepEl(turn, i){ return turn.querySelector('.step[data-i="' + i + '"]'); }

  function renderAnswer(turn, res){
    var think = turn.querySelector(".think"); if(think) think.remove();
    var card = turn.querySelector(".answer-card");
    card.hidden = false;
    card.querySelector(".answer").innerHTML = md(res.answer || "مفيش رد.");
    var src = card.querySelector(".sources");
    src.innerHTML = "";
    (res.sources || []).slice(0, 6).forEach(function(s){
      var a = document.createElement("a");
      a.className = "src"; a.href = s.url; a.target = "_blank"; a.rel = "noopener";
      a.textContent = (s.title || s.url || "").slice(0, 46);
      src.appendChild(a);
    });
    var note = card.querySelector(".note");
    var bits = [];
    if(res.confidence) bits.push("الثقة: " + res.confidence);
    if(res.note) bits.push(res.note);
    bits.push("وكيل بيفكر بموديل مجاني — راجع الروابط قبل ما تعتمد على أي رقم.");
    note.textContent = bits.join(" · ");

    card.querySelector(".listen").onclick = function(){ speak(res.answer || ""); };
    card.querySelector(".copy").onclick = function(){
      var btn = this;
      navigator.clipboard.writeText(res.answer || "").then(function(){ btn.textContent = "✓ اتنسخ"; setTimeout(function(){ btn.textContent = "⧉ انسخ"; }, 1600); });
    };
    card.querySelector(".share").onclick = function(){
      var txt = res.answer || "";
      if(navigator.share) navigator.share({ text: txt }).catch(function(){});
      else navigator.clipboard.writeText(txt);
    };
    scrollDown();
  }

  /* ---------- the step runner ---------- */
  var RKEY = "wakeel.run.v1";
  var current = null;   // { runId, turn, state }

  function renderRun(turn, st) {
    var box = turn.querySelector(".plan");
    box.hidden = false;
    turn.querySelector(".plan-head .ttl").textContent = st.goal.length > 60 ? st.goal.slice(0, 60) + "…" : st.goal;
    var done = st.steps.filter(function (s) { return s.state === "done" || s.state === "fail"; }).length;
    turn.querySelector(".plan-head .badge").textContent = done.toLocaleString("ar-EG") + " / " + st.steps.length.toLocaleString("ar-EG");
    var bar = turn.querySelector(".bar");
    if (bar) bar.style.width = (st.steps.length ? Math.round(done * 100 / st.steps.length) : 0) + "%";
    var ol = turn.querySelector(".steps");
    ol.innerHTML = "";
    st.steps.forEach(function (s) {
      var li = document.createElement("li");
      li.className = "step";
      li.dataset.state = s.state === "run" ? "run" : s.state === "done" ? "done" : s.state === "fail" ? "fail" : "wait";
      li.innerHTML = '<span class="dot"></span><span class="label">' + esc(s.n.toLocaleString("ar-EG") + ". " + s.label) +
        '</span><span class="meta">' + esc(s.note || "") + "</span>";
      ol.appendChild(li);
    });
    var st2 = turn.querySelector(".runstate");
    if (st2) st2.textContent = st.status === "running" ? "بينفّذ…"
      : st.status === "answering" ? "بيكتب الرد…"
      : st.status === "waiting" ? ("الموديل المجاني وصل حده دلوقتي — هنكمّل لوحدنا بعد " + Math.max(1, Math.ceil(st.waitingFor || 60)) + " ثانية")
      : st.status === "paused" ? "متوقف" : "خلص";
    scrollDown();
  }

  function newTurnForRun(goal) {
    var turn = agentTurn();
    var card = turn.querySelector(".plan");
    card.innerHTML = '<div class="plan-head"><span class="ttl"></span><span class="badge"></span></div>' +
      '<div class="progress"><i class="bar"></i></div>' +
      '<ol class="steps"></ol>' +
      '<div class="runfoot"><span class="runstate"></span><button class="act pause">إيقاف مؤقت</button></div>';
    card.querySelector(".pause").onclick = function () {
      if (!current) return;
      api({ action: "run.cancel", runId: current.runId }).then(function (r) {
        if (r.state) { renderRun(current.turn, r.state); current = null; setState("متوقف"); }
      });
    };
    return turn;
  }

  function runClientStep(step, fileRef) {
    if (step.tool === "calc") {
      var code = (step.args && (step.args.code || step.args.js || step.args.expr)) || "";
      return runJs(code).then(function (r) {
        return { ok: !!r.ok, output: r.ok ? (r.out ? r.out + (r.value ? "\n" + r.value : "") : r.value) : r.err, code: code };
      });
    }
    if (step.tool === "file") {
      if (!fileRef) return Promise.resolve({ ok: false, error: "مفيش ملف مرفوع" });
      return Promise.resolve({ ok: true, chars: fileRef.chars, name: fileRef.name });
    }
    return Promise.resolve({ ok: true });
  }

  function waitAndResume(c, st) {
    var ms = Math.max(3000, (st.retryAt || 0) - Date.now() + 1500);
    setState("مستني الموديل…", true);
    return new Promise(function (res) { setTimeout(res, ms); }).then(function () { return advance(); });
  }

  function advance() {
    if (!current) return Promise.resolve();
    var c = current;
    setState("بينفّذ…", true);
    return api({ action: "run.step", runId: c.runId }).then(function (r) {
      if (r.error) throw new Error(r.error);
      var st = r.state;
      if (st) renderRun(c.turn, st);
      if (r.needsClient) {
        return runClientStep(r.needsClient, c.file).then(function (res) {
          return api({ action: "run.step", runId: c.runId, clientResult: res });
        }).then(function (r2) {
          if (r2.error) throw new Error(r2.error);
          if (r2.state) renderRun(c.turn, r2.state);
          return advance();
        });
      }
      if (st.status === "answering") return finish(c);
      if (st.status === "waiting") return waitAndResume(c, st);
      if (st.status === "running") return advance();
      return null;
    });
  }

  function finish(c) {
    setState("بيكتب الرد…", true);
    return api({ action: "run.answer", runId: c.runId }).then(function (r) {
      if (r.error) throw new Error(r.error);
      renderRun(c.turn, r);
      renderAnswer(c.turn, { answer: r.answer, sources: r.sources, confidence: r.confidence, note: "" });
      try { localStorage.removeItem(RKEY); } catch (e) {}
      setState("جاهز"); busy = false; sendBtn.disabled = false;
      current = null;
    });
  }

  function startRun(text) {
    if (busy || !text.trim()) return;
    busy = true; sendBtn.disabled = true; setState("بيفكر…", true);
    var attached = file;
    addUser(text);
    var turn = newTurnForRun(text);
    api({ action: "run.start", order: text, maxSteps: 100, file: attached ? { name: attached.name, chars: attached.chars, excerpt: attached.text.slice(0, 1500) } : null })
      .then(function (st) {
        current = { runId: st.runId, turn: turn, file: attached };
        try { localStorage.setItem(RKEY, JSON.stringify({ runId: st.runId, goal: text })); } catch (e) {}
        renderRun(turn, st);
        return advance();
      })
      .catch(function (err) { failTurn(turn, err); });
  }

  function failTurn(turn, err) {
    var think = turn.querySelector(".think"); if (think) think.remove();
    var m = String(err.message || err);
    if (/مفتاح الموديل/.test(m)) m = "وكيل لسه مش مظبوط على السيرفر (مفتاح الموديل مش متسجّل). جرّب تاني بعد شوية.";
    else if (/429|حد اليوم|مشغول/.test(m)) m = "خلص حد اليوم أو الموديل مشغول. استنى شوية أو كمّل بكرة.";
    var card = document.createElement("div");
    card.className = "card err";
    card.textContent = "مش عارف أكمّل: " + m;
    turn.appendChild(card);
    setState("حصلت مشكلة"); busy = false; sendBtn.disabled = false; current = null;
    try { localStorage.removeItem(RKEY); } catch (e) {}
    scrollDown();
  }

  function resumeRun() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(RKEY) || "null"); } catch (e) {}
    if (!saved || !saved.runId) return;
    clearIntro();
    var turn = newTurnForRun(saved.goal || "رحلة");
    api({ action: "run.get", runId: saved.runId }).then(function (r) {
      if (!r.state) { localStorage.removeItem(RKEY); return; }
      var st = r.state;
      renderRun(turn, st);
      current = { runId: saved.runId, turn: turn, file: null };
      busy = true; sendBtn.disabled = true;
      if (st.status === "done") { renderAnswer(turn, { answer: st.answer, sources: st.sources, confidence: st.confidence, note: "" }); busy = false; sendBtn.disabled = false; current = null; localStorage.removeItem(RKEY); return; }
      if (st.status === "paused") { setState("متوقف"); busy = false; sendBtn.disabled = false; return; }
      if (st.status === "answering") return finish(current);
      if (st.status === "waiting") return waitAndResume(current, st);
      return advance();
    }).catch(function (e) { failTurn(turn, e); });
  }

  /* ---------- composer ---------- */
  function autoGrow(){ orderEl.style.height = "auto"; orderEl.style.height = Math.min(orderEl.scrollHeight, 120) + "px"; }

  sendBtn.addEventListener("click", function(){
    var t = orderEl.value.trim();
    if(!t || busy) return;
    orderEl.value = ""; autoGrow();
    startRun(t);
  });
  orderEl.addEventListener("input", autoGrow);
  orderEl.addEventListener("keydown", function(e){
    if(e.key === "Enter" && !e.shiftKey && !e.isComposing){ e.preventDefault(); sendBtn.click(); }
  });
  micBtn.addEventListener("click", toggleMic);
  attachBtn.addEventListener("click", function(){ fileInput.click(); });
  fileInput.addEventListener("change", function(){ handleFile(fileInput.files && fileInput.files[0]); fileInput.value = ""; });
  attachDrop.addEventListener("click", function(){ file = null; attachInfo.hidden = true; });
  $("#newRun").addEventListener("click", function(){ location.reload(); });

  var chips = $("#chips");
  EXAMPLES.forEach(function(x){
    var b = document.createElement("button");
    b.className = "chip"; b.type = "button"; b.textContent = x;
    b.onclick = function(){ orderEl.value = x; autoGrow(); orderEl.focus(); };
    chips.appendChild(b);
  });

  // gate
  var loginForm = document.getElementById("loginForm");
  if(loginForm){
    loginForm.addEventListener("submit", function(e){
      e.preventDefault();
      var msg = document.getElementById("loginMsg");
      var btn = document.getElementById("loginBtn");
      btn.disabled = true; if(msg) msg.hidden = true;
      signIn(document.getElementById("email").value.trim(), document.getElementById("password").value)
        .then(function(){ hideGate(); setState("جاهز"); })
        .catch(function(err){ if(msg){ msg.hidden = false; msg.textContent = err.message; } })
        .then(function(){ btn.disabled = false; });
    });
  }
  var forgot = document.getElementById("forgotBtn");
  if(forgot){
    forgot.addEventListener("click", function(){
      var em = document.getElementById("email").value.trim();
      var msg = document.getElementById("loginMsg");
      if(!em){ if(msg){ msg.hidden = false; msg.textContent = "اكتب الإيميل الأول."; } return; }
      authFetch("/auth/v1/recover", { email: em }).then(function(){
        if(msg){ msg.hidden = false; msg.textContent = "بعتنالك لينك إعادة تعيين على الإيميل."; }
      }).catch(function(){ if(msg){ msg.hidden = false; msg.textContent = "مش قادر أبعت اللينك دلوقتي."; } });
    });
  }

  if(getSession() && fresh(getSession())){ hideGate(); setTimeout(resumeRun, 300); } else showGate();

  if(location.hash && location.hash.length > 2){
    var q = decodeURIComponent(location.hash.slice(1));
    setTimeout(function(){ startRun(q); }, 200);
  }
})();
