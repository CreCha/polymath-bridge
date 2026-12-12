/* PolyMath-Bridge MVP — όλα τρέχουν στη συσκευή. Κανένα αίτημα δικτύου πέρα από τα αρχεία της εφαρμογής. */
(function () {
  "use strict";
  const C = window.PMB_CONTENT;
  const $app = document.getElementById("app");
  const ICONS = ["🦊", "🐢", "🦉", "🐬", "🦁", "🐝", "🐸", "🦋", "🐘", "🐧", "🦒", "🐙"];
  const SKILLS = [
    { id: "count", el: "Αρίθμηση" },
    { id: "pv", el: "Θεσιακή αξία" },
    { id: "ops", el: "Πράξεις" },
    { id: "fr", el: "Κλάσματα" }
  ];

  /* ---------- Αποθήκευση: μόνο IndexedDB στη συσκευή ---------- */
  const DB = (function () {
    let db = null; const mem = {};
    function open() {
      return new Promise(res => {
        try {
          const r = indexedDB.open("pmb", 1);
          r.onupgradeneeded = () => { r.result.createObjectStore("kv"); };
          r.onsuccess = () => { db = r.result; res(); };
          r.onerror = () => res();
        } catch (e) { res(); }
      });
    }
    function tx(mode) { return db.transaction("kv", mode).objectStore("kv"); }
    return {
      open,
      get(k) {
        if (!db) return Promise.resolve(mem[k]);
        return new Promise(res => { const r = tx("readonly").get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); });
      },
      set(k, v) {
        if (!db) { mem[k] = v; return Promise.resolve(); }
        return new Promise(res => { const r = tx("readwrite").put(v, k); r.onsuccess = r.onerror = () => res(); });
      },
      clear() {
        if (!db) { Object.keys(mem).forEach(k => delete mem[k]); return Promise.resolve(); }
        return new Promise(res => { const r = tx("readwrite").clear(); r.onsuccess = r.onerror = () => res(); });
      }
    };
  })();

  /* ---------- Βοηθητικά ---------- */
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shuffle = (arr, seed) => { // σταθερή ανακατωσιά, ίδια σειρά κάθε φορά
    const a = arr.slice(); let s = seed || 7;
    for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const fracEl = (a, b) => h("span", { class: "frac", "aria-label": a + " / " + b }, h("span", { class: "n" }, String(a)), h("span", { class: "d" }, String(b)));
  const fracInline = (a, b) => `<span class="ifrac">${a}/${b}</span>`;

  /* Ήχος: προσωρινά σύνθεση φωνής της συσκευής, μέχρι να μπουν οι ηχογραφήσεις της κοινότητας */
  /* Φωνή: 1) ηχογράφηση της κοινότητας (αν υπάρχει στη συσκευή), 2) η καλύτερη φωνή της συσκευής */
  const cleanSpeech = text => String(text).replace(/<[^>]+>/g, "").replace(/(\d+)\/(\d+)/g, "$1 / $2").replace(/\s+/g, " ").trim();
  const recKey = (lang, text) => { const s = lang + "|" + cleanSpeech(text); let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return lang + ":" + (x >>> 0).toString(36); };
  let REC = new Set(); let player = null;
  // Κλάσματα με λέξεις, ώστε η φωνή να λέει «ένα δεύτερο» και όχι «ένα δύο»
  const FR = {
    el: { n: ["", "ένα", "δύο", "τρία", "τέσσερα", "πέντε", "έξι", "επτά", "οκτώ", "εννέα"],
      one: { 2: "δεύτερο", 3: "τρίτο", 4: "τέταρτο", 5: "πέμπτο", 6: "έκτο", 7: "έβδομο", 8: "όγδοο", 9: "ένατο", 16: "δέκατο έκτο" },
      many: { 2: "δεύτερα", 3: "τρίτα", 4: "τέταρτα", 5: "πέμπτα", 6: "έκτα", 7: "έβδομα", 8: "όγδοα", 9: "ένατα", 16: "δέκατα έκτα" } },
    ar: { n: ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"],
      one: { 2: "نصف", 3: "ثلث", 4: "ربع", 5: "خمس", 6: "سدس", 7: "سبع", 8: "ثمن", 9: "تسع" },
      two: { 2: "نصفان", 3: "ثلثان", 4: "ربعان", 5: "خمسان", 6: "سدسان", 7: "سبعان", 8: "ثمنان", 9: "تسعان" },
      many: { 3: "أثلاث", 4: "أرباع", 5: "أخماس", 6: "أسداس", 7: "أسباع", 8: "أثمان", 9: "أتساع" } },
    fa: { n: ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"],
      ord: { 2: "دوم", 3: "سوم", 4: "چهارم", 5: "پنجم", 6: "ششم", 7: "هفتم", 8: "هشتم", 9: "نهم", 16: "شانزدهم" } }
  };
  function fracWords(a, b, lang) {
    a = +a; b = +b; const F = FR[lang];
    if (!F || !F.n[a]) return a + " / " + b;
    if (lang === "el") { const d = a === 1 ? F.one[b] : F.many[b]; return d ? F.n[a] + " " + d : a + " / " + b; }
    if (lang === "fa") return F.ord[b] ? F.n[a] + " " + F.ord[b] : a + " / " + b;
    if (a === 1 && F.one[b]) return F.one[b];
    if (a === 2 && F.two[b]) return F.two[b];
    return F.many[b] ? F.n[a] + " " + F.many[b] : a + " / " + b;
  }
  const speechText = (text, lang) => String(text).replace(/<[^>]+>/g, "").replace(/(\d+)\s*\/\s*(\d+)/g, (m, a, b) => fracWords(a, b, lang)).replace(/\s+/g, " ").trim();
  function voicesReady() {
    return new Promise(res => {
      try {
        if (speechSynthesis.getVoices().length) return res();
        const done = () => { speechSynthesis.removeEventListener && speechSynthesis.removeEventListener("voiceschanged", done); res(); };
        speechSynthesis.addEventListener ? speechSynthesis.addEventListener("voiceschanged", done) : (speechSynthesis.onvoiceschanged = done);
        setTimeout(res, 900);
      } catch (e) { res(); }
    });
  }
  function bestVoice(lang) {
    try {
      const want = C.languages[lang].speech.toLowerCase(), base = want.split("-")[0];
      const vs = speechSynthesis.getVoices().filter(v => v.lang && v.lang.toLowerCase().replace("_", "-").split("-")[0] === base);
      return vs.find(v => v.lang.toLowerCase().replace("_", "-") === want && v.localService) || vs.find(v => v.localService) || vs[0] || null;
    } catch (e) { return null; }
  }
  function toast(txt) {
    const tEl = h("div", { role: "status", style: "position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#1b2740;color:#fff;padding:8px 16px;border-radius:20px;font-size:18px;z-index:60;direction:ltr" }, txt);
    document.body.append(tEl); setTimeout(() => tEl.remove(), 1800);
  }
  function ttsSay(text, lang) {
    return new Promise(async done => {
      try {
        if (!("speechSynthesis" in window)) return done();
        speechSynthesis.cancel();
        await voicesReady();
        const v = bestVoice(lang);
        // Χωρίς φωνή για αυτή τη γλώσσα: σιωπή, όχι λάθος προφορά από φωνή άλλης γλώσσας
        if (!v) { toast("🔇 " + C.languages[lang].name); return done(); }
        const txt = speechText(text, lang), u = new SpeechSynthesisUtterance(txt);
        u.lang = v.lang; u.voice = v; u.rate = 0.9;
        u.onend = u.onerror = () => done();
        setTimeout(done, 1500 + txt.length * 110);
        speechSynthesis.speak(u);
      } catch (e) { done(); }
    });
  }
  // Ενσωματωμένα ηχητικά (audio/<γλώσσα>/<κλειδί>.mp3): μιλάει αραβικά/φαρσί σε κάθε συσκευή, και χωρίς ίντερνετ
  let BUNDLE = new Set(), LISTGEN = 0;
  // Ένα αρχείο ανά γλώσσα (voices-ar.json, voices-fa.json): κλειδί → ήχος mp3
  const PACK = {};
  async function loadPack(l) {
    if (PACK[l] !== undefined) return PACK[l];
    PACK[l] = null;
    try { PACK[l] = await (await fetch("voices-" + l + ".json")).json(); for (const k of Object.keys(PACK[l])) BUNDLE.add(k); } catch (e) { PACK[l] = undefined; }
    return PACK[l];
  }
  async function loadBundle() { await Promise.all(["ar", "fa"].map(loadPack)); }
  function playUrl(src, revoke) {
    return new Promise(done => {
      try { speechSynthesis.cancel(); } catch (e) { }
      try { if (player) { player.onpause = null; player.pause(); } } catch (e) { }
      const a = new Audio(src); player = a;
      const fin = ok => { a.onended = a.onerror = a.onpause = null; if (revoke) URL.revokeObjectURL(src); done(ok); };
      a.onended = () => fin(true); a.onpause = () => fin(true); a.onerror = () => fin(false);
      a.play().catch(() => fin(false));
    });
  }
  function stopSound() { LISTGEN++; try { speechSynthesis.cancel(); } catch (e) { } try { if (player) player.pause(); } catch (e) { } }
  async function say(text, lang) {
    const k = recKey(lang, text);
    if (REC.has(k)) {
      try { const blob = await DB.get("rec:" + k); if (blob && await playUrl(URL.createObjectURL(blob), true)) return; } catch (e) { }
    }
    const bk = lang + "/" + k;
    if (BUNDLE.has(bk)) {
      // Ελληνικά: προτιμά τη φωνή της συσκευής αν υπάρχει. Αραβικά/φαρσί: πάντα τα ενσωματωμένα.
      let useDevice = false;
      if (lang === "el") { try { await voicesReady(); useDevice = !!bestVoice("el"); } catch (e) { } }
      if (!useDevice && PACK[lang] && await playUrl(PACK[lang][bk])) return;
    }
    return ttsSay(text, lang);
  }
  // Λέει φράσεις τη μία μετά την άλλη· σταματά αν αλλάξει οθόνη ή ξεκινήσει άλλος ήχος
  async function sayList(items) {
    const my = ++LISTGEN, tok = SCREEN;
    for (const [tx, l] of items) {
      if (my !== LISTGEN || tok !== SCREEN) return;
      await say(tx, l);
      await new Promise(r => setTimeout(r, 250));
    }
  }
  try { speechSynthesis.onvoiceschanged = () => { }; speechSynthesis.getVoices(); } catch (e) { }
  let actx = null;
  function tone(f, t0, dur, vol, type) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0, actx.currentTime + t0);
    g.gain.linearRampToValueAtTime(vol, actx.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t0 + dur);
    o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + dur + 0.05);
  }
  function beep(ok, big) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (ok) { tone(660, 0, 0.18, 0.08, "triangle"); tone(880, 0.09, 0.22, 0.08, "triangle"); if (big) tone(1320, 0.2, 0.35, 0.06, "triangle"); }
      else tone(240, 0, 0.25, 0.06, "sine");
    } catch (e) { }
  }
  const reduceMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  function confetti(n) {
    if (reduceMotion()) return;
    const box = h("div", { class: "confetti", "aria-hidden": "true" });
    const cols = ["#d9702a", "#1d3a66", "#8db4e0", "#f0a43a", "#2e7d32"];
    for (let i = 0; i < (n || 36); i++) {
      const s = h("i", { style: `left:${Math.random() * 100}%;background:${cols[i % cols.length]};--dx:${(Math.random() - 0.5) * 240}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 0.25}s` });
      box.append(s);
    }
    document.body.append(box); setTimeout(() => box.remove(), 1800);
  }
  function celebrate(addStar) {
    beep(true, true); confetti(); try { navigator.vibrate && navigator.vibrate(30); } catch (e) { }
    if (addStar && S.profile) { S.profile.stars = (S.profile.stars || 0) + 1; const st = document.querySelector(".stars"); if (st) { st.lastChild.textContent = " " + S.profile.stars; st.setAttribute("aria-label", "Αστέρια " + S.profile.stars); st.classList.remove("bump"); void st.offsetWidth; st.classList.add("bump"); } }
  }
  const starsChip = () => h("span", { class: "stars", "aria-label": "Αστέρια " + ((S.profile && S.profile.stars) || 0) }, "⭐", " " + ((S.profile && S.profile.stars) || 0));
  const speakBtn = (text, lang, label) => h("button", { class: "icon-btn", "aria-label": label || "Άκουσε", onclick: () => { LISTGEN++; say(text, lang); } }, "🔊");

  /* ---------- Οδηγός-χαρακτήρας «Μπρι» (πρωτότυπος, SVG) ---------- */
  function guide(mood, size) {
    size = size || 64; mood = mood || "happy";
    const id = "b" + (++GID);
    const wrap = h("span", { class: "guide " + mood, "aria-hidden": "true" });
    const mouth = mood === "think" ? '<ellipse cx="50" cy="67" rx="4" ry="5" fill="#1d3a66"/>'
      : mood === "cheer" ? '<path d="M37 61 Q50 82 63 61 Z" fill="#1d3a66"/><path d="M43 70 Q50 76 57 70" fill="#ff7a8a"/>'
      : '<path d="M38 62 Q50 73 62 62" stroke="#1d3a66" stroke-width="4" fill="none" stroke-linecap="round"/>';
    const arms = mood === "cheer"
      ? `<path d="M20 54 Q8 44 7 28" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M80 54 Q92 44 93 28" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round" fill="none"/><text x="80" y="16" font-size="15">✨</text><text x="2" y="18" font-size="11">⭐</text>`
      : mood === "think" ? `<path d="M20 62 L10 72" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round"/><path d="M80 60 Q90 52 70 50" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round" fill="none"/>`
      : `<path d="M20 62 L9 70" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round"/><path d="M80 62 L91 70" stroke="url(#${id}a)" stroke-width="9" stroke-linecap="round"/>`;
    const px = mood === "think" ? -2 : 1, py = mood === "think" ? -2 : 1;
    wrap.innerHTML = `<svg viewBox="0 0 100 100" width="${size}" height="${size}"><defs>
      <radialGradient id="${id}g" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#ffb55e"/><stop offset=".6" stop-color="#ee8a2e"/><stop offset="1" stop-color="#cf6516"/></radialGradient>
      <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f39a40"/><stop offset="1" stop-color="#d06a1c"/></linearGradient></defs>
      <ellipse cx="50" cy="93" rx="30" ry="4.5" fill="#1d3a66" opacity=".15"/>
      ${arms}
      <ellipse cx="37" cy="88" rx="9" ry="5" fill="#cf6516"/><ellipse cx="63" cy="88" rx="9" ry="5" fill="#cf6516"/>
      <path d="M14 86 Q12 20 50 18 Q88 20 86 86 Q50 92 14 86 Z" fill="url(#${id}g)" stroke="#c45f15" stroke-width="2.5"/>
      <path d="M34 22 Q36 8 46 14" stroke="#cf6516" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M27 86 Q26 55 50 53 Q74 55 73 86 Q50 90 27 86 Z" fill="#fff4e8"/>
      <path d="M26 32 Q24 26 32 24" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
      <path d="M29 37 Q37 31 45 36" stroke="#1d3a66" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M55 36 Q63 31 71 37" stroke="#1d3a66" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="38" cy="46" r="8.5" fill="#fff" stroke="#e0e6f0"/><circle cx="62" cy="46" r="8.5" fill="#fff" stroke="#e0e6f0"/>
      <circle cx="${38 + px}" cy="${46 + py}" r="4.5" fill="#1d3a66"/><circle cx="${62 + px}" cy="${46 + py}" r="4.5" fill="#1d3a66"/>
      <circle cx="${39.5 + px}" cy="${44.5 + py}" r="1.6" fill="#fff"/><circle cx="${63.5 + px}" cy="${44.5 + py}" r="1.6" fill="#fff"/>
      ${mouth}<ellipse cx="26" cy="58" rx="5" ry="3.5" fill="#ff8f9a" opacity=".6"/><ellipse cx="74" cy="58" rx="5" ry="3.5" fill="#ff8f9a" opacity=".6"/></svg>`;
    return wrap;
  }
  // Φύλλο ανατροφοδότησης στο κάτω μέρος (άμεσο, με ήχο και χαρακτήρα)
  function closeSheet() { document.querySelectorAll(".sheet").forEach(s => s.remove()); }
  function sheet(ok, extra, onGo) {
    closeSheet();
    const lang = S.lang || "el", U = C.ui[lang] || C.ui.el;
    const go = h("button", { class: "go", "aria-label": ok ? "Συνέχεια" : "Εντάξει", onclick: () => { closeSheet(); onGo && onGo(); } }, ok ? "▶️" : "👌");
    const box = h("div", { class: "sheet " + (ok ? "ok" : "bad"), role: "status", dir: "ltr" },
      h("div", { class: "wrap", dir: "ltr" }, guide(ok ? "cheer" : "think", 72),
        h("div", { class: "msg" }, h("b", { lang: "el", dir: "ltr" }, ok ? C.ui.el.bravo : C.ui.el.again), lang !== "el" ? h("span", { lang, dir: "rtl" }, ok ? U.bravo : U.again) : null, extra || null),
        go));
    document.body.append(box);
    setTimeout(() => { try { go.focus(); } catch (e) { } }, 50);
    if (lang !== "el") later(() => say(ok ? U.bravo : U.again, lang), 250);
  }
  // Δίγλωσσο μήνυμα: μεγάλο στη μητρική γλώσσα, μικρό στα ελληνικά, και το λέει δυνατά
  function bi(key, speak) {
    const lang = S.lang || "el", U = C.ui[lang] || C.ui.el;
    if (speak !== false) later(() => say(U[key], lang), 300);
    if (lang === "el") return h("p", { lang: "el", style: "font-size:22px;font-weight:700;margin:6px 0" }, C.ui.el[key]);
    return h("div", { style: "margin:6px 0" },
      h("p", { lang, dir: "rtl", style: "font-size:24px;font-weight:700;margin:0" }, U[key]),
      h("p", { class: "muted", lang: "el", dir: "ltr", style: "margin:2px 0 0" }, C.ui.el[key]));
  }
  const STICKERS = ["🦄", "🚀", "🌈", "🐳", "🦕", "🎈", "🍉", "🌟", "🐼", "🏰", "🎨", "⚽", "🦜", "🍦", "🌻", "🛸", "🐞", "🎻", "🏝️", "🦩", "🧩", "🌙", "🚂", "🏆"];
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function markDay() {
    const p = S.profile; p.days = p.days || []; const d = today(); if (!p.days.includes(d)) p.days.push(d);
    p.goal = p.goal && p.goal.d === d ? p.goal : { d, n: 0 }; p.goal.n++;
  }
  const GOAL = 5;
  function goalRing(small) {
    const p = S.profile, n = p.goal && p.goal.d === today() ? Math.min(p.goal.n, GOAL) : 0, done = n >= GOAL;
    const r = 26, c = 2 * Math.PI * r, wrap = h("span", { role: "img", "aria-label": "Σημερινός στόχος " + n + " από " + GOAL });
    wrap.innerHTML = `<svg width="${small ? 48 : 72}" height="${small ? 48 : 72}" viewBox="0 0 72 72"><circle cx="36" cy="36" r="${r}" fill="none" stroke="#e3e8f2" stroke-width="8"/>
      <circle cx="36" cy="36" r="${r}" fill="none" stroke="${done ? "#2e7d32" : "#d9702a"}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - n / GOAL)}" transform="rotate(-90 36 36)"/>
      <text x="36" y="42" text-anchor="middle" font-size="${done ? 22 : 17}" font-weight="700" fill="#1b2740" style="direction:ltr">${done ? "✓" : n + "/" + GOAL}</text></svg>`;
    return wrap;
  }
  const daysChip = () => h("span", { class: "days", "aria-label": "Ημέρες μάθησης " + ((S.profile && S.profile.days || []).length) }, "🌱 ", String((S.profile && S.profile.days || []).length));

  /* ---------- Σχήματα (SVG) ---------- */
  const FILL = "#e8892f", EMPTY = "#fff", STROKE = "#55607a";
  // Σχήματα με «γλυκιά» εμφάνιση: πίτσα με τυρί/πεπερόνι, σοκολάτα με ανάγλυφα κομμάτια
  let GID = 0;
  function shapeSVG(kind, a, b, size) {
    size = size || 150;
    const ns = "http://www.w3.org/2000/svg", id = "g" + (++GID);
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", a + " / " + b); svg.setAttribute("class", "shape");
    if (kind === "circle") {
      svg.setAttribute("viewBox", "0 0 130 130"); svg.setAttribute("width", size); svg.setAttribute("height", size);
      const cx = 65, cy = 62, r = 54;
      let g = `<defs>
        <radialGradient id="${id}f" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#ffc861"/><stop offset=".65" stop-color="#f29a38"/><stop offset="1" stop-color="#d96f1f"/></radialGradient>
        <radialGradient id="${id}e" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef1f7"/></radialGradient>
      </defs>
      <ellipse cx="${cx}" cy="${cy + r + 6}" rx="${r * 0.8}" ry="6" fill="#1d3a66" opacity=".12"/>
      <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="#fff" stroke="#d8dfeb" stroke-width="2"/>`;
      const A = t => t * 2 * Math.PI - Math.PI / 2, P = (rr, tt) => `${(cx + rr * Math.cos(A(tt))).toFixed(2)},${(cy + rr * Math.sin(A(tt))).toFixed(2)}`;
      for (let i = 0; i < b; i++) {
        const t0 = i / b, t1 = (i + 1) / b, on = i < a, large = (t1 - t0) > 0.5 ? 1 : 0;
        const d = b === 1 ? `M${cx - r},${cy} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0` : `M${cx},${cy} L${P(r, t0)} A${r},${r} 0 ${large} 1 ${P(r, t1)} Z`;
        g += `<path d="${d}" fill="url(#${id}${on ? "f" : "e"})" stroke="${on ? "#b8561a" : "#b9c3d6"}" stroke-width="2.2" stroke-linejoin="round"/>`;
        if (on) {
          const m = (t0 + t1) / 2, span = t1 - t0;
          g += `<path d="M${P(r - 4, t0 + span * 0.08)} A${r - 4},${r - 4} 0 0 1 ${P(r - 4, t1 - span * 0.08)}" stroke="#c4621f" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>`;
          g += `<circle cx="${P(r * 0.58, m).split(",")[0]}" cy="${P(r * 0.58, m).split(",")[1]}" r="${Math.max(3.5, Math.min(7, 26 / b))}" fill="#c0392b"/>`;
          if (span >= 0.2) g += `<circle cx="${P(r * 0.3, m + span * 0.18).split(",")[0]}" cy="${P(r * 0.3, m + span * 0.18).split(",")[1]}" r="3" fill="#fff3c4" opacity=".9"/>`;
        }
      }
      g += `<path d="M${cx - r * 0.62},${cy - r * 0.55} A${r * 0.85},${r * 0.85} 0 0 1 ${cx + r * 0.1},${cy - r * 0.86}" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/>`;
      svg.innerHTML = g;
    } else {
      const rows = b === 8 || b === 6 ? 2 : 1, cols = b / rows, cw = 34, ch = 34, pad = 4;
      const W = cols * cw + pad * 2, H = rows * ch + pad * 2 + 6;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", Math.min(size * 1.4, W * 1.6)); svg.setAttribute("height", Math.min(size * 1.4, W * 1.6) * H / W);
      let g = `<defs>
        <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5714d"/><stop offset="1" stop-color="#6f4429"/></linearGradient>
        <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf4"/><stop offset="1" stop-color="#efe3d6"/></linearGradient>
        <clipPath id="${id}c"><rect x="${pad}" y="${pad}" width="${cols * cw}" height="${rows * ch}" rx="7"/></clipPath>
      </defs>
      <rect x="${pad + 3}" y="${pad + 5}" width="${cols * cw}" height="${rows * ch}" rx="8" fill="#1d3a66" opacity=".13"/>
      <g clip-path="url(#${id}c)">`;
      let k = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = pad + c * cw, y = pad + r * ch, on = k < a;
        g += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="url(#${id}${on ? "f" : "e"})" stroke="${on ? "#3e2514" : "#c9b8a6"}" stroke-width="2.4"/>`;
        g += `<rect x="${x + 6}" y="${y + 6}" width="${cw - 12}" height="${ch - 12}" rx="3" fill="none" stroke="${on ? "#c08a62" : "#fff"}" stroke-width="2.2" opacity="${on ? 0.8 : 1}"/>`;
        if (on) g += `<path d="M${x + 7} ${y + 9} h${cw - 18}" stroke="#e2b28c" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
        k++;
      }
      g += `</g><rect x="${pad}" y="${pad}" width="${cols * cw}" height="${rows * ch}" rx="7" fill="none" stroke="#3e2514" stroke-width="3"/>`;
      svg.innerHTML = g;
    }
    return svg;
  }

  /* ---------- Κατάσταση ---------- */
  let S = { lang: null, icon: null, profile: null };
  const newProfile = (icon, lang) => ({ icon, lang, diag: null, path: { stage: 1, idx: 0, recent: [], done: false, answered: 0, correct: 0 }, words: [], updated: Date.now() });
  async function saveProfile() { S.profile.updated = Date.now(); await DB.set("p:" + S.icon, S.profile); }
  async function allProfiles() { const out = []; for (const ic of ICONS) { const p = await DB.get("p:" + ic); if (p) out.push(p); } return out; }

  /* ---------- Ψηφία της μητρικής: ١٢٣ (αραβικά) / ۱۲۳ (περσικά) — μόνο στην εμφάνιση ---------- */
  const DIGITS = { ar: "٠١٢٣٤٥٦٧٨٩", fa: "۰۱۲۳۴۵۶۷۸۹" };
  const toNative = (s, l) => DIGITS[l] ? String(s).replace(/[0-9]/g, d => DIGITS[l][d]) : String(s);
  function nativeDigits(root) {
    if (!root || !root.querySelectorAll) return;
    const els = [...root.querySelectorAll('[lang="ar"],[lang="fa"]')];
    if (root.matches && root.matches('[lang="ar"],[lang="fa"]')) els.push(root);
    for (const el of els) {
      const l = el.getAttribute("lang"), w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) { if (/[0-9]/.test(n.nodeValue) && !n.parentElement.closest('[lang="el"],.keep-digits')) n.nodeValue = toNative(n.nodeValue, l); }
    }
  }
  try { new MutationObserver(ms => { for (const m of ms) for (const nd of m.addedNodes) if (nd.nodeType === 1) nativeDigits(nd); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
  // Το οικείο κλάσμα κάτω από το ελληνικό (π.χ. ١/٢ κάτω από 1/2): γέφυρα και για τα ψηφία
  const nativeFrac = (a, b, l) => DIGITS[l] ? h("small", { class: "nfrac", lang: l, "aria-hidden": "true" }, toNative(a, l) + "/" + toNative(b, l)) : null;

  let SCREEN = 0;
  // Το token διαβάζεται στο επόμενο tick, αφού έχει εμφανιστεί η οθόνη που φτιάχνεται τώρα
  const later = (fn, ms) => setTimeout(() => { const tok = SCREEN; setTimeout(() => { if (tok === SCREEN) fn(); }, ms); }, 0);
  function screen(...kids) { SCREEN++; stopSound(); closeSheet(); $app.classList.toggle("wide", kids.some(k => k && k.classList && k.classList.contains("battle"))); $app.replaceChildren(...kids.filter(k => k != null && k !== false)); window.scrollTo(0, 0); }
  function topBar(back, extra) {
    return h("div", { class: "top" },
      back ? h("button", { class: "icon-btn", "aria-label": "Πίσω", onclick: back }, "⬅️") : h("span"),
      extra || h("span"));
  }
  function setDir(lang) { document.documentElement.dir = lang ? C.languages[lang].dir : "ltr"; document.documentElement.lang = lang || "el"; }

  /* ---------- 1. Έναρξη: γλώσσα ---------- */
  function langScreen() {
    setDir(null);
    const teacher = h("button", { class: "small-btn", "aria-label": "Εκπαιδευτικός", onclick: pinScreen }, "🔒 Εκπαιδευτικός");
    screen(
      topBar(null, teacher),
      h("img", { class: "hero", src: "logo.jpg", alt: "PolyMath-Bridge" }),
      h("div", { class: "grid" },
        ...["ar", "fa", "el"].map(code => {
          const L = C.languages[code];
          return h("div", { class: "row card", style: "justify-content:space-between" },
            speakBtn(L.greet, code, "Άκουσε " + L.name),
            h("button", { class: "big", style: "flex:1", lang: code, dir: L.dir, onclick: async () => { S.lang = code; await iconScreen(); say(L.greet, code); } },
              h("span", null, L.greet), h("span", { class: "lbl" }, L.name)));
        })),
      h("p", { class: "muted center" }, "Πάτα 🔊 για να ακούσεις κάθε γλώσσα.")
    );
  }

  /* ---------- Επιβεβαίωση νέου παιδιού (για να μη φτιάχνονται κατά λάθος πολλά προφίλ) ---------- */
  function confirmNewChild(ic) {
    setDir(S.lang);
    screen(topBar(iconScreen),
      h("div", { class: "card center" },
        h("div", { style: "font-size:110px;line-height:1.1" }, ic),
        h("p", { style: "font-size:34px;margin:8px 0" }, "🧒 ➕ ?"),
        h("div", { class: "row", style: "justify-content:center;gap:16px" },
          h("button", { class: "big", style: "min-width:130px;font-size:40px;border-color:#2e7d32", "aria-label": "Ναι, νέο παιδί", onclick: () => pickIcon(ic, true) }, "✔️"),
          h("button", { class: "big", style: "min-width:130px;font-size:40px", "aria-label": "Όχι, πίσω", onclick: iconScreen }, "↩️"))));
  }

  /* ---------- Εικονίδιο ---------- */
  async function iconScreen() {
    setDir(S.lang);
    const existing = await allProfiles();
    const used = new Set(existing.map(p => p.icon));
    screen(
      topBar(langScreen),
      h("div", { class: "grid g4" }, ...ICONS.map(ic =>
        h("button", { class: "big" + (used.has(ic) ? " sel" : ""), "aria-label": "Εικονίδιο " + ic + (used.has(ic) ? " (υπάρχει)" : ""), onclick: () => pickIcon(ic) },
          h("span", { class: "emoji" }, ic), used.has(ic) ? h("span", { class: "lbl", "aria-hidden": "true" }, "▶️") : null)))
    );
  }
  async function pickIcon(ic, confirmed) {
    const exists = await DB.get("p:" + ic);
    if (!exists && !confirmed) return confirmNewChild(ic);
    S.icon = ic;
    S.profile = (await DB.get("p:" + ic)) || newProfile(ic, S.lang);
    S.profile.lang = S.lang; await saveProfile();
    S.profile.diag ? menuScreen() : diagStart();
  }

  /* ---------- Μενού παιδιού ---------- */
  function menuScreen() {
    setDir(S.lang);
    const p = S.profile.path, lang = S.lang, U = C.ui[lang] || C.ui.el;
    const node = mapPos(p);
    const bubble = h("div", { class: "bubble" },
      h("p", { lang, dir: lang === "el" ? "ltr" : "rtl" }, U.play),
      lang !== "el" ? h("p", { class: "sub", lang: "el", dir: "ltr" }, C.ui.el.play) : null);
    const games = [
      ["g-pizza", "Φτιάξε το κλάσμα", "🍕", "½ · ¾", buildScreen],
      ["g-feed", "Τάισε τον Μπρι", "😋", "🍕 → 🍽️", feedScreen],
      ["g-fair", "Δίκαιο μοίρασμα", "⚖️", "🍕 = 🍕", fairScreen],
      ["g-listen", "Άκου και βρες", "🎧", "👂 → 👆", listenScreen],
      ["g-duel", "Μονομαχία", "⚔️", "🧒 vs 🤖", duelMenu]];
    const tools = [
      ["Τετράδιο λέξεων", "📒", wordsScreen, String(S.profile.words.length)],
      ["Γέφυρα επικοινωνίας", "💬", () => talkScreen("child")],
      ["Για την οικογένεια", "👪", familyScreen],
      ["Αυτοκόλλητα", "🏅", albumScreen, String((S.profile.stickers || []).length)],
      ["Διαβατήριο μάθησης", "🎫", passportScreen],
      ["Ξανά το διαγνωστικό", "🧩", diagStart]];
    screen(
      topBar(iconScreen, h("div", { class: "row" }, daysChip(), starsChip(), goalRing(true), h("span", { class: "emoji", "aria-hidden": "true" }, S.icon))),
      h("div", { class: "hello" }, guide("cheer", 76), bubble, speakBtn(U.play, lang, "Άκουσε")),
      worldMap(node, p),
      h("div", { class: "games" }, ...games.map(([cls, label, em, sub, fn]) =>
        h("button", { class: "game " + cls, "aria-label": label, onclick: fn }, h("span", { class: "em" }, em), h("span", { class: "sub", style: "direction:ltr" }, sub)))),
      h("div", { class: "tools" }, ...tools.map(([label, em, fn, badge]) =>
        h("button", { class: "tool", "aria-label": label, onclick: fn }, em, badge ? h("b", { class: "badge", style: "direction:ltr" }, badge) : null))));
    if (!S.greeted) { S.greeted = true; later(() => say(U.play, lang), 400); }
  }
  // Θέση στον χάρτη: 3 στάδια × 3 μαθήματα (5 ερωτήσεις το καθένα) = 9 νησιά
  function mapPos(p) {
    if (p.done) return 9;
    if (p.stageSeen !== p.stage) { p.stageSeen = p.stage; p.stageAt = p.answered || 0; }
    return (p.stage - 1) * 3 + Math.min(2, Math.floor(((p.answered || 0) - (p.stageAt || 0)) / LESSON));
  }
  const MAP_PTS = [[74, 382], [184, 352], [292, 312], [206, 262], [92, 224], [168, 176], [284, 140], [210, 92], [104, 60]];
  function worldMap(cur, p) {
    const ns = "http://www.w3.org/2000/svg";
    const wrap = h("div", { class: "world" });
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 360 420"); svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "Χάρτης: νησί " + Math.min(cur + 1, 9) + " από 9");
    const isl = ["#9ad48f", "#f3d98c", "#f7b98f"], islDark = ["#5fa758", "#c9a94e", "#d9833f"];
    const path = MAP_PTS.map((q, i) => (i ? "L" : "M") + q[0] + " " + q[1]).join(" ");
    const doneUpTo = Math.min(cur, 8);
    const donePath = MAP_PTS.slice(0, doneUpTo + 1).map((q, i) => (i ? "L" : "M") + q[0] + " " + q[1]).join(" ");
    let g = `<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6fb"/><stop offset="1" stop-color="#7cc3ea"/></linearGradient></defs>
      <rect x="0" y="0" width="360" height="420" rx="26" fill="url(#sea)"/>
      <g class="waves" stroke="#fff" stroke-width="3" fill="none" opacity=".55" stroke-linecap="round">
        <path d="M20 120 q12 -8 24 0 t24 0"/><path d="M250 210 q12 -8 24 0 t24 0"/><path d="M30 300 q12 -8 24 0 t24 0"/><path d="M270 390 q12 -8 24 0 t24 0"/></g>
      <text x="312" y="40" font-size="30" class="sun">☀️</text>
      <text x="22" y="170" font-size="26" class="boat">⛵</text>
      <text x="24" y="410" font-size="24">🏠</text>`;
    MAP_PTS.forEach((q, i) => { const s = Math.floor(i / 3); g += `<ellipse cx="${q[0]}" cy="${q[1] + 10}" rx="46" ry="22" fill="${isl[s]}" stroke="${islDark[s]}" stroke-width="3"/>`; });
    g += `<path d="${path}" stroke="#fff" stroke-width="6" stroke-dasharray="2 12" stroke-linecap="round" fill="none"/>`;
    g += `<path d="${donePath}" stroke="#d9702a" stroke-width="6" stroke-linecap="round" fill="none" class="trail"/>`;
    g += `<g><ellipse cx="300" cy="62" rx="40" ry="20" fill="#e3c7f5" stroke="#9b6fc0" stroke-width="3"/><text x="284" y="60" font-size="30">🏫</text>${cur >= 9 ? '<text x="318" y="34" font-size="24">🏆</text>' : ""}</g>`;
    svg.innerHTML = g;
    MAP_PTS.forEach((q, i) => {
      const state = i < cur ? "done" : i === cur ? "cur" : "locked";
      const n = document.createElementNS(ns, "g");
      n.setAttribute("class", "node " + state); n.setAttribute("tabindex", "0"); n.setAttribute("role", "button");
      n.setAttribute("aria-label", "Νησί " + (i + 1) + (state === "done" ? " ✓" : state === "locked" ? " 🔒" : ""));
      n.innerHTML = (state === "cur" ? `<circle class="ring" cx="${q[0]}" cy="${q[1]}" r="30" fill="none" stroke="#fff" stroke-width="4"/>` : "") +
        `<circle cx="${q[0]}" cy="${q[1] + 4}" r="24" fill="${state === "done" ? "#c77a16" : state === "cur" ? "#12284a" : "#9aa8bf"}"/>` +
        `<circle cx="${q[0]}" cy="${q[1]}" r="24" fill="${state === "done" ? "#f0a43a" : state === "cur" ? "#1d3a66" : "#cfd8e6"}"/>` +
        `<text x="${q[0]}" y="${q[1] + 8}" text-anchor="middle" font-size="${state === "cur" ? 24 : 20}">${state === "done" ? "⭐" : state === "cur" ? "▶️" : "🔒"}</text>` +
        (state === "cur" ? `<text class="me" x="${q[0]}" y="${q[1] - 30}" text-anchor="middle" font-size="34">${S.icon}</text>` : "");
      const act = () => {
        if (state === "cur") return pathScreen();
        n.classList.remove("nope"); void n.getBoundingClientRect(); n.classList.add("nope");
        if (state === "done") { beep(true); say(C.ui[S.lang || "el"].bravo, S.lang || "el"); } else beep(false);
      };
      n.addEventListener("click", act);
      n.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } });
      svg.append(n);
    });
    wrap.append(svg);
    if (cur < 9) wrap.append(h("button", { class: "go-btn", "aria-label": "Συνέχεια", onclick: pathScreen }, "▶️ ", S.icon));
    return wrap;
  }
  function oldMenuScreen() {
    setDir(S.lang);
    const p = S.profile.path;
    screen(
      topBar(iconScreen, h("div", { class: "row" }, daysChip(), starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, S.icon))),
      h("div", { class: "row", style: "justify-content:center;flex-wrap:nowrap" }, guide("happy", 70), bridgeMap(p.done ? 4 : p.stage), goalRing()),
      h("div", { class: "grid g2" },
        h("button", { class: "big", "aria-label": "Συνέχεια", onclick: pathScreen }, h("span", { class: "emoji" }, p.done ? "🏆" : "▶️"), stageDots(p.stage)),
        h("button", { class: "big fun", "aria-label": "Φτιάξε το κλάσμα", onclick: buildScreen }, h("span", { class: "emoji" }, "🍕"), h("span", { class: "lbl", style: "direction:ltr" }, "½ · ¾")),
        h("button", { class: "big", "aria-label": "Τετράδιο λέξεων", onclick: wordsScreen }, h("span", { class: "emoji" }, "📒"), h("span", { class: "lbl" }, String(S.profile.words.length))),
        h("button", { class: "big", "aria-label": "Άκου και βρες", onclick: listenScreen }, h("span", { class: "emoji" }, "🎧"), h("span", { class: "lbl" }, "👂 → 📒")),
        h("button", { class: "big", "aria-label": "Γέφυρα επικοινωνίας", onclick: () => talkScreen("child") }, h("span", { class: "emoji" }, "💬"), h("span", { class: "lbl" }, "ΕΛ ⇄ " + (S.lang === "el" ? "ΕΛ" : S.lang.toUpperCase()))),
        h("button", { class: "big", "aria-label": "Για την οικογένεια", onclick: familyScreen }, h("span", { class: "emoji" }, "👪"), h("span", { class: "lbl" }, "🏠 💬")),
        h("button", { class: "big", "aria-label": "Αυτοκόλλητα", onclick: albumScreen }, h("span", { class: "emoji" }, "🏅"), h("span", { class: "lbl", style: "direction:ltr;unicode-bidi:isolate" }, String((S.profile.stickers || []).length) + " / " + STICKERS.length)),
        h("button", { class: "big", "aria-label": "Διαβατήριο μάθησης", onclick: passportScreen }, h("span", { class: "emoji" }, "🎫")),
        h("button", { class: "big", "aria-label": "Ξανά το διαγνωστικό", onclick: diagStart }, h("span", { class: "emoji" }, "🧩"))
      )
    );
  }
  // Χάρτης-γέφυρα: 3 στάδια = 3 κομμάτια της γέφυρας που «χτίζονται»
  function bridgeMap(stage) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 320 90"); svg.setAttribute("width", "320"); svg.setAttribute("class", "bridge-map");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Στάδιο " + Math.min(stage, 3) + " από 3");
    const seg = (x1, x2, on) => `<path d="M${x1} 70 L${x2} 70" stroke="${on ? "#d9702a" : "#d6dce8"}" stroke-width="10" stroke-linecap="round"/>`;
    const tower = (x, on) => `<path d="M${x} 70 L${x} 18" stroke="${on ? "#d9702a" : "#d6dce8"}" stroke-width="7" stroke-linecap="round"/>`;
    const cable = (x1, x2, on) => `<path d="M${x1} 20 Q${(x1 + x2) / 2} 62 ${x2} 20" fill="none" stroke="${on ? "#8db4e0" : "#e3e8f2"}" stroke-width="4"/>`;
    svg.innerHTML = cable(20, 120, stage >= 2) + cable(120, 220, stage >= 3) + cable(220, 300, stage >= 4) +
      seg(20, 120, stage >= 2) + seg(120, 220, stage >= 3) + seg(220, 300, stage >= 4) +
      tower(20, true) + tower(120, stage >= 2) + tower(220, stage >= 3) +
      `<text x="8" y="88" font-size="13" fill="#55607a">🏠</text><text x="292" y="88" font-size="13">🏫</text>` +
      `<circle cx="${[20, 70, 170, 260, 300][Math.min(stage, 4)]}" cy="58" r="9" fill="#1d3a66"/>`;
    return svg;
  }
  const stageDots = st => h("span", { class: "stage-dots", "aria-label": "Στάδιο " + st }, ...[1, 2, 3].map(i => h("b", { class: i <= st ? "on" : "" })));

  /* ---------- 2. Διαγνωστικό: σταθεροί κανόνες, χωρίς κείμενο ---------- */
  // 3 ερωτήσεις ανά δεξιότητα (12 συνολικά). Ξεκινά στο επίπεδο 2. Σωστό: +1, λάθος: −1 (όρια 1–3).
  // Επίπεδο δεξιότητας = το υψηλότερο επίπεδο που απαντήθηκε σωστά (0 αν κανένα).
  const DIAG_BANK = {
    count: { 1: [4, 5, 3], 2: [8, 7, 9], 3: [14, 16, 12] },
    pv: { 1: [13, 17, 15], 2: [34, 46, 28], 3: [72, 85, 63] },
    ops: { 1: [[2, "+", 3], [4, "+", 1], [3, "+", 3]], 2: [[9, "−", 4], [8, "−", 3], [7, "−", 5]], 3: [[3, "×", 4], [2, "×", 5], [4, "×", 2]] },
    fr: { 1: [[1, 2], [1, 2], [1, 4]], 2: [[3, 4], [1, 3], [2, 4]], 3: [[5, 8], [3, 8], [2, 3]] }
  };
  let D = null;
  function diagStart() {
    D = { skill: 0, step: 0, level: 2, used: { 1: 0, 2: 0, 3: 0 }, best: 0, result: {} };
    diagQuestion();
  }
  function diagItem(skill, level, k) {
    const v = DIAG_BANK[skill][level][k % 3];
    if (skill === "count") {
      const n = v, cols = n > 10 ? 5 : 4;
      const box = h("div", { class: "dots", style: `grid-template-columns:repeat(${cols},36px)`, role: "img", "aria-label": n + " κουκκίδες" },
        ...Array.from({ length: n }, () => h("span", { style: "width:30px;height:30px;border-radius:50%;background:#1f6f5c;display:block" })));
      return { visual: box, answer: n, options: [n, n + 1, n - 1].map(String) };
    }
    if (skill === "pv") {
      const t = Math.floor(v / 10), o = v % 10;
      const vis = h("div", { class: "row", role: "img", "aria-label": t + " δεκάδες και " + o + " μονάδες", style: "justify-content:center;align-items:flex-end" },
        ...Array.from({ length: t }, () => h("span", { style: "width:14px;height:120px;background:#3b6fb6;border:2px solid #1b3c6b;display:block" })),
        h("span", { style: "width:16px" }),
        h("div", { style: "display:grid;grid-template-columns:repeat(3,14px);gap:4px" }, ...Array.from({ length: o }, () => h("span", { style: "width:14px;height:14px;background:#f0a43a;border:2px solid #8a5a10;display:block" }))));
      const swap = o * 10 + t;
      const opts = [v, swap !== v && swap > 0 ? swap : v + 10, v + 10 === swap ? v - 10 : v + 10];
      return { visual: vis, answer: v, options: [...new Set(opts)].map(String) };
    }
    if (skill === "ops") {
      const [x, op, y] = v; const ans = op === "+" ? x + y : op === "−" ? x - y : x * y;
      const vis = h("div", { class: "story center", style: "font-size:44px;direction:ltr" }, `${x} ${op} ${y} = ?`);
      const opts = [ans, ans + 1, op === "×" ? x + y : Math.max(0, ans - 1)];
      return { visual: vis, answer: ans, options: [...new Set(opts)].map(String) };
    }
    const [a, b] = v;
    const opts = [[a, b], [b - a === a ? a + 1 : b - a, b], [a, b * 2 <= 8 ? b * 2 : b - 1]];
    return { visual: shapeSVG("circle", a, b, 160), answer: a + "/" + b, options: opts.map(o => o.join("/")), frac: true };
  }
  function diagQuestion() {
    setDir(S.lang);
    const sk = SKILLS[D.skill].id;
    const item = diagItem(sk, D.level, D.used[D.level]++);
    const total = SKILLS.length * 3, done = D.skill * 3 + D.step;
    const opts = shuffle(item.options, D.skill * 10 + D.step + D.level);
    let answered = false;
    screen(
      topBar(menuOrLang, h("span", { class: "emoji", "aria-hidden": "true" }, "🧩")),
      h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": done }, h("i", { style: `width:${(done / total) * 100}%` })),
      h("div", { class: "card" },
        h("div", { class: "pic" }, item.visual),
        h("div", { class: "grid g3" }, ...opts.map(o => {
          const btn = h("button", { class: "opt", onclick: () => {
            if (answered) return; answered = true;
            const ok = String(o) === String(item.answer);
            btn.classList.add(ok ? "ok" : "bad"); beep(ok);
            setTimeout(() => diagNext(ok), 700);
          } }, DIGITS[S.lang]
            ? h("span", { class: "fwrap" }, item.frac ? fracEl(...o.split("/")) : h("span", { style: "direction:ltr" }, o),
                item.frac ? nativeFrac(...String(o).split("/"), S.lang) : h("small", { class: "nfrac", lang: S.lang, "aria-hidden": "true" }, toNative(o, S.lang)))
            : item.frac ? fracEl(...o.split("/")) : h("span", { style: "direction:ltr" }, o));
          return btn;
        })))
    );
  }
  function diagNext(ok) {
    if (ok) D.best = Math.max(D.best, D.level);
    D.level = Math.min(3, Math.max(1, D.level + (ok ? 1 : -1)));
    D.step++;
    if (D.step >= 3) {
      D.result[SKILLS[D.skill].id] = D.best;
      D.skill++; D.step = 0; D.level = 2; D.used = { 1: 0, 2: 0, 3: 0 }; D.best = 0;
      if (D.skill >= SKILLS.length) return diagEnd();
    }
    diagQuestion();
  }
  async function diagEnd() {
    S.profile.diag = Object.assign({ date: new Date().toISOString().slice(0, 10) }, D.result);
    await saveProfile();
    screen(topBar(null), h("div", { class: "card center" }, h("div", { class: "emoji", style: "font-size:80px" }, "⭐"),
      h("button", { class: "big", style: "margin:16px auto;max-width:240px", "aria-label": "Συνέχεια", onclick: menuScreen }, "▶️")));
  }
  function menuOrLang() { S.profile && S.profile.diag ? menuScreen() : iconScreen(); }

  /* ---------- 3. Μαθησιακή διαδρομή σε 3 στάδια ---------- */
  function fill(tpl, pr, lang) {
    const O = C.objects[pr.obj];
    const f = fracInline(pr.a, pr.b), f1 = fracInline(pr.a, pr.b), f2 = pr.c ? fracInline(pr.c, pr.d) : "";
    return tpl
      .replace("{Obj}", O.el.nom).replace("{acc}", O.el.acc).replace("{gen}", O.el.gen)
      .replace("{obj}", lang === "ar" || lang === "fa" ? esc(O[lang]) : O.el.nom)
      .replace("{f}", f).replace("{f1}", f1).replace("{f2}", f2)
      .replace("{a}", `<span class="ifrac">${pr.a}</span>`).replace("{b}", `<span class="ifrac">${pr.b}</span>`);
  }
  function problemOptions(pr) {
    const kind = C.objects[pr.obj].shape;
    if (pr.type === "compare") {
      const v1 = pr.a / pr.b, v2 = pr.c / pr.d;
      const ans = Math.abs(v1 - v2) < 1e-9 ? "eq" : v1 > v2 ? "1" : "2";
      return { ans, list: [{ k: "1", f: [pr.a, pr.b] }, { k: "2", f: [pr.c, pr.d] }, { k: "eq" }], kind };
    }
    const cand = [[pr.a, pr.b], [pr.b - pr.a, pr.b], [pr.a + 1 <= pr.b ? pr.a + 1 : pr.a - 1, pr.b], [pr.a, pr.b * 2 <= 8 ? pr.b * 2 : pr.b + 1]];
    const seen = new Set(), list = [];
    for (const c of cand) { const key = c.join("/"); if (c[0] > 0 && !seen.has(key) && list.length < 3) { seen.add(key); list.push({ k: key, f: c }); } }
    return { ans: pr.a + "/" + pr.b, list, kind };
  }
  function pathScreen() {
    const P = S.profile.path;
    if (P.done) return doneScreen();
    const pr = C.problems[P.idx % C.problems.length];
    const T = C.templates[pr.type];
    const stage = P.stage, lang = S.lang;
    const mother = lang === "el" ? null : lang;
    setDir(stage === 1 && mother ? lang : null);
    const O = C.objects[pr.obj];
    const optsData = problemOptions(pr);
    const opts = shuffle(optsData.list, P.idx * 3 + stage);
    let first = true, solved = false;

    // Εικόνα προβλήματος
    let pic = null;
    if (pr.type === "identify") pic = h("div", { class: "pic" }, shapeSVG(O.shape, pr.a, pr.b, 170));
    if (pr.type === "compare" && stage < 3) pic = h("div", { class: "pic" }, shapeSVG(O.shape, pr.a, pr.b, 120), shapeSVG(O.shape, pr.c, pr.d, 120));

    // Κείμενο ανά στάδιο
    let textBlock;
    if (stage === 1 && mother) {
      const story = fill(T[mother], pr, mother);
      textBlock = h("div", null,
        h("div", { class: "row" }, speakBtn(story, mother)), h("p", { class: "story", lang: mother, dir: "rtl", html: story }),
        h("div", { class: "row", dir: "ltr", lang: "el" }, ...termsFor(pr).slice(0, 3).map(tid => h("button", { class: "chip", onclick: () => say(C.terms[tid].el, "el") }, "🔊 ", C.terms[tid].el))));
      later(() => say(story, mother), 300);
    } else {
      const el = fill(stage === 3 ? T.s3 : T.s2, pr, "el");
      const help = mother ? fill(T[mother], pr, mother) : null;
      const helpBox = h("p", { class: "story", lang: mother || "el", dir: mother ? "rtl" : "ltr", hidden: true, html: help || "" });
      textBlock = h("div", { lang: "el", dir: "ltr" },
        h("div", { class: "row" }, speakBtn(el, "el", "Διάβασέ μου"),
          stage === 2 && mother ? h("button", { class: "icon-btn", "aria-label": "Βοήθεια στη μητρική γλώσσα", onclick: () => { helpBox.hidden = false; say(help, mother); } }, "❓") : null,
        ), h("p", { class: "story", html: el }),
        helpBox);
    }

    const grid = h("div", { class: "grid g3", dir: "ltr" });
    for (const o of opts) {
      let face;
      if (o.k === "eq") face = h("span", { style: "font-size:34px" }, "=");
      else if (pr.type === "shade" && stage < 3) face = shapeSVG(optsData.kind, o.f[0], o.f[1], 90);
      else if (pr.type === "shade") face = h("span", { class: "row", style: "flex-direction:column;gap:4px" }, shapeSVG(optsData.kind, o.f[0], o.f[1], 70));
      else face = stage < 3 && DIGITS[lang] ? h("span", { class: "fwrap" }, fracEl(o.f[0], o.f[1]), nativeFrac(o.f[0], o.f[1], lang)) : fracEl(o.f[0], o.f[1]);
      const btn = h("button", { class: "opt", "aria-label": o.k === "eq" ? C.ui[lang].equal : o.f.join(" / "), onclick: async () => {
        if (solved) return;
        const ok = o.k === optsData.ans;
        btn.classList.remove("bad"); void btn.offsetWidth; btn.classList.add(ok ? "ok" : "bad"); beep(ok);
        const wasFirst = first;
        if (ok && first) celebrate(true);
        if (first) {
          first = false; const before = S.profile.words.length; recordAnswer(ok, pr); markDay(); lessonCount(ok, S.profile.words.slice(before));
          S.lesson.log = S.lesson.log || []; S.lesson.log.push({ pr, ok, pick: o.k === "eq" ? "=" : o.f.join("/") });
          await saveProfile();
        }
        if (ok) {
          solved = true;
          const learned = termsFor(pr).slice(0, 2).map(tid => C.terms[tid]).filter(Boolean);
          sheet(true, h("div", { class: "row", style: "margin-top:6px" }, ...learned.map(tm => h("button", { class: "chip", lang: "el", onclick: () => say(tm.el, "el") }, "🔊 ", tm.el))), nextProblem);
        } else sheet(false, wasFirst && stage > 1 && mother ? h("span", { style: "display:block;font-size:15px", lang: "el" }, "❓ → " + C.languages[mother].name) : null, null);
      } }, face);
      grid.append(btn);
    }

    const HELP = { el: "Βοήθεια", ar: "مساعدة", fa: "کمک" };
    const tipBtn = h("button", { class: "help-btn", "aria-label": "Βοήθεια: παρόμοιο λυμένο παράδειγμα", onclick: () => { tipBtn.classList.remove("nudge"); tipBox(pr); } },
      h("span", { class: "bulb" }, "💡"), h("span", { class: "hl" }, h("b", { lang: "el" }, HELP.el), S.lang !== "el" ? h("small", { lang: S.lang, dir: "rtl" }, HELP[S.lang]) : null), h("span", { class: "q" }, "?"));
    // Αν το παιδί δεν απαντήσει σε 12 δευτ., η βοήθεια «κουνιέται» για να τη δει
    later(() => { if (tipBtn.isConnected) tipBtn.classList.add("nudge"); }, 12000);
    const total = C.problems.length;
    screen(
      topBar(() => { closeSheet(); menuScreen(); }, h("div", { class: "row" }, starsChip(), stageDots(stage))),
      h("div", { class: "row", style: "margin:2px 0 12px;flex-wrap:nowrap" }, guide("happy", 52),
        h("div", { class: "lesson", role: "progressbar", "aria-label": "Μάθημα", "aria-valuemin": 0, "aria-valuemax": LESSON, "aria-valuenow": (S.lesson && S.lesson.n) || 0 }, h("i", { style: `width:${(((S.lesson && S.lesson.n) || 0) / LESSON) * 100}%` })),
        h("span", { class: "muted", style: "direction:ltr" }, ((S.lesson && S.lesson.n) || 0) + " / " + LESSON)),
      h("div", { class: "card" }, textBlock, pic, h("div", { class: "help-row" }, tipBtn), grid)
    );
  }
  /* ---------- 💡 Συμβουλή: λυμένο παρόμοιο παράδειγμα (άλλοι αριθμοί, ίδιος τρόπος σκέψης) ---------- */
  function similar(pr) {
    const pairs = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 6], [5, 8]];
    const ok = pairs.filter(([a, b]) => !(a === pr.a && b === pr.b) && !(a === pr.c && b === pr.d));
    const k = (pr.a * 7 + pr.b * 3) % ok.length, [a, b] = ok[k];
    if (pr.type !== "compare") return { a, b };
    let [c, d] = ok[(k + 3) % ok.length]; if (Math.abs(a / b - c / d) < 1e-9) [c, d] = ok[(k + 4) % ok.length];
    return { a, b, c, d };
  }
  function tipLine(key) {
    const lang = S.lang || "el", m = lang !== "el" ? lang : null;
    return h("div", { class: "tipline" },
      h("div", { style: "flex:1" }, h("p", { lang: "el", dir: "ltr" }, C.ui.el[key]), m ? h("p", { class: "sub", lang: m, dir: "rtl" }, C.ui[m][key]) : null),
      h("div", { class: "col" }, speakBtn(C.ui.el[key], "el", "Άκουσε"), m ? speakBtn(C.ui[m][key], m, "Άκουσε στη μητρική") : null));
  }
  function tipBox(pr) {
    document.querySelectorAll(".tipbox").forEach(x => x.remove());
    const kind = C.objects[pr.obj].shape, s = similar(pr), lang = S.lang || "el", m = lang !== "el" ? lang : null;
    let body;
    if (pr.type === "compare") {
      const big = s.a / s.b > s.c / s.d ? 0 : 1;
      body = h("div", null,
        h("div", { class: "row tipshapes", dir: "ltr" },
          h("div", { class: "tcol" + (big === 0 ? " win" : "") }, shapeSVG(kind, s.a, s.b, 96), fracEl(s.a, s.b), big === 0 ? h("b", null, "👑") : null),
          h("div", { class: "tcol" + (big === 1 ? " win" : "") }, shapeSVG(kind, s.c, s.d, 96), fracEl(s.c, s.d), big === 1 ? h("b", null, "👑") : null)),
        tipLine("tipCmp"));
      later(() => sayList(m ? [[C.ui[m].tipCmp, m], [C.ui.el.tipCmp, "el"]] : [[C.ui.el.tipCmp, "el"]]), 200);
    } else {
      body = h("div", null,
        h("div", { class: "row tipshapes", dir: "ltr" }, shapeSVG(kind, s.a, s.b, 120),
          h("div", { class: "steps" },
            h("div", { class: "st st1" }, h("span", { class: "dot on" }), " × " + s.a, " ➜ ", h("b", null, "⬆")),
            h("div", { class: "st st2" }, h("span", { class: "dot" }), h("span", { class: "dot on" }), " × " + s.b, " ➜ ", h("b", null, "⬇")),
            h("div", { class: "st st3" }, "= ", fracEl(s.a, s.b)))),
        pr.type === "shade" ? tipLine("tipShade") : null,
        tipLine("tip1"), tipLine("tip2"));
      const ks = pr.type === "shade" ? ["tipShade", "tip1", "tip2"] : ["tip1", "tip2"];
      later(() => sayList(ks.flatMap(k => m ? [[C.ui[m][k], m], [C.ui.el[k], "el"]] : [[C.ui.el[k], "el"]])), 200);
    }
    const close = () => { stopSound(); box.remove(); };
    const box = h("div", { class: "tipbox", role: "dialog", "aria-label": "Συμβουλή" },
      h("div", { class: "tipcard" },
        h("div", { class: "row", style: "justify-content:space-between;flex-wrap:nowrap" }, h("span", { style: "font-size:34px" }, "💡"), guide("happy", 56),
          h("button", { class: "icon-btn", "aria-label": "Κλείσιμο", onclick: close }, "✖️")),
        body,
        h("button", { class: "check", style: "margin-top:10px", "aria-label": "Κατάλαβα", onclick: close }, "👍")));
    document.body.append(box);
  }
  /* ---------- 📋 Οι απαντήσεις στο τέλος ---------- */
  function reviewPic(pr) {
    const kind = C.objects[pr.obj].shape;
    if (pr.type === "compare") return h("span", { class: "row", style: "gap:4px;flex-wrap:nowrap" }, shapeSVG(kind, pr.a, pr.b, 42), shapeSVG(kind, pr.c, pr.d, 42));
    return shapeSVG(kind, pr.a, pr.b, 50);
  }
  function reviewAns(pr) {
    if (pr.type !== "compare") return fracEl(pr.a, pr.b);
    const v1 = pr.a / pr.b, v2 = pr.c / pr.d;
    if (Math.abs(v1 - v2) < 1e-9) return h("span", { class: "row", style: "gap:4px;direction:ltr" }, fracEl(pr.a, pr.b), " = ", fracEl(pr.c, pr.d));
    const [x, y] = v1 > v2 ? [[pr.a, pr.b], [pr.c, pr.d]] : [[pr.c, pr.d], [pr.a, pr.b]];
    return h("span", { class: "row", style: "gap:4px;direction:ltr" }, fracEl(x[0], x[1]), " > ", fracEl(y[0], y[1]));
  }
  function reviewList(items, extraCol) {
    if (!items.length) return null;
    return h("details", { class: "review", open: true },
      h("summary", null, "📋 ", bi("review", false)),
      h("ol", { dir: "ltr" }, ...items.map((it, i) => h("li", null,
        h("span", { class: "rn" }, String(i + 1)), h("span", { class: "rp" }, it.pic), h("span", { class: "ra" }, it.ans),
        it.who !== undefined ? h("span", { class: "rk w" }, it.who) : h("span", { class: "rk " + (it.ok ? "y" : "n"), "aria-label": it.ok ? "σωστό" : "λάθος" }, it.ok ? "✔" : "✖"),
        extraCol ? h("span", { class: "rk " + (it.bot ? "y" : "n"), "aria-label": "ρομπότ " + (it.bot ? "σωστό" : "λάθος") }, "🤖", it.bot ? "✔" : "✖") : null))));
  }

  function termsFor(pr) {
    const t = C.templates[pr.type].terms.slice();
    const b = pr.b; if (b === 2) t.unshift("miso"); if (b === 3) t.unshift("trito"); if (b === 4) t.unshift("tetarto");
    return t;
  }
  function recordAnswer(ok, pr) {
    const P = S.profile.path;
    P.answered++; if (ok) P.correct++;
    P.recent.push(ok); if (P.recent.length > 4) P.recent.shift();
    if (ok) for (const tid of termsFor(pr)) if (!S.profile.words.includes(tid)) S.profile.words.push(tid);
  }
  /* Μάθημα = 5 προβλήματα, μετά σύνοψη και αυτοκόλλητο */
  const LESSON = 5;
  function lessonCount(ok, newWords) {
    S.lesson = S.lesson || { n: 0, ok: 0, words: [], stars: 0 };
    S.lesson.n++; if (ok) { S.lesson.ok++; S.lesson.stars++; }
    for (const w of newWords) if (!S.lesson.words.includes(w)) S.lesson.words.push(w);
  }
  async function nextProblem() {
    const P = S.profile.path;
    P.idx++;
    let next = pathScreen;
    // Κανόνας προόδου: 3 σωστές στις 4 τελευταίες (με την πρώτη προσπάθεια) → επόμενο στάδιο
    if (P.recent.length >= 4 && P.recent.filter(Boolean).length >= 3) {
      if (P.stage < 3) { P.stage++; P.recent = []; next = stageUpScreen; }
      else { P.done = true; next = doneScreen; }
    } else if (P.recent.length >= 4 && P.recent.filter(Boolean).length <= 1 && P.stage > 1) {
      // Κανόνας επιστροφής: 1 ή καμία σωστή στις 4 → ένα στάδιο πίσω, για στήριξη (όχι τιμωρία)
      P.stage--; P.recent = []; next = stageBackScreen;
    }
    await saveProfile();
    if (S.lesson && S.lesson.n >= LESSON) return lessonSummary(next);
    next();
  }
  async function lessonSummary(next) {
    next = next || pathScreen;
    setDir(null);
    const L = S.lesson; S.lesson = null;
    const p = S.profile; p.stickers = p.stickers || [];
    const st = STICKERS[p.stickers.length % STICKERS.length];
    if (p.stickers.length < STICKERS.length) p.stickers.push(st);
    await saveProfile();
    screen(topBar(menuScreen, h("div", { class: "row" }, daysChip(), starsChip())),
      h("div", { class: "card center summary" },
        guide("cheer", 96), bi("lessonDone"),
        h("div", { class: "grid g3", style: "margin:10px 0" },
          h("div", { class: "stat" }, h("b", null, "⭐ " + L.stars), h("span", { class: "muted" }, "αστέρια")),
          h("div", { class: "stat" }, h("b", { style: "direction:ltr" }, L.ok + " / " + L.n), h("span", { class: "muted" }, "σωστά")),
          h("div", { class: "stat" }, h("b", null, "📒 " + L.words.length), h("span", { class: "muted" }, "νέες λέξεις"))),
        L.words.length ? h("div", { class: "row", style: "justify-content:center" }, ...L.words.map(id => C.terms[id]).filter(Boolean).slice(0, 6).map(tm => h("button", { class: "chip", lang: "el", onclick: () => say(tm.el, "el") }, "🔊 ", tm.el))) : null,
        reviewList((L.log || []).map(x => ({ pic: reviewPic(x.pr), ans: reviewAns(x.pr), ok: x.ok }))),
        bi("newSticker", false),
        h("span", { class: "sticker-new", role: "img", "aria-label": "Αυτοκόλλητο " + st }, st),
        h("div", { class: "row", style: "justify-content:center;margin-top:12px" },
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Αυτοκόλλητα", onclick: albumScreen }, "🏅"),
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Συνέχεια", onclick: next }, "▶️"))));
    setTimeout(() => celebrate(false), 200);
  }
  function albumScreen() {
    setDir(null);
    const got = S.profile.stickers || [];
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, "🏅"))),
      h("div", { class: "card" },
        h("div", { class: "row", style: "justify-content:center;margin-bottom:10px" }, guide(got.length ? "cheer" : "happy", 64), h("strong", { style: "font-size:24px;direction:ltr" }, got.length + " / " + STICKERS.length)),
        h("div", { class: "album" }, ...STICKERS.map(s => got.includes(s) ? h("div", { role: "img", "aria-label": "Αυτοκόλλητο " + s }, s) : h("div", { class: "locked", "aria-label": "Κλειδωμένο" }, "?"))),
        h("p", { class: "muted center", style: "margin-top:12px" }, "Κάθε μάθημα 5 προβλημάτων = 1 αυτοκόλλητο")));
  }
  function stageUpScreen() {
    setDir(S.lang);
    const map = bridgeMap(S.profile.path.stage); map.classList.add("draw");
    map.querySelectorAll("path").forEach(pp => pp.classList.add("br"));
    screen(topBar(menuScreen, starsChip()), h("div", { class: "card center" }, h("div", { class: "emoji", style: "font-size:80px" }, "🎉"), map, stageDots(S.profile.path.stage),
      h("button", { class: "big", style: "margin:16px auto;max-width:240px", "aria-label": "Συνέχεια", onclick: pathScreen }, "▶️")));
    setTimeout(() => celebrate(false), 150);
  }
  function stageBackScreen() {
    setDir(S.lang);
    screen(topBar(menuScreen, starsChip()), h("div", { class: "card center" }, h("div", { class: "emoji", style: "font-size:80px" }, "💪"), bridgeMap(S.profile.path.stage), stageDots(S.profile.path.stage),
      bi("back"),
      h("button", { class: "big", style: "margin:16px auto;max-width:240px", "aria-label": "Συνέχεια", onclick: pathScreen }, "▶️")));
  }
  function doneScreen() {
    setDir(S.lang);
    setTimeout(() => celebrate(false), 150);
    screen(topBar(menuScreen, starsChip()), h("div", { class: "card center" }, h("div", { class: "emoji", style: "font-size:80px" }, "🏆"), bridgeMap(4),
      h("div", { class: "row", style: "justify-content:center" },
        h("button", { class: "big", "aria-label": "Τετράδιο λέξεων", onclick: wordsScreen }, "📒"),
        h("button", { class: "big", "aria-label": "Διαβατήριο", onclick: passportScreen }, "🎫"),
        h("button", { class: "big", "aria-label": "Βεβαίωση", onclick: () => pinScreen(() => issueCertificate(S.profile)) }, "📜"))));
  }

  /* ---------- Παιχνίδι: Φτιάξε το κλάσμα (πατάς τα κομμάτια) ---------- */
  const BUILD = [[1, 2], [1, 4], [3, 4], [1, 3], [2, 3], [2, 4], [3, 8], [5, 8], [5, 6]];
  const TERM_OF = { 2: "miso", 3: "trito", 4: "tetarto" };
  function buildScreen() {
    setDir(null);
    const P = S.profile; P.build = P.build || 0;
    const [a, b] = BUILD[P.build % BUILD.length];
    const lang = S.lang, mother = lang === "el" ? null : lang;
    const on = new Array(b).fill(false);
    let tries = 0, done = false;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 130 130"); svg.setAttribute("width", "240"); svg.setAttribute("height", "240");
    svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "Πίτσα με " + b + " κομμάτια"); svg.setAttribute("class", "shape build");
    const gid = "bd" + (++GID);
    svg.innerHTML = `<defs><radialGradient id="${gid}f" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#ffc861"/><stop offset=".65" stop-color="#f29a38"/><stop offset="1" stop-color="#d96f1f"/></radialGradient>
      <radialGradient id="${gid}e" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef1f7"/></radialGradient></defs>
      <ellipse cx="65" cy="122" rx="44" ry="6" fill="#1d3a66" opacity=".12"/><circle cx="65" cy="62" r="59" fill="#fff" stroke="#d8dfeb" stroke-width="2"/>`;
    const count = h("div", { class: "center", style: "font-size:22px;direction:ltr", "aria-live": "polite" }, "0 / " + b);
    const paths = [];
    for (let i = 0; i < b; i++) {
      const r = 54, cx = 65, cy = 62, m = (i + 0.5) / b * 2 * Math.PI - Math.PI / 2;
      const p = document.createElementNS(ns, "g");
      const pepper = `<circle cx="${(cx + r * 0.58 * Math.cos(m)).toFixed(1)}" cy="${(cy + r * 0.58 * Math.sin(m)).toFixed(1)}" r="${Math.max(3.5, Math.min(7, 26 / b))}" fill="#c0392b"/>`;
      const paint = st => { p.innerHTML = `<path d="${sector(cx, cy, r, i / b, (i + 1) / b)}" fill="url(#${gid}${st ? "f" : "e"})" stroke="${st ? "#b8561a" : "#b9c3d6"}" stroke-width="2.2" stroke-linejoin="round"/>` + (st ? pepper : ""); };
      paint(false);
      p.setAttribute("class", "slice"); p.setAttribute("tabindex", "0"); p.setAttribute("role", "button");
      p.setAttribute("aria-pressed", "false"); p.setAttribute("aria-label", "Κομμάτι " + (i + 1));
      const toggle = () => {
        if (done) return; on[i] = !on[i];
        paint(on[i]); p.setAttribute("aria-pressed", String(on[i]));
        p.classList.remove("pop"); void p.getBoundingClientRect(); p.classList.add("pop");
        count.textContent = on.filter(Boolean).length + " / " + b;
        try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); tone(on[i] ? 520 : 390, 0, 0.08, 0.05, "triangle"); } catch (e) { }
      };
      p.addEventListener("click", toggle);
      p.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
      svg.append(p); paths.push(p);
    }
    const term = TERM_OF[b] && a === 1 ? C.terms[TERM_OF[b]] : null;
    const say1 = term ? term.el : `${a} / ${b}`;
    const hint = h("div", { class: "hint", hidden: true });
    const check = h("button", { class: "check", "aria-label": "Έλεγχος", onclick: async () => {
      if (done) return;
      const n = on.filter(Boolean).length;
      if (n === a) {
        done = true; check.textContent = "✔️";
        if (tries === 0) celebrate(true); else beep(true);
        markDay(); P.build++; if (term && !P.words.includes(TERM_OF[b])) P.words.push(TERM_OF[b]);
        await saveProfile(); later(buildScreen, 1300);
      } else {
        tries++; beep(false); check.classList.remove("bad"); void check.offsetWidth;
        hint.hidden = false; hint.replaceChildren(bi(n < a ? "more" : "fewer"), h("p", { style: "margin:4px 0 0;font-size:26px;direction:ltr;text-align:center" }, "🎯 " + a + " / " + b, DIGITS[lang] ? h("span", { lang, style: "font-size:20px;color:#7a8499" }, "  (" + toNative(a, lang) + "/" + toNative(b, lang) + ")") : null));
      }
    } }, "✔");
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, "🍕"))),
      h("div", { class: "card" },
        h("div", { class: "target" }, guide("happy", 60), speakBtn(say1, "el", "Άκουσε το κλάσμα"), DIGITS[lang] ? h("span", { class: "fwrap" }, fracEl(a, b), nativeFrac(a, b, lang)) : fracEl(a, b)),
        term ? h("div", { class: "row", style: "justify-content:center" },
          h("button", { class: "chip", lang: "el", onclick: () => say(term.el, "el") }, "🔊 ", term.el),
          mother ? h("button", { class: "chip", lang: mother, dir: "rtl", onclick: () => say(term[mother], mother) }, "🔊 ", term[mother]) : null) : null,
        h("div", { class: "pic" }, svg), count, hint, check));
    later(() => say(say1, "el"), 300);
  }

  /* ---------- Παιχνίδι ακρόασης: ακούς τον ελληνικό όρο, βρίσκεις την κάρτα ---------- */
  function listenScreen() {
    const lang = S.lang, mother = lang === "el" ? null : lang;
    const ids = S.profile.words.filter(id => C.terms[id]);
    setDir(null);
    if (ids.length < 3) {
      return screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji" }, "🎧"))),
        h("div", { class: "card center" }, h("div", { class: "emoji", style: "font-size:64px" }, "📒 → 🎧"), bi("collect")));
    }
    if (!S.lround || S.lround.n >= 5) S.lround = { n: 0, ok: 0 };
    S.listen = (S.listen || 0) + 1;
    const pick = shuffle(ids, S.listen * 7).slice(0, 3);
    const target = pick[S.listen % pick.length];
    const T = C.terms[target];
    let done = false, tries = 0;
    const grid = h("div", { class: "grid g3" });
    for (const id of shuffle(pick, S.listen + 3)) {
      const t = C.terms[id];
      const btn = h("button", { class: "opt", style: "font-size:22px;flex-direction:column", lang: mother || "el", dir: mother ? "rtl" : "ltr", "aria-label": mother ? t[mother] : t.el, onclick: () => {
        if (done) return;
        const ok = id === target;
        btn.classList.remove("bad"); void btn.offsetWidth; btn.classList.add(ok ? "ok" : "bad");
        if (ok) {
          done = true; if (tries === 0) { celebrate(true); S.lround.ok++; } else beep(true); markDay(); saveProfile();
          S.lround.n++; later(S.lround.n >= 5 ? listenDone : listenScreen, 1300);
        }
        else { tries++; beep(false); if (tries === 1) later(() => say(T.el, "el"), 400); }
      } }, mother ? t[mother] : t.el);
      grid.append(btn);
    }
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, "🎧"))),
      h("div", { class: "card" },
        h("div", { class: "target" }, guide("happy", 60), h("button", { class: "icon-btn", style: "min-width:96px;min-height:96px;font-size:44px", "aria-label": "Άκου τη λέξη", onclick: () => say(T.el, "el") }, "🔊")),
        h("p", { class: "center muted", style: "direction:ltr" }, "👂 → 👆 · " + (S.lround.n + 1) + " / 5"),
        grid));
    later(() => say(T.el, "el"), 350);
  }

  /* ---------- Παιχνίδια v0.7: «Τάισε τον Μπρι» (σύρε κομμάτια) και «Δίκαιο μοίρασμα» ---------- */
  const FEED = [[1, 2], [1, 4], [3, 4], [1, 3], [2, 3], [2, 4], [3, 8], [5, 8], [5, 6]];
  const feedLine = (a, b, l) => (C.ui[l] || C.ui.el).feed.replace("{f}", fracInline(a, b));
  function rounds(game) { if (!S.rounds || S.rounds.g !== game || S.rounds.n >= 5) S.rounds = { g: game, n: 0, ok: 0, log: [] }; return S.rounds; }
  function gameDone(again, em) {
    const r = S.rounds || { n: 5, ok: 0 }; S.rounds = null;
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, em))),
      h("div", { class: "card center" }, guide("cheer", 110), bi("bravo"),
        h("div", { class: "starrow", style: "direction:ltr", role: "img", "aria-label": r.ok + " / 5" }, ...[0, 1, 2, 3, 4].map(i => h("span", { class: i < r.ok ? "on" : "" }, "⭐"))),
        h("div", { class: "row", style: "justify-content:center;margin-top:10px" },
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Ξανά", onclick: again }, "🔁"),
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Μενού", onclick: menuScreen }, "🏠")),
        reviewList(r.log || [])));
    confetti(60);
  }
  const ns = "http://www.w3.org/2000/svg";
  function sector(cx, cy, r, t0, t1) {
    const A = t => t * 2 * Math.PI - Math.PI / 2, large = (t1 - t0) > 0.5 ? 1 : 0;
    return `M${cx},${cy} L${(cx + r * Math.cos(A(t0))).toFixed(2)},${(cy + r * Math.sin(A(t0))).toFixed(2)} A${r},${r} 0 ${large} 1 ${(cx + r * Math.cos(A(t1))).toFixed(2)},${(cy + r * Math.sin(A(t1))).toFixed(2)} Z`;
  }
  // Κομμάτι πίτσας με πεπερόνι
  function sliceG(cx, cy, r, t0, t1, cls) {
    const g = document.createElementNS(ns, "g"); g.setAttribute("class", cls || "");
    const m = (t0 + t1) / 2 * 2 * Math.PI - Math.PI / 2, rr = r * 0.6;
    g.innerHTML = `<path d="${sector(cx, cy, r, t0, t1)}" fill="#ffd25e" stroke="#c98a2b" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="${sector(cx, cy, r, t0, t1)}" fill="none" stroke="#e9a83a" stroke-width="8" stroke-opacity=".55" clip-path="none" transform="translate(0 0)"/>` +
      `<circle cx="${(cx + rr * Math.cos(m)).toFixed(1)}" cy="${(cy + rr * Math.sin(m)).toFixed(1)}" r="${Math.max(4, r * 0.11)}" fill="#c0392b"/>` +
      ((t1 - t0) > 0.2 ? `<circle cx="${(cx + r * 0.32 * Math.cos(m + 0.35)).toFixed(1)}" cy="${(cy + r * 0.32 * Math.sin(m + 0.35)).toFixed(1)}" r="${Math.max(3, r * 0.07)}" fill="#3f8a3a"/>` : "");
    return g;
  }
  function feedScreen() {
    setDir(S.lang);
    const R = rounds("feed"), lang = S.lang, mother = lang !== "el" ? lang : null, P = S.profile;
    P.feedN = (P.feedN || 0);
    const [a, b] = FEED[Math.min(FEED.length - 1, Math.floor(P.feedN / 2) % FEED.length)];
    const onPlate = new Array(b).fill(false);
    let tries = 0, done = false;
    const pizza = document.createElementNS(ns, "svg"), plate = document.createElementNS(ns, "svg");
    pizza.setAttribute("viewBox", "0 0 140 140"); plate.setAttribute("viewBox", "0 0 140 140");
    pizza.setAttribute("class", "pz"); plate.setAttribute("class", "pz plate");
    pizza.setAttribute("aria-label", "Πίτσα"); plate.setAttribute("aria-label", "Πιάτο του Μπρι");
    const counter = h("div", { class: "pcount", style: "direction:ltr" });
    const hint = h("div", { class: "hint", hidden: true });
    function draw() {
      pizza.innerHTML = `<circle cx="70" cy="70" r="64" fill="#f6e7cf" stroke="#e0c9a6" stroke-width="2" stroke-dasharray="6 6"/>`;
      plate.innerHTML = `<circle cx="70" cy="70" r="66" fill="#fff" stroke="#c9d3e3" stroke-width="5"/><circle cx="70" cy="70" r="52" fill="none" stroke="#e3e8f2" stroke-width="3"/>`;
      for (let i = 0; i < b; i++) {
        const s = sliceG(70, 70, 60, i / b, (i + 1) / b, "slice2");
        s.setAttribute("tabindex", "0"); s.setAttribute("role", "button");
        s.setAttribute("aria-label", (onPlate[i] ? "Πάρε πίσω κομμάτι " : "Δώσε κομμάτι ") + (i + 1));
        s.dataset.i = i;
        (onPlate[i] ? plate : pizza).append(s);
        s.addEventListener("pointerdown", e => startDrag(e, i, s));
        s.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(i); } });
      }
      const n = onPlate.filter(Boolean).length;
      counter.replaceChildren(h("b", null, String(n)), " / " + b);
    }
    function toggle(i) {
      if (done) return;
      onPlate[i] = !onPlate[i];
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); tone(onPlate[i] ? 560 : 400, 0, 0.08, 0.05, "triangle"); } catch (e) { }
      draw();
      const el = (onPlate[i] ? plate : pizza).querySelector(`[data-i="${i}"]`); if (el) el.classList.add("pop");
    }
    function startDrag(e, i, s) {
      if (done) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      const ghost = document.createElementNS(ns, "svg"); ghost.setAttribute("viewBox", "0 0 140 140"); ghost.setAttribute("class", "ghost");
      ghost.append(s.cloneNode(true)); document.body.append(ghost);
      const sz = (onPlate[i] ? plate : pizza).getBoundingClientRect().width;
      ghost.style.width = ghost.style.height = sz + "px";
      const move = ev => { ghost.style.transform = `translate(${ev.clientX - sz / 2}px,${ev.clientY - sz / 2}px)`; };
      move(e); s.style.opacity = ".25";
      const up = ev => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
        ghost.remove(); s.style.opacity = "";
        const moved = Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10;
        const inRect = (el) => { const r = el.getBoundingClientRect(); return ev.clientX >= r.left - 20 && ev.clientX <= r.right + 20 && ev.clientY >= r.top - 20 && ev.clientY <= r.bottom + 20; };
        if (!moved) return toggle(i);
        if (!onPlate[i] && inRect(plate)) toggle(i);
        else if (onPlate[i] && !inRect(plate)) toggle(i);
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    }
    const bri = guide("happy", 92);
    const give = h("button", { class: "check", "aria-label": "Δώσε στον Μπρι", onclick: async () => {
      if (done) return;
      const n = onPlate.filter(Boolean).length;
      if (n === a) {
        done = true; R.n++; if (tries === 0) { R.ok++; celebrate(true); } else beep(true);
        R.log.push({ pic: shapeSVG("circle", a, b, 46), ans: fracEl(a, b), ok: tries === 0 });
        P.feedN++; markDay(); await saveProfile();
        bri.replaceWith(guide("cheer", 92)); plate.classList.add("eat"); hint.hidden = true;
        sayList([[C.ui.el.yum, "el"]]);
        later(() => R.n >= 5 ? gameDone(feedScreen, "😋") : feedScreen(), 1900);
      } else {
        tries++; beep(false); give.classList.remove("bad"); void give.offsetWidth; give.classList.add("bad");
        const key = n < a ? "feedMore" : "feedLess";
        hint.hidden = false; hint.replaceChildren(bi(key, false), h("p", { style: "margin:4px 0 0;font-size:26px;direction:ltr;text-align:center" }, "🎯 " + a + " / " + b));
        sayList(mother ? [[C.ui[mother][key], mother], [C.ui.el[key], "el"]] : [[C.ui.el[key], "el"]]);
      }
    } }, "🍽️ ✔");
    const elLine = feedLine(a, b, "el");
    const bubble = h("div", { class: "bubble big-b" },
      h("p", { lang: "el", dir: "ltr", html: elLine }),
      mother ? h("p", { class: "sub", lang: mother, dir: "rtl", html: feedLine(a, b, mother) }) : null);
    draw();
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "rnd", style: "direction:ltr" }, (R.n + 1) + " / 5"))),
      h("div", { class: "card" },
        h("div", { class: "hello" }, bri, bubble,
          h("div", { class: "col" }, speakBtn(elLine, "el", "Άκουσε"), mother ? speakBtn(feedLine(a, b, mother), mother, "Άκουσε στη μητρική") : null)),
        h("div", { class: "feed-area" },
          h("div", { class: "fcol" }, pizza, h("div", { class: "pcount muted" }, "🍕")),
          h("div", { class: "arrow", "aria-hidden": "true" }, "➜"),
          h("div", { class: "fcol" }, plate, counter)),
        hint, give));
    sayList(mother ? [[elLine, "el"], [feedLine(a, b, mother), mother]] : [[elLine, "el"]]);
  }

  // «Δίκαιο μοίρασμα»: ποιο σχήμα είναι κομμένο σε ίσα κομμάτια;
  function cutShape(weights, kind, size) {
    const svg = document.createElementNS(ns, "svg"); size = size || 104;
    const tot = weights.reduce((x, y) => x + y, 0);
    if (kind === "bar") {
      svg.setAttribute("viewBox", "0 0 160 70"); svg.setAttribute("width", size * 1.3); svg.setAttribute("height", size * 1.3 * 70 / 160);
      let x = 4, g = "";
      weights.forEach((w, i) => { const wd = 152 * w / tot; g += `<rect x="${x.toFixed(1)}" y="6" width="${wd.toFixed(1)}" height="58" fill="${i % 2 ? "#a0683f" : "#8d5a3b"}" stroke="#4a2f1f" stroke-width="3"/>`; x += wd; });
      svg.innerHTML = g;
    } else {
      svg.setAttribute("viewBox", "0 0 140 140"); svg.setAttribute("width", size); svg.setAttribute("height", size);
      let acc = 0;
      weights.forEach(w => { const t0 = acc / tot; acc += w; svg.append(sliceG(70, 70, 64, t0, acc / tot)); });
    }
    svg.setAttribute("aria-hidden", "true");
    return svg;
  }
  function unequal(b, seed) {
    for (let k = 0; k < 50; k++) {
      const w = Array.from({ length: b }, (_, i) => 0.45 + ((Math.sin(seed * 97.1 + i * 13.7 + k * 7.3) + 1) / 2) * 1.4);
      if (Math.max(...w) / Math.min(...w) > 1.7) return w;
    }
    return Array.from({ length: b }, (_, i) => i ? 1 : 2.4);
  }
  function fairScreen() {
    setDir(S.lang);
    const R = rounds("fair"), lang = S.lang, mother = lang !== "el" ? lang : null, P = S.profile;
    P.fairN = (P.fairN || 0);
    const bs = [2, 3, 4, 4, 6, 3, 8], b = bs[P.fairN % bs.length], kind = P.fairN % 3 === 2 ? "bar" : "circle";
    const opts = shuffle([{ ok: true, w: new Array(b).fill(1) }, { ok: false, w: unequal(b, P.fairN + 1) }, { ok: false, w: unequal(b, P.fairN + 7) }], P.fairN * 3 + 1);
    let answered = false, tries = 0;
    const q = C.ui.el.fair, qm = mother ? C.ui[mother].fair : null;
    const btns = opts.map(o => {
      const btn = h("button", { class: "opt fair", "aria-label": o.ok ? "Σχήμα" : "Σχήμα", onclick: async () => {
        if (answered) return;
        if (o.ok) {
          answered = true; btn.classList.add("ok"); R.n++; if (tries === 0) { R.ok++; celebrate(true); } else beep(true);
          R.log.push({ pic: cutShape(o.w, kind, 46), ans: h("span", { lang: "el" }, "= " + C.terms.isa.el), ok: tries === 0 });
          P.fairN++; markDay(); if (!P.words.includes("isa")) P.words.push("isa"); await saveProfile();
          btn.append(h("span", { class: "eqtag", lang: "el" }, "✔ " + C.terms.isa.el));
          sayList(mother ? [[C.terms.isa.el, "el"], [C.terms.isa[mother], mother]] : [[C.terms.isa.el, "el"]]);
          later(() => R.n >= 5 ? gameDone(fairScreen, "⚖️") : fairScreen(), 1900);
        } else {
          tries++; btn.classList.remove("bad"); void btn.offsetWidth; btn.classList.add("bad"); beep(false); btn.disabled = true;
          sayList(mother ? [[C.ui[mother].again, mother]] : [[C.ui.el.again, "el"]]);
        }
      } }, cutShape(o.w, kind, 96));
      return btn;
    });
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "rnd", style: "direction:ltr" }, (R.n + 1) + " / 5"))),
      h("div", { class: "card" },
        h("div", { class: "hello" }, guide("think", 80),
          h("div", { class: "bubble big-b" }, h("p", { lang: "el", dir: "ltr" }, q), qm ? h("p", { class: "sub", lang: mother, dir: "rtl" }, qm) : null),
          h("div", { class: "col" }, speakBtn(q, "el", "Άκουσε"), qm ? speakBtn(qm, mother, "Άκουσε στη μητρική") : null)),
        h("div", { class: "grid g3", style: "margin-top:12px" }, ...btns)));
    sayList(mother ? [[qm, mother], [q, "el"]] : [[q, "el"]]);
  }

  /* ---------- ⚔️ Μονομαχία: με τον υπολογιστή (3 επίπεδα) ή 2 παίκτες στην ίδια συσκευή ---------- */
  const DUEL_N = 10;
  const BOT = { easy: { em: "🐢", min: 4, max: 5, t: [5200, 7500] }, mid: { em: "🐇", min: 6, max: 7, t: [3600, 5200] }, hard: { em: "🦅", min: 8, max: 10, t: [2200, 3600] } };
  function duelQuestions(seed) {
    let s = seed || Date.now() % 100000; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const bs = [2, 3, 4, 4, 5, 6, 8, 3, 4, 6], out = [];
    for (let i = 0; i < DUEL_N; i++) {
      const b = bs[Math.floor(rnd() * bs.length)], a = 1 + Math.floor(rnd() * (b - 1));
      const kind = rnd() < 0.5 ? "circle" : "rect";
      const cand = [[a, b], [b - a, b], [a < b - 1 ? a + 1 : a - 1, b], [a, b < 8 ? b + 1 : b - 1], [b, a + b]];
      const seen = new Set(), opts = [];
      for (const c of cand) { const k = c.join("/"); if (c[0] > 0 && c[0] <= c[1] && !seen.has(k) && opts.length < 3) { seen.add(k); opts.push(c); } }
      out.push({ a, b, kind, opts: shuffle(opts, i * 5 + b) });
    }
    return out;
  }
  function duelMenu() {
    setDir(S.lang);
    const st = S.profile.duel || { w: 0, l: 0, d: 0 };
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, "⚔️"))),
      h("div", { class: "card center" },
        h("div", { class: "vs-head", dir: "ltr" }, h("span", null, S.icon), h("b", null, "VS"), h("span", null, "🤖")),
        h("div", { class: "grid g3", style: "margin:14px 0" }, ...Object.entries(BOT).map(([k, B], i) =>
          h("button", { class: "big lvl lvl" + i, "aria-label": "Ρομπότ " + ["εύκολο", "μεσαίο", "δύσκολο"][i], onclick: () => duelBot(k) },
            h("span", { class: "emoji" }, "🤖" + B.em), h("span", { class: "lbl", style: "direction:ltr" }, "★".repeat(i + 1))))),
        h("button", { class: "big two", style: "width:100%", "aria-label": "Δύο παίκτες στην ίδια συσκευή", onclick: duelTwo },
          h("span", { class: "emoji" }, "🧒📱🧒"), h("span", { class: "lbl", style: "direction:ltr" }, "1 vs 1")),
        h("button", { class: "big kingdom", style: "width:100%;margin-top:12px", "aria-label": "Μάχη του Βασιλείου", onclick: battleScreen },
          h("span", { class: "emoji" }, "🏰⚔️👑"), h("span", { class: "lbl" }, "Μάχη του Βασιλείου")),
        h("p", { class: "muted", style: "direction:ltr;margin-top:12px" }, "🏆 " + st.w + " · 🤝 " + st.d + " · 🤖 " + st.l)));
  }
  function duelBot(level) {
    setDir(null);
    const B = BOT[level], Q = duelQuestions(), lang = S.lang, m = lang !== "el" ? lang : null;
    const nOk = B.min + Math.floor(Math.random() * (B.max - B.min + 1));
    const botOk = shuffle(Array.from({ length: DUEL_N }, (_, i) => i < nOk), Date.now() % 997);
    let i = 0, me = 0, bot = 0; const log = [];
    const tok0 = SCREEN;
    function round() {
      const q = Q[i]; let mine = null, botDone = false, botRight = botOk[i];
      const sb = h("div", { class: "score", dir: "ltr" },
        h("span", { class: "pl" }, S.icon, h("b", null, String(me))), h("span", { class: "qn" }, (i + 1) + " / " + DUEL_N),
        h("span", { class: "pl" }, h("b", null, String(bot)), "🤖" + B.em));
      const botBox = h("div", { class: "botbox thinking", dir: "ltr" }, "🤖 ", h("span", { class: "dots" }, "💭"));
      const btns = q.opts.map(f => h("button", { class: "opt", "aria-label": f.join(" / "), onclick: () => pick(f, btn(f)) }, fracEl(f[0], f[1])));
      const btn = f => btns[q.opts.indexOf(f)];
      function maybeNext() {
        if (mine === null || !botDone) return;
        btns.forEach((b2, k) => { if (q.opts[k][0] === q.a && q.opts[k][1] === q.b) b2.classList.add("ok"); });
        log.push({ pic: shapeSVG(q.kind, q.a, q.b, 46), ans: fracEl(q.a, q.b), ok: mine, bot: botRight });
        sb.replaceWith(h("div", { class: "score", dir: "ltr" }, h("span", { class: "pl" }, S.icon, h("b", null, String(me))), h("span", { class: "qn" }, (i + 1) + " / " + DUEL_N), h("span", { class: "pl" }, h("b", null, String(bot)), "🤖" + B.em)));
        later(() => { i++; i < DUEL_N ? round() : finish(); }, 1300);
      }
      function pick(f, b2) {
        if (mine !== null) return;
        mine = f[0] === q.a && f[1] === q.b; if (mine) me++;
        b2.classList.add(mine ? "ok" : "bad"); beep(mine); btns.forEach(x => x.disabled = true);
        maybeNext();
      }
      const t = B.t[0] + Math.random() * (B.t[1] - B.t[0]);
      later(() => {
        botDone = true; if (botRight) bot++;
        botBox.classList.remove("thinking"); botBox.classList.add(botRight ? "y" : "n");
        botBox.replaceChildren("🤖 ", botRight ? "✔" : "✖");
        maybeNext();
      }, t);
      screen(topBar(duelMenu, h("div", { class: "row" }, h("span", { class: "emoji" }, "⚔️"))),
        sb,
        h("div", { class: "card" },
          h("div", { class: "row", style: "justify-content:space-between;flex-wrap:nowrap" },
            h("div", { class: "row" }, speakBtn(C.ui.el.duelQ, "el", "Άκουσε"), m ? speakBtn(C.ui[m].duelQ, m, "Άκουσε στη μητρική") : null), botBox),
          h("div", { class: "pic" }, shapeSVG(q.kind, q.a, q.b, 150)),
          h("div", { class: "grid g3", dir: "ltr" }, ...btns)));
      if (i === 0) sayList(m ? [[C.ui[m].duelQ, m], [C.ui.el.duelQ, "el"]] : [[C.ui.el.duelQ, "el"]]);
    }
    async function finish() {
      const res = me > bot ? "win" : me < bot ? "lose" : "draw";
      const p = S.profile; p.duel = p.duel || { w: 0, l: 0, d: 0 }; p.duel[res === "win" ? "w" : res === "lose" ? "l" : "d"]++;
      markDay(); await saveProfile();
      screen(topBar(duelMenu, h("div", { class: "row" }, h("span", { class: "emoji" }, "⚔️"))),
        h("div", { class: "card center" }, guide(res === "lose" ? "think" : "cheer", 96),
          h("div", { class: "vs-head", dir: "ltr" }, h("span", null, S.icon, h("b", null, " " + me)), h("b", null, res === "win" ? "🏆" : res === "draw" ? "🤝" : "🤖"), h("span", null, h("b", null, bot + " "), "🤖" + B.em)),
          bi(res),
          h("div", { class: "row", style: "justify-content:center;margin-top:8px" },
            h("button", { class: "big", style: "min-width:120px", "aria-label": "Ξανά", onclick: () => duelBot(level) }, "🔁"),
            h("button", { class: "big", style: "min-width:120px", "aria-label": "Επίπεδο", onclick: duelMenu }, "⚔️"),
            h("button", { class: "big", style: "min-width:120px", "aria-label": "Μενού", onclick: menuScreen }, "🏠")),
          reviewList(log, true)));
      if (res === "win") confetti(80);
    }
    round();
  }
  // Δύο παίκτες, μία συσκευή: ο πάνω βλέπει ανάποδα (κάθονται απέναντι)
  function duelTwo() {
    setDir(null);
    const Q = duelQuestions(), sc = [0, 0], log = [];
    let i = 0;
    function round() {
      const q = Q[i]; let over = false; const wrong = [false, false];
      const halves = [0, 1].map(pIdx => {
        const btns = q.opts.map(f => h("button", { class: "opt", "aria-label": "Παίκτης " + (pIdx + 1) + ": " + f.join(" / "), onclick: () => tap(pIdx, f, btns) }, fracEl(f[0], f[1])));
        return { el: h("div", { class: "half p" + pIdx, dir: "ltr" },
          h("div", { class: "hs" }, h("span", { class: "who" }, pIdx ? "🧒🏽" : "🧒"), h("b", null, String(sc[pIdx])), h("span", { class: "qn" }, (i + 1) + "/" + DUEL_N)),
          h("div", { class: "pic" }, shapeSVG(q.kind, q.a, q.b, 104)),
          h("div", { class: "grid g3" }, ...btns)), btns };
      });
      function reveal(winner) {
        over = true;
        // Μόνο ο νικητής του γύρου βλέπει «δική του» σωστή απάντηση· ο άλλος βλέπει τη σωστή με περίγραμμα και ότι τον πρόλαβαν
        halves.forEach((H, idx) => {
          H.btns.forEach((b2, k) => { b2.disabled = true; if (q.opts[k][0] === q.a && q.opts[k][1] === q.b) b2.classList.add(idx === winner ? "ok" : "shown"); });
          const msg = winner === null ? "🤝 ✖ ✖" : idx === winner ? "✔ +1 ⭐" : "⚡ " + (winner ? "🧒🏽" : "🧒") + " +1";
          H.el.append(h("div", { class: "round-flag " + (winner === null ? "none" : idx === winner ? "win" : "lose") }, msg));
        });
        if (winner !== null) { halves[winner].el.classList.add("won"); halves[1 - winner].el.classList.add("beaten"); }
        if (winner !== null) { const sEl = halves[winner].el.querySelector(".hs b"); if (sEl) { sEl.textContent = String(sc[winner]); sEl.classList.add("bump"); } }
        log.push({ pic: shapeSVG(q.kind, q.a, q.b, 46), ans: fracEl(q.a, q.b), who: winner === null ? "—" : winner ? "🧒🏽" : "🧒" });
        later(() => { i++; i < DUEL_N ? round() : finish(); }, 1400);
      }
      function tap(pIdx, f, btns) {
        if (over || wrong[pIdx]) return;
        const ok = f[0] === q.a && f[1] === q.b;
        if (ok) { sc[pIdx]++; beep(true); reveal(pIdx); }
        else { wrong[pIdx] = true; beep(false); btns.forEach(b2 => b2.disabled = true); halves[pIdx].el.classList.add("locked"); if (wrong[0] && wrong[1]) reveal(null); }
      }
      screen(h("div", { class: "duo" }, halves[1].el, h("div", { class: "mid" }, h("button", { class: "icon-btn", "aria-label": "Έξοδος", onclick: duelMenu }, "⬅️"), h("b", null, "⚔️")), halves[0].el));
    }
    function finish() {
      const w = sc[0] > sc[1] ? 0 : sc[1] > sc[0] ? 1 : null;
      markDay(); saveProfile();
      screen(topBar(duelMenu, h("div", { class: "row" }, h("span", { class: "emoji" }, "⚔️"))),
        h("div", { class: "card center" }, guide("cheer", 96),
          h("div", { class: "vs-head", dir: "ltr" }, h("span", null, "🧒", h("b", null, " " + sc[0])), h("b", null, w === null ? "🤝" : "🏆 " + (w ? "🧒🏽" : "🧒")), h("span", null, h("b", null, sc[1] + " "), "🧒🏽")),
          bi(w === null ? "draw" : "bravo"),
          h("div", { class: "row", style: "justify-content:center;margin-top:8px" },
            h("button", { class: "big", style: "min-width:120px", "aria-label": "Ξανά", onclick: duelTwo }, "🔁"),
            h("button", { class: "big", style: "min-width:120px", "aria-label": "Μενού", onclick: menuScreen }, "🏠")),
          reviewList(log)));
      confetti(80);
    }
    round();
  }

  /* ================= 🏰 Μάχη του Βασιλείου: σπαθιά + κλάσματα, 2 παίκτες ================= */
  const WEAPONS = {
    wood: { n: "Ξύλινο σπαθί", em: "🪵", dmg: 12, tier: 0 },
    sword: { n: "Σιδερένιο σπαθί", em: "🗡️", dmg: 16, tier: 1 },
    spear: { n: "Δόρυ", em: "🔱", dmg: 18, tier: 2, first: true },
    axe: { n: "Τσεκούρι", em: "🪓", dmg: 21, tier: 2 },
    magic: { n: "Μαγικό σπαθί", em: "✨", dmg: 26, tier: 3 }
  };
  const LEADERS = {
    none: { n: "Χωρίς αρχηγό", em: "", hp: 0, dmg: 0, shield: 0 },
    captain: { n: "Λοχαγός", em: "🎖️", hp: 20, dmg: 0, shield: 0, d: "+20 ζωή" },
    knight: { n: "Ιππότης", em: "🐴", hp: 0, dmg: 6, shield: 0, d: "+6 δύναμη" },
    general: { n: "Στρατηγός", em: "🛡️", hp: 10, dmg: 0, shield: 1, d: "+10 ζωή, μπλοκάρει 1 χτύπημα" }
  };
  const RANKS = [["Στρατιώτης", "", "Στρατιώτη"], ["Αξιωματικός", "★", "Αξιωματικό"], ["Αρχηγός", "★★", "Αρχηγό"], ["Ιππότης του Βασιλιά", "★★★", "Ιππότη του Βασιλιά"], ["Θρύλος", "👑", "Θρύλο"]];
  const rankOf = p => RANKS[Math.min(p.wins, RANKS.length - 1)];
  const WDESC = w => "δύναμη " + w.dmg + (w.first ? " · διπλό 1ο χτύπημα" : "");
  const P_COLORS = [{ c: "#2f6fd6", d: "#1b4a99", n: "Μπλε", keys: ["A", "S", "D"] }, { c: "#d6452f", d: "#982b1b", n: "Κόκκινος", keys: ["J", "K", "L"] }];
  const BKEYS = [["a", "s", "d"], ["j", "k", "l"]], BKEYS_ALT = [["1", "2", "3"], ["arrowleft", "arrowdown", "arrowright"]];
  async function battleState() {
    let s = await DB.get("battle");
    if (!s || !s.p) s = { p: [0, 1].map(i => ({ name: "Παίκτης " + (i + 1), weapon: "wood", leader: "none", wins: 0 })) };
    return s;
  }
  function weaponSVG(k) {
    switch (k) {
      case "sword": return `<rect x="-3" y="-8" width="6" height="16" rx="2" fill="#6b4423"/><rect x="-12" y="-12" width="24" height="5" rx="2" fill="#c9a227"/><path d="M-4,-12 L-4,-82 L0,-92 L4,-82 L4,-12 Z" fill="#dfe6ee" stroke="#7a8794" stroke-width="1.5"/><path d="M0,-14 L0,-86" stroke="#fff" stroke-width="1.2" opacity=".8"/>`;
      case "spear": return `<rect x="-2.5" y="-100" width="5" height="120" rx="2" fill="#8a5a2b"/><path d="M-7,-98 L0,-126 L7,-98 Z" fill="#cfd8e3" stroke="#6d7a88" stroke-width="1.5"/><path d="M-6,-96 h12" stroke="#c0392b" stroke-width="4"/>`;
      case "axe": return `<rect x="-3" y="-84" width="6" height="96" rx="2" fill="#7a4b22"/><path d="M3,-82 C30,-92 34,-58 3,-56 Z" fill="#c4ccd6" stroke="#5f6b78" stroke-width="2"/><path d="M-3,-80 C-16,-76 -16,-62 -3,-60 Z" fill="#aab3bf"/>`;
      case "magic": return `<rect x="-3" y="-8" width="6" height="16" rx="2" fill="#3b2a6b"/><rect x="-13" y="-12" width="26" height="5" rx="2" fill="#f2c230"/><path d="M-5,-12 L-5,-88 L0,-100 L5,-88 L5,-12 Z" fill="#8fe3ff" stroke="#3aa0d8" stroke-width="1.5"/><path d="M-5,-12 L-5,-88 L0,-100 L5,-88 L5,-12 Z" fill="#bff3ff" opacity=".6" class="glow"/><circle cx="8" cy="-60" r="2" fill="#fff"/><circle cx="-9" cy="-35" r="1.6" fill="#fff"/><circle cx="6" cy="-92" r="1.8" fill="#fff"/>`;
      default: return `<rect x="-3" y="-8" width="6" height="16" rx="2" fill="#5a3a1c"/><rect x="-10" y="-11" width="20" height="4" rx="2" fill="#8a5a2b"/><path d="M-4,-11 L-4,-72 Q0,-82 4,-72 L4,-11 Z" fill="#c28a52" stroke="#8a5a2b" stroke-width="1.5"/>`;
    }
  }
  function soldierSVG(col, p) {
    const L = p.leader, cape = L === "captain" ? "#b3261e" : L === "general" ? "#6a3fa0" : L === "knight" ? "#1f7a4d" : null;
    const plume = L === "knight" ? "#f2c230" : col.c, rk = Math.min(p.wins, 4);
    return `<g class="sol">
      <ellipse cx="0" cy="2" rx="44" ry="8" fill="#000" opacity=".22"/>
      ${cape ? `<path d="M-14,-112 Q-40,-60 -30,-14 L16,-14 Q6,-70 10,-112 Z" fill="${cape}" stroke="#00000033" stroke-width="2"/>` : ""}
      <g class="legs"><rect x="-17" y="-50" width="13" height="44" rx="5" fill="#3b3f4a"/><rect x="4" y="-50" width="13" height="44" rx="5" fill="#3b3f4a"/>
        <rect x="-21" y="-10" width="19" height="11" rx="4" fill="#4a2f1b"/><rect x="2" y="-10" width="21" height="11" rx="4" fill="#4a2f1b"/></g>
      <g transform="translate(-24,-82)"><g class="shield"><ellipse cx="0" cy="0" rx="20" ry="26" fill="${col.d}" stroke="#d9dde3" stroke-width="4"/><path d="M0,-16 L0,16 M-12,0 L12,0" stroke="#f2c230" stroke-width="4"/></g></g>
      <path d="M-22,-112 Q0,-122 22,-112 L24,-48 Q0,-40 -24,-48 Z" fill="${col.c}" stroke="${col.d}" stroke-width="2"/>
      <path d="M-16,-108 Q0,-116 16,-108 L15,-76 Q0,-68 -15,-76 Z" fill="#c9d2dc" stroke="#8793a1" stroke-width="2"/>
      <path d="M-14,-100 Q0,-104 14,-100" stroke="#fff" stroke-width="2" opacity=".6" fill="none"/>
      <rect x="-24" y="-56" width="48" height="8" rx="3" fill="#4a2f1b"/><rect x="-4" y="-57" width="8" height="10" rx="2" fill="#f2c230"/>
      ${rk ? `<text x="0" y="-84" text-anchor="middle" font-size="11" fill="#f2c230" font-weight="700">${RANKS[rk][1] === "👑" ? "♛" : RANKS[rk][1]}</text>` : ""}
      <circle cx="2" cy="-134" r="20" fill="#f1c7a1"/>
      <circle cx="10" cy="-136" r="3" fill="#1d2433"/><path d="M6,-124 Q11,-121 15,-125" stroke="#7a3b2a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M-19,-136 Q-18,-160 3,-160 Q24,-160 24,-138 L20,-138 L20,-130 L14,-130 L14,-142 L-12,-142 L-12,-126 L-19,-126 Z" fill="#aeb8c4" stroke="#6d7a88" stroke-width="2"/>
      <path d="M2,-160 Q-14,-182 -30,-166 Q-14,-170 -4,-156 Z" fill="${plume}" stroke="#00000033" stroke-width="1.5"/>
      ${L === "general" ? `<path d="M-10,-162 L-4,-174 L2,-164 L8,-176 L12,-160 Z" fill="#f2c230"/>` : ""}
      <path d="M12,-104 Q26,-96 30,-80" stroke="${col.c}" stroke-width="12" stroke-linecap="round" fill="none"/>
      <g transform="translate(31,-78)"><g class="weap" style="transform-origin:0px 0px">${weaponSVG(p.weapon)}</g></g>
      <circle cx="31" cy="-78" r="7" fill="#f1c7a1"/>
    </g>`;
  }
  function kingSVG() {
    return `<g class="king" transform="translate(400,236)">
      <rect x="-46" y="-96" width="92" height="104" rx="10" fill="#7a1f2b" stroke="#c9a227" stroke-width="5"/>
      <path d="M-46,-96 L-52,-120 L-30,-104 L0,-128 L30,-104 L52,-120 L46,-96 Z" fill="#c9a227"/>
      <path d="M-28,8 Q-30,-40 0,-50 Q30,-40 28,8 Z" fill="#6a3fa0" stroke="#3e2363" stroke-width="2"/>
      <path d="M-28,8 Q-30,-40 0,-50 L0,8 Z" fill="#fff" opacity=".12"/>
      <circle cx="0" cy="-64" r="16" fill="#f1c7a1"/><path d="M-14,-58 Q0,-34 14,-58 Q8,-50 0,-50 Q-8,-50 -14,-58 Z" fill="#e8e3da"/>
      <circle cx="-6" cy="-67" r="2.2" fill="#1d2433"/><circle cx="6" cy="-67" r="2.2" fill="#1d2433"/>
      <path d="M-16,-78 L-16,-96 L-8,-86 L0,-100 L8,-86 L16,-96 L16,-78 Z" fill="#f2c230" stroke="#b8860b" stroke-width="1.5"/><circle cx="0" cy="-88" r="2.6" fill="#d6452f"/>
      <g class="scepter"><rect x="24" y="-60" width="4" height="56" rx="2" fill="#c9a227"/><circle cx="26" cy="-64" r="6" fill="#8fe3ff" stroke="#c9a227" stroke-width="2"/></g>
    </g>`;
  }
  function arenaSVG(st) {
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 800 330"); svg.setAttribute("class", "arena"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Πεδίο μάχης μπροστά στο κάστρο");
    svg.innerHTML = `<defs><linearGradient id="bsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc3ea"/><stop offset="1" stop-color="#dff1fb"/></linearGradient>
        <linearGradient id="bgr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8bc36a"/><stop offset="1" stop-color="#5c9a44"/></linearGradient></defs>
      <rect width="800" height="330" fill="url(#bsky)"/>
      <circle cx="700" cy="56" r="30" fill="#ffe17a" opacity=".9"/>
      <g fill="#fff" opacity=".85"><ellipse cx="140" cy="60" rx="46" ry="14"/><ellipse cx="170" cy="50" rx="30" ry="14"/><ellipse cx="560" cy="80" rx="40" ry="12"/></g>
      <g fill="#b9c2cf" stroke="#8a95a5" stroke-width="2">
        <rect x="250" y="70" width="300" height="160"/><rect x="230" y="40" width="60" height="190"/><rect x="510" y="40" width="60" height="190"/><rect x="370" y="20" width="60" height="210"/>
        ${[230, 245, 260, 275, 370, 385, 400, 415, 510, 525, 540, 555].map(x => `<rect x="${x}" y="${x >= 370 && x < 430 ? 8 : 28}" width="10" height="14"/>`).join("")}
      </g>
      <path d="M260 78 h280" stroke="#8a95a5" stroke-width="2"/><rect x="380" y="170" width="40" height="60" rx="20" fill="#5b4636"/>
      <g class="flags"><path d="M260,40 v-30" stroke="#5b4636" stroke-width="3"/><path class="flag" d="M260,10 l26,8 l-26,8 Z" fill="${P_COLORS[0].c}"/>
        <path d="M540,40 v-30" stroke="#5b4636" stroke-width="3"/><path class="flag" d="M540,10 l26,8 l-26,8 Z" fill="${P_COLORS[1].c}"/>
        <path d="M400,20 v-18" stroke="#5b4636" stroke-width="3"/><path class="flag" d="M400,2 l22,7 l-22,7 Z" fill="#f2c230"/></g>
      <rect x="0" y="228" width="800" height="102" fill="url(#bgr)"/>
      <path d="M0,232 Q200,222 400,232 T800,232" stroke="#a9d98c" stroke-width="4" fill="none" opacity=".7"/>
      ${kingSVG()}
      <g transform="translate(220,300)"><g class="pl p0">${soldierSVG(P_COLORS[0], st.p[0])}</g></g>
      <g transform="translate(580,300) scale(-1,1)"><g class="pl p1">${soldierSVG(P_COLORS[1], st.p[1])}</g></g>
      <g class="fx"></g>`;
    return svg;
  }
  function clang() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); tone(1250, 0, 0.12, 0.07, "square"); tone(830, 0.02, 0.2, 0.06, "triangle"); tone(1900, 0, 0.06, 0.03, "sawtooth"); } catch (e) { } }

  async function battleScreen() {
    setDir(null);
    const st = await battleState();
    let Q = duelQuestions(), qi = 0, over = false, busy = false;
    const pl = st.p.map((p, i) => {
      const Ld = LEADERS[p.leader], max = 60 + Ld.hp + Math.min(p.wins, 4) * 5;
      return { p, i, hp: max, max, shield: Ld.shield, firstHit: true, locked: false };
    });
    const arena = arenaSVG(st);
    const hpBars = pl.map(P => h("div", { class: "hp" }, h("i", { style: "width:100%" }), h("em", null, P.hp + " / " + P.max)));
    const panels = pl.map((P, i) => {
      const W = WEAPONS[P.p.weapon], Ld = LEADERS[P.p.leader], R = rankOf(P.p);
      const btns = [0, 1, 2].map(k => h("button", { class: "opt bopt", "aria-label": "Παίκτης " + (i + 1) + " επιλογή " + (k + 1), onclick: () => answer(i, k) }));
      return { el: h("div", { class: "bpanel p" + i, style: "--pc:" + P_COLORS[i].c + ";--pd:" + P_COLORS[i].d },
        h("div", { class: "bhead" }, h("b", null, (i ? "🔴 " : "🔵 ") + P.p.name), h("span", { class: "rank" }, R[1] + " " + R[0])),
        hpBars[i],
        h("div", { class: "gear" }, h("span", { title: W.n }, W.em + " " + W.n), Ld.em ? h("span", { title: Ld.n }, Ld.em + " " + Ld.n) : null, P.shield ? h("span", { class: "sh" }, "🛡️×" + P.shield) : null),
        h("div", { class: "bbtns" }, ...btns)), btns };
    });
    const qBox = h("div", { class: "bq" });
    const status = h("div", { class: "bstatus", "aria-live": "polite" }, "⚔️ " + "Ποιο κλάσμα είναι χρωματισμένο;");
    function setHP(i) {
      const P = pl[i]; const pct = Math.max(0, P.hp) / P.max * 100;
      hpBars[i].querySelector("i").style.width = pct + "%"; hpBars[i].querySelector("i").className = pct < 30 ? "low" : "";
      hpBars[i].querySelector("em").textContent = Math.max(0, P.hp) + " / " + P.max;
    }
    function anim(sel, cls, ms) { const el = arena.querySelector(sel); if (!el) return; el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
    function floatText(i, txt, color) {
      const x = i ? 580 : 220, t = document.createElementNS(ns, "text");
      t.setAttribute("x", x); t.setAttribute("y", 120); t.setAttribute("text-anchor", "middle"); t.setAttribute("class", "dmg"); t.setAttribute("fill", color || "#fff");
      t.textContent = txt; arena.querySelector(".fx").append(t); setTimeout(() => t.remove(), 1100);
    }
    function showQ() {
      if (qi >= Q.length) { Q = duelQuestions(); qi = 0; }
      const q = Q[qi]; pl.forEach(P => P.locked = false); busy = false;
      qBox.replaceChildren(shapeSVG(q.kind, q.a, q.b, 120));
      panels.forEach((Pn, i) => Pn.btns.forEach((b, k) => {
        b.className = "opt bopt"; b.disabled = !q.opts[k]; b.hidden = !q.opts[k];
        if (q.opts[k]) b.replaceChildren(h("kbd", null, P_COLORS[i].keys[k]), fracEl(q.opts[k][0], q.opts[k][1]));
      }));
      panels.forEach(Pn => Pn.el.classList.remove("locked"));
    }
    function answer(i, k) {
      if (over || busy || pl[i].locked) return;
      const q = Q[qi], f = q.opts[k]; if (!f) return;
      const ok = f[0] === q.a && f[1] === q.b, btn = panels[i].btns[k];
      if (!ok) {
        pl[i].locked = true; btn.classList.add("bad"); beep(false); panels[i].el.classList.add("locked");
        anim(".pl.p" + i, "stumble", 600); floatText(i, "✖", "#ffd0d0");
        if (pl[0].locked && pl[1].locked) { busy = true; status.textContent = "🤝 ✖ ✖ — " + q.a + "/" + q.b; later(() => { qi++; showQ(); }, 1300); }
        return;
      }
      busy = true; btn.classList.add("ok");
      const A = pl[i], D = pl[1 - i], W = WEAPONS[A.p.weapon], Ld = LEADERS[A.p.leader];
      let dmg = W.dmg + Ld.dmg; if (W.first && A.firstHit) dmg *= 2; A.firstHit = false;
      anim(".pl.p" + i, "atk", 700); clang();
      setTimeout(() => {
        if (D.shield > 0) { D.shield--; anim(".pl.p" + (1 - i), "block", 600); floatText(1 - i, "🛡️ 0", "#cfe9ff"); dmg = 0;
          const sh = panels[1 - i].el.querySelector(".sh"); if (sh) sh.textContent = "🛡️×" + D.shield; }
        else { D.hp -= dmg; anim(".pl.p" + (1 - i), "hit", 600); floatText(1 - i, "-" + dmg, "#fff"); setHP(1 - i); }
        status.textContent = (i ? "🔴 " : "🔵 ") + A.p.name + " ✔ " + q.a + "/" + q.b + (dmg ? "  ⚔️ -" + dmg : "  🛡️");
        if (D.hp <= 0) { over = true; arena.querySelector(".pl.p" + (1 - i)).classList.add("ko"); arena.querySelector(".king").classList.add("cheer"); beep(true, true);
          later(() => battleWin(st, i), 1600); }
        else later(() => { qi++; showQ(); }, 1100);
      }, 330);
    }
    const tokKeys = SCREEN + 1;
    const onKey = e => {
      if (SCREEN !== tokKeys) return window.removeEventListener("keydown", onKey);
      const key = e.key.toLowerCase();
      for (let i = 0; i < 2; i++) { let k = BKEYS[i].indexOf(key); if (k < 0) k = BKEYS_ALT[i].indexOf(key); if (k >= 0) { e.preventDefault(); answer(i, k); return; } }
    };
    window.addEventListener("keydown", onKey);
    screen(h("div", { class: "battle" },
      h("div", { class: "btop" }, h("button", { class: "icon-btn", "aria-label": "Πίσω", onclick: duelMenu }, "⬅️"), h("b", null, "🏰 Μάχη του Βασιλείου"), h("span", { class: "muted keyhint" }, "🔵 A S D · J K L 🔴")),
      h("div", { class: "arena-wrap" }, arena),
      status,
      h("div", { class: "bgrid" }, panels[0].el, qBox, panels[1].el)));
    showQ();
    sayList([[C.ui.el.duelQ, "el"]]);
  }

  // 👑 Ο Βασιλιάς ανταμείβει: ο νικητής ανοίγει το μπαούλο και διαλέγει, ο άλλος παίρνει ένα από τα υπόλοιπα
  async function battleWin(st, w) {
    const W = st.p[w], Lz = st.p[1 - w];
    const oldRank = rankOf(W)[0]; W.wins++; const newRank = rankOf(W)[0];
    const pool = [];
    for (const [k, x] of Object.entries(WEAPONS)) if (x.tier > WEAPONS[W.weapon].tier) pool.push({ t: "weapon", k, ...x, d: WDESC(x) });
    for (const [k, x] of Object.entries(LEADERS)) if (k !== "none" && k !== W.leader) pool.push({ t: "leader", k, ...x });
    for (const [k, x] of Object.entries(WEAPONS)) if (pool.length < 3 && k !== W.weapon && !pool.find(y => y.k === k)) pool.push({ t: "weapon", k, ...x, d: WDESC(x) });
    const cards = shuffle(pool, Date.now() % 1000).slice(0, 3);
    await DB.set("battle", st);
    markDay();
    const chest = h("div", { class: "chest", "aria-hidden": "true" },
      h("div", { class: "lid" }), h("div", { class: "box" }, h("span", null, "🔒")));
    const result = h("div", { class: "bresult", hidden: true });
    const grid = h("div", { class: "cards" }, ...cards.map((c, idx) => h("button", { class: "rcard " + c.t, style: "animation-delay:" + (0.9 + idx * 0.15) + "s", "aria-label": c.n + ": " + (c.d || ""), onclick: () => pick(idx) },
      h("span", { class: "rem" }, c.em || "⚔️"), h("b", null, c.n), h("small", null, c.d || ""), h("i", null, c.t === "weapon" ? "Όπλο" : "Αρχηγός"))));
    async function pick(idx) {
      if (grid.dataset.done) return; grid.dataset.done = "1";
      const c = cards[idx]; if (c.t === "weapon") W.weapon = c.k; else W.leader = c.k;
      const rest = cards.filter((_, j) => j !== idx); const g = rest[Math.floor(Math.random() * rest.length)];
      let lzTxt = "";
      if (g) { if (g.t === "weapon") { if (WEAPONS[g.k].tier >= WEAPONS[Lz.weapon].tier) Lz.weapon = g.k; } else Lz.leader = g.k; lzTxt = (g.em || "") + " " + g.n; }
      [...grid.children].forEach((b, j) => { b.disabled = true; b.classList.add(j === idx ? "chosen" : (g && cards[j] === g ? "given" : "faded")); });
      await DB.set("battle", st); beep(true, true); confetti(50);
      result.hidden = false;
      result.replaceChildren(
        h("p", null, (w ? "🔴 " : "🔵 ") + W.name + " → ", h("b", null, (c.em || "") + " " + c.n)),
        g ? h("p", null, (w ? "🔵 " : "🔴 ") + Lz.name + " → ", h("b", null, lzTxt)) : null,
        h("div", { class: "row", style: "justify-content:center;margin-top:10px" },
          h("button", { class: "big", style: "min-width:150px", "aria-label": "Νέα μάχη", onclick: battleScreen }, "⚔️ Νέα μάχη"),
          h("button", { class: "big", style: "min-width:120px", "aria-label": "Μενού", onclick: menuScreen }, "🏠")));
    }
    setDir(null);
    screen(topBar(duelMenu, h("div", { class: "row" }, h("span", { class: "emoji" }, "👑"))),
      h("div", { class: "card center throne" },
        h("div", { class: "kingtalk" }, (() => { const s = document.createElementNS(ns, "svg"); s.setAttribute("viewBox", "330 100 140 150"); s.setAttribute("width", "110"); s.innerHTML = kingSVG(); s.querySelector(".king").classList.add("cheer"); return s; })(),
          h("div", { class: "bubble" }, h("p", null, "🏆 " + (w ? "🔴 " : "🔵 ") + W.name + "!"), h("p", { class: "sub" }, oldRank !== newRank ? "👑 Σε προάγω σε " + rankOf(W)[2] + "! " + rankOf(W)[1] : "👑 Μπράβο, γενναίε " + newRank + "!"))),
        chest,
        h("p", { class: "muted", style: "margin:6px 0" }, "Διάλεξε δώρο από το μπαούλο του Βασιλιά 👇"),
        grid, result,
        h("button", { class: "small-btn", style: "margin-top:14px", "aria-label": "Από την αρχή", onclick: async () => { if (confirm("Μηδενισμός όπλων και βαθμών;")) { await DB.set("battle", null); battleScreen(); } } }, "🔄 Από την αρχή")));
    sayList([[C.ui.el.win, "el"]]);
  }

  // Όλες οι φράσεις που μπορεί να πει η εφαρμογή (για τα ενσωματωμένα ηχητικά)
  function allSpeech() {
    const out = new Map(), add = (tx, l) => { if (!tx) return; const k = l + "/" + recKey(l, tx); if (!out.has(k)) out.set(k, { key: k, lang: l, text: speechText(tx, l) }); };
    for (const l of ["ar", "fa", "el"]) {
      add(C.languages[l].greet, l);
      for (const v of Object.values(C.ui[l])) if (!v.includes("{")) add(v, l);
      for (const tm of Object.values(C.terms)) { add(tm[l] || tm.el, l); add(FAMILY[l](tm[l] || tm.el), l); }
      for (const ph of C.phrases.teacher.concat(C.phrases.child)) add(ph[l] || ph.el, l);
      for (const [a, b] of FEED) add(feedLine(a, b, l), l);
    }
    for (const pr of C.problems) { const T = C.templates[pr.type]; add(fill(T.ar, pr, "ar"), "ar"); add(fill(T.fa, pr, "fa"), "fa"); add(fill(T.s2, pr, "el"), "el"); add(fill(T.s3, pr, "el"), "el"); }
    for (const [a, b] of BUILD) add(`${a} / ${b}`, "el");
    return [...out.values()];
  }
  window.__pmbAllSpeech = allSpeech;

  function listenDone() {
    const r = S.lround || { n: 5, ok: 0 }; S.lround = null;
    screen(topBar(menuScreen, h("div", { class: "row" }, starsChip(), h("span", { class: "emoji", "aria-hidden": "true" }, "🎧"))),
      h("div", { class: "card center" }, guide("cheer", 90), bi("bravo"),
        h("p", { style: "font-size:30px;font-weight:700;direction:ltr" }, "⭐ " + r.ok + " / 5"),
        h("div", { class: "row", style: "justify-content:center" },
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Ξανά", onclick: listenScreen }, "🔁"),
          h("button", { class: "big", style: "min-width:140px", "aria-label": "Μενού", onclick: menuScreen }, "🏠"))));
  }

  /* ---------- Γέφυρα επικοινωνίας: εκπαιδευτικός ⇄ παιδί, με φωνή ---------- */
  function talkScreen(side, langArg) {
    setDir(null);
    const lang = langArg || (S.lang && S.lang !== "el" ? S.lang : "ar");
    const back = side === "teacher" ? teacherScreen : menuScreen;
    const showBox = h("div", { class: "card center", style: "min-height:150px;display:flex;flex-direction:column;justify-content:center;gap:6px", "aria-live": "polite" },
      h("p", { class: "muted" }, side === "teacher" ? "Πατήστε μια φράση: το παιδί τη βλέπει και την ακούει στη γλώσσα του." : "👆 → 🔊 ΕΛ"));
    const show = (ph, toChild) => {
      const big = toChild ? ph[lang] : ph.el, small = toChild ? ph.el : ph[lang];
      showBox.replaceChildren(
        h("div", { class: "emoji", style: "font-size:56px" }, ph.icon),
        h("p", { lang: toChild ? lang : "el", dir: toChild ? "rtl" : "ltr", style: "font-size:34px;font-weight:700;margin:0" }, big),
        h("p", { class: "muted", lang: toChild ? "el" : lang, dir: toChild ? "ltr" : "rtl", style: "font-size:18px;margin:0" }, small),
        h("div", { class: "row", style: "justify-content:center" }, speakBtn(ph[lang], lang, "Άκου"), speakBtn(ph.el, "el", "Άκου στα ελληνικά")));
      say(toChild ? ph[lang] : ph.el, toChild ? lang : "el");
      try { showBox.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" }); } catch (e) { }
    };
    const list = (arr, toChild) => h("div", { class: "grid g2" }, ...arr.map(ph =>
      h("button", { class: "big", style: "min-height:72px;font-size:18px;flex-direction:row;gap:10px", lang: toChild ? "el" : lang, dir: toChild ? "ltr" : "rtl", onclick: () => show(ph, toChild) },
        h("span", { style: "font-size:26px" }, ph.icon), toChild ? ph.el : ph[lang])));
    const langPick = side === "teacher" ? h("div", { class: "row", style: "justify-content:center;margin-bottom:10px" }, ...["ar", "fa"].map(c =>
      h("button", { class: "chip" + (c === lang ? " sel" : ""), style: c === lang ? "background:var(--accent);color:#fff" : "", onclick: () => talkScreen(side, c) }, C.languages[c].name))) : null;
    screen(topBar(back, h("span", { class: "emoji", "aria-hidden": "true" }, "💬")),
      langPick, showBox,
      h("h2", { style: "margin-top:14px" }, "👩‍🏫 → 🧒"), list(C.phrases.teacher, true),
      h("h2", { style: "margin-top:14px" }, "🧒 → 👩‍🏫"), list(C.phrases.child, false),
      h("p", { class: "draft" }, "Πρόχειρη μετάφραση: θέλει έλεγχο από δίγλωσσο αναθεωρητή."));
  }

  /* ---------- Βεβαίωση ολοκλήρωσης με ψηφιακή υπογραφή (ECDSA P-256, στη συσκευή) ---------- */
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  async function deviceKeys() {
    let k = await DB.get("signkey");
    if (!k) {
      const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
      const pub = await crypto.subtle.exportKey("raw", pair.publicKey);
      k = { priv: pair.privateKey, pub: b64u(pub) }; await DB.set("signkey", k);
    }
    return k;
  }
  const fingerprint = async pub => b64u(await crypto.subtle.digest("SHA-256", unb64u(pub))).slice(0, 8);
  async function issueCertificate(p) {
    setDir(null);
    if (!(window.crypto && crypto.subtle)) return screen(topBar(menuScreen), h("div", { class: "card" }, h("p", null, "Η ψηφιακή υπογραφή χρειάζεται ασφαλή σύνδεση (https).")));
    const k = await deviceKeys();
    const d = p.diag || {}, now = new Date();
    const month = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    const body = `PMB-CERT1;mod=fractions-3-4;st=${p.path.done ? "3+" : p.path.stage};fr=${d.fr ?? "-"};w=${p.words.length};l=${p.lang};m=${month};k=${k.pub}`;
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.priv, new TextEncoder().encode(body));
    const cert = body + ";s=" + b64u(sig);
    p.cert = { text: cert, month }; S.profile = p; await saveProfile();
    celebrate(false);
    showCertificate(p);
  }
  async function showCertificate(p) {
    setDir(null);
    const fp = await fingerprint(p.cert.text.match(/;k=([^;]+)/)[1]);
    const copyBtn = h("button", { class: "small-btn", onclick: async () => { try { await navigator.clipboard.writeText(p.cert.text); copyBtn.textContent = "✔ Αντιγράφηκε"; } catch (e) { copyBtn.textContent = "Δεν έγινε αντιγραφή"; } } }, "📋 Αντιγραφή κειμένου");
    screen(topBar(menuScreen, h("span", { class: "emoji", "aria-hidden": "true" }, "📜")),
      h("div", { class: "card center", style: "border:3px solid var(--orange)" },
        h("img", { src: "logo.jpg", alt: "PolyMath-Bridge", style: "width:180px;border-radius:12px" }),
        h("h2", null, "Βεβαίωση ολοκλήρωσης"),
        h("p", { style: "font-size:20px;margin:0" }, "Κλάσματα · Γ΄–Δ΄ Δημοτικού"),
        h("p", { class: "muted" }, "Στάδιο " + (p.path.done ? "3 ✓" : p.path.stage) + " · " + p.words.length + " ελληνικοί όροι · " + p.cert.month),
        qrSVG(p.cert.text),
        h("p", { class: "muted" }, "Κωδικός συσκευής που υπέγραψε: ", h("strong", { style: "direction:ltr" }, fp)),
        h("p", { class: "draft" }, "Μη επίσημη βεβαίωση: εκτίμηση του προγράμματος PolyMath-Bridge, επιβεβαιωμένη από εκπαιδευτικό. Χωρίς όνομα ή στοιχεία ταυτότητας."),
        copyBtn));
  }
  function verifyScreen() {
    setDir(null);
    const inp = h("textarea", { "aria-label": "Κείμενο βεβαίωσης", rows: 4, style: "width:100%;font:inherit;font-size:14px;border-radius:12px;border:2px solid var(--line);padding:8px", placeholder: "PMB-CERT1;…" });
    const out = h("div", { "aria-live": "polite" });
    screen(topBar(teacherScreen, h("span", null, "✅")), h("div", { class: "card" }, h("h2", null, "Έλεγχος βεβαίωσης"),
      h("p", { class: "muted" }, "Σκανάρετε το QR με την κάμερα του κινητού και επικολλήστε εδώ το κείμενο."), inp,
      h("button", { class: "small-btn", style: "margin-top:10px", onclick: async () => {
        const txt = inp.value.trim(); const m = txt.match(/^(PMB-CERT1;.*;k=([^;]+));s=([A-Za-z0-9_-]+)$/);
        if (!m) { out.replaceChildren(h("p", { class: "hint" }, "❌ Δεν είναι βεβαίωση PolyMath-Bridge.")); return; }
        try {
          const key = await crypto.subtle.importKey("raw", unb64u(m[2]), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64u(m[3]), new TextEncoder().encode(m[1]));
          const f = Object.fromEntries(m[1].split(";").slice(1).map(x => x.split("=")));
          const fp = await fingerprint(m[2]);
          out.replaceChildren(ok
            ? h("div", { class: "card", style: "background:var(--ok-bg);border-color:var(--ok)" }, h("h3", null, "✅ Γνήσια και αναλλοίωτη"),
                h("p", null, `Κλάσματα · Στάδιο ${f.st} · ${f.w} όροι · ${f.m}`), h("p", { class: "muted" }, "Υπογράφηκε από τη συσκευή " + fp + "."))
            : h("p", { class: "hint" }, "❌ Η υπογραφή δεν ταιριάζει: η βεβαίωση έχει αλλοιωθεί."));
        } catch (e) { out.replaceChildren(h("p", { class: "hint" }, "❌ Δεν ήταν δυνατός ο έλεγχος σε αυτή τη συσκευή.")); }
      } }, "Έλεγχος"), out));
  }

  /* ---------- Κάρτες συζήτησης για την οικογένεια (στη γλώσσα της) ---------- */
  const FAMILY = {
    el: t => `Σήμερα το παιδί σας έμαθε: «${t}». Ρωτήστε το: Δείξε μου «${t}» με ένα ψωμί ή ένα μήλο.`,
    ar: t => `اليوم تعلّم طفلك: «${t}». اسأله: أرني «${t}» باستخدام رغيف خبز أو تفاحة.`,
    fa: t => `امروز فرزند شما یاد گرفت: «${t}». از او بپرسید: با یک نان یا یک سیب «${t}» را نشانم بده.`
  };
  function familyCards(lang) {
    const L = C.languages[lang] ? lang : "el";
    return (S.profile ? S.profile.words : []).slice(-3).reverse().map(id => C.terms[id]).filter(Boolean)
      .map(tm => ({ tm, mother: FAMILY[L](tm[L] || tm.el), greek: FAMILY.el(tm.el) }));
  }
  function familyScreen() {
    setDir(null);
    const lang = S.lang, rtl = lang !== "el";
    const cards = familyCards(lang);
    screen(topBar(menuScreen, h("span", { class: "emoji", "aria-hidden": "true" }, "👪")),
      h("div", { class: "row", style: "justify-content:center" }, guide("happy", 64), h("h2", { style: "margin:0" }, "🏠 💬")),
      cards.length ? h("div", { class: "grid" }, ...cards.map(c => h("div", { class: "card" },
        h("div", { class: "row", style: "justify-content:space-between;flex-wrap:nowrap" },
          h("p", { lang, dir: rtl ? "rtl" : "ltr", style: "font-size:21px;margin:0;flex:1" }, c.mother), speakBtn(c.mother, lang, "Άκου")),
        rtl ? h("div", { class: "row", style: "justify-content:space-between;flex-wrap:nowrap;margin-top:8px" },
          h("p", { class: "muted", lang: "el", style: "margin:0;flex:1" }, c.greek), speakBtn(c.greek, "el", "Άκου στα ελληνικά")) : null)))
        : h("p", { class: "card center emoji" }, "📒 → 👪"),
      h("p", { class: "muted center" }, "Κάρτες για να μιλήσει η οικογένεια με το παιδί για όσα έμαθε, με πράγματα της κουζίνας."));
  }

  /* ---------- Στούντιο «Φωνές της κοινότητας»: ηχογραφήσεις από ανθρώπους, στη συσκευή ---------- */
  function studioItems(lang) {
    const out = [], add = (text, kind) => { const c = cleanSpeech(text); if (c && !out.some(o => o.c === c)) out.push({ text, c, kind }); };
    add(C.languages[lang].greet, "👋");
    for (const [k, ic] of [["bravo", "⭐"], ["again", "🔁"], ["more", "🍕"], ["fewer", "🍕"], ["back", "💪"], ["lessonDone", "🏁"], ["newSticker", "🏅"], ["collect", "📒"]]) add(C.ui[lang][k], ic);
    for (const tm of Object.values(C.terms)) add(tm[lang] || tm.el, "📒");
    for (const ph of C.phrases.teacher) add(ph[lang], ph.icon);
    for (const ph of C.phrases.child) add(ph[lang], ph.icon);
    for (const pr of C.problems) {
      const T = C.templates[pr.type];
      if (lang === "el") { add(fill(T.s2, pr, "el"), "🍕"); } else add(fill(T[lang], pr, lang), "🍕");
    }
    return out;
  }
  let recorder = null;
  async function saveRecIndex() { await DB.set("recidx", [...REC]); }
  function studioScreen(langArg) {
    setDir(null);
    const lang = langArg || "ar";
    const items = studioItems(lang);
    const count = () => items.filter(it => REC.has(recKey(lang, it.text))).length;
    const head = h("p", { style: "font-size:20px;font-weight:700;direction:ltr" }, "🎙️ " + count() + " / " + items.length);
    const support = "mediaDevices" in navigator && "MediaRecorder" in window;
    const rows = items.map(it => {
      const k = recKey(lang, it.text);
      const badge = h("span", { style: "font-size:20px", "aria-label": REC.has(k) ? "Ηχογραφημένο" : "Χωρίς ηχογράφηση" }, REC.has(k) ? "✅" : "▫️");
      const recBtn = h("button", { class: "small-btn", "aria-label": "Ηχογράφηση", disabled: !support }, "⏺️");
      recBtn.onclick = async () => {
        if (recorder) { recorder.stop(); return; }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const chunks = []; recorder = new MediaRecorder(stream);
          recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
          recorder.onstop = async () => {
            stream.getTracks().forEach(tr => tr.stop()); recorder = null; recBtn.textContent = "⏺️"; recBtn.style.background = "";
            const blob = new Blob(chunks, { type: chunks[0] ? chunks[0].type : "audio/webm" });
            if (blob.size < 200) return;
            await DB.set("rec:" + k, blob); REC.add(k); await saveRecIndex();
            badge.textContent = "✅"; head.textContent = "🎙️ " + count() + " / " + items.length; say(it.text, lang);
          };
          recorder.start(); recBtn.textContent = "⏹️"; recBtn.style.background = "#fdecea";
          setTimeout(() => { if (recorder && recorder.state === "recording") recorder.stop(); }, 15000);
        } catch (e) { recBtn.textContent = "🚫"; }
      };
      const del = h("button", { class: "small-btn", "aria-label": "Διαγραφή ηχογράφησης", onclick: async () => {
        REC.delete(k); await saveRecIndex(); await DB.set("rec:" + k, null); badge.textContent = "▫️"; head.textContent = "🎙️ " + count() + " / " + items.length;
      } }, "🗑️");
      return h("div", { class: "card", style: "padding:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap" },
        badge, h("span", { style: "font-size:22px" }, it.kind),
        h("span", { lang, dir: lang === "el" ? "ltr" : "rtl", style: "flex:1;min-width:160px;font-size:19px" }, it.c),
        h("button", { class: "small-btn", "aria-label": "Άκου", onclick: () => say(it.text, lang) }, "🔊"), recBtn, del);
    });
    const voice = bestVoice(lang);
    screen(topBar(teacherScreen, h("span", null, "🎙️")),
      h("div", { class: "card" }, h("h2", null, "Φωνές της κοινότητας"),
        h("p", null, "Ένας ενήλικας που μιλά τη γλώσσα (γονιός, διαμεσολαβητής, εθελοντής) ηχογραφεί κάθε φράση. Από εκεί και πέρα η εφαρμογή μιλά στο παιδί με ανθρώπινη φωνή, χωρίς internet."),
        h("div", { class: "row", style: "margin:8px 0" }, ...["ar", "fa", "el"].map(c => h("button", { class: "chip", style: c === lang ? "background:var(--accent);color:#fff" : "", onclick: () => studioScreen(c) }, C.languages[c].name))),
        h("p", { class: "muted" }, "Φωνή συσκευής για " + C.languages[lang].name + ": " + (voice ? "✓ " + voice.name : "✗ δεν υπάρχει, άρα οι ηχογραφήσεις είναι απαραίτητες")),
        head,
        h("p", { class: "draft" }, "Ηχογραφούν μόνο ενήλικες που συναινούν. Οι ηχογραφήσεις μένουν σε αυτή τη συσκευή. Όχι φωνές παιδιών."),
        h("div", { class: "row" },
          h("button", { class: "small-btn", onclick: () => exportVoices(lang) }, "⬇️ Εξαγωγή πακέτου φωνών"),
          (() => { const inp = h("input", { type: "file", accept: "application/json", style: "display:none", onchange: e => importVoices(e.target.files[0]) });
            return h("label", { class: "small-btn", style: "display:inline-flex;align-items:center;cursor:pointer" }, "⬆️ Εισαγωγή", inp); })())),
      h("div", { class: "grid", style: "margin-top:12px" }, ...rows));
  }
  const blobToDataURL = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
  async function exportVoices(lang) {
    const pack = { format: "pmb-voices-1", lang, items: {} };
    for (const k of REC) if (k.startsWith(lang + ":")) { const b = await DB.get("rec:" + k); if (b) pack.items[k] = await blobToDataURL(b); }
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: "application/json" })), download: `pmb-voices-${lang}.json` });
    document.body.append(a); a.click(); a.remove();
  }
  async function importVoices(file) {
    if (!file) return;
    try {
      const pack = JSON.parse(await file.text()); if (pack.format !== "pmb-voices-1") throw 0;
      for (const [k, url] of Object.entries(pack.items)) { const b = await (await fetch(url)).blob(); await DB.set("rec:" + k, b); REC.add(k); }
      await saveRecIndex(); studioScreen(pack.lang);
    } catch (e) { alert("Μη έγκυρο πακέτο φωνών."); }
  }

  /* ---------- 4. Τετράδιο λέξεων ---------- */
  function wordsScreen() {
    setDir(null);
    const lang = S.lang;
    const list = S.profile.words.map(tid => C.terms[tid]).filter(Boolean);
    screen(topBar(menuScreen, h("span", { class: "emoji", "aria-hidden": "true" }, "📒")),
      list.length ? h("div", { class: "grid g2" }, ...list.map(t => {
        const card = h("button", { class: "flip", "aria-label": t.el + (lang !== "el" ? " / " + t[lang] : ""), onclick: () => {
          card.classList.toggle("on");
          const onBack = card.classList.contains("on") && lang !== "el";
          say(onBack ? t[lang] : t.el, onBack ? lang : "el");
        } },
          h("div", { class: "in" },
            h("div", { class: "face", lang: "el" }, h("strong", null, t.el), h("small", null, "🔊 ↻")),
            h("div", { class: "face back", lang: lang !== "el" ? lang : "el", dir: lang !== "el" ? "rtl" : "ltr" }, lang !== "el" ? t[lang] : t.el, h("small", { dir: "ltr" }, "🔊 ↻"))));
        return card;
      }))
        : h("p", { class: "card center emoji" }, "📒 ✨"),
      DIGITS[lang] ? h("div", { class: "card digits", style: "margin-top:14px" },
        h("p", { class: "center", style: "margin:0 0 8px;font-size:22px" }, "🔢 ", h("span", { lang, dir: "rtl" }, "١٢٣".replace(/./g, c => lang === "fa" ? DIGITS.fa["٠١٢٣٤٥٦٧٨٩".indexOf(c)] : c)), " = ", h("span", { class: "keep-digits" }, "123")),
        h("div", { class: "dgrid", dir: "ltr" }, ...[...Array(10).keys()].map(d => h("button", { class: "dcell", "aria-label": String(d), onclick: () => say(String(d), "el") },
          h("b", { lang, class: "nd" }, DIGITS[lang][d]), h("span", { class: "ld keep-digits" }, String(d)))))) : null);
  }

  /* ---------- 5. Διαβατήριο μάθησης (QR χωρίς στοιχεία ταυτότητας) ---------- */
  function passportPayload(p) {
    const d = p.diag || {};
    // Μόνο επίπεδα. Χωρίς όνομα, εικονίδιο, ημερομηνία γέννησης ή χώρα.
    return `PMB1;l=${p.lang};c=${d.count ?? "-"};pv=${d.pv ?? "-"};op=${d.ops ?? "-"};fr=${d.fr ?? "-"};st=${p.path.stage}${p.path.done ? "+" : ""};w=${p.words.length}`;
  }
  function qrSVG(text) {
    const qr = qrcode(0, "M"); qr.addData(text); qr.make();
    const div = h("div", { id: "qr", html: qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }) });
    return div;
  }
  function passportScreen() {
    setDir(null);
    const payload = passportPayload(S.profile);
    const d = S.profile.diag || {};
    screen(topBar(menuScreen, h("span", { class: "emoji", "aria-hidden": "true" }, "🎫")),
      h("div", { class: "card center" },
        qrSVG(payload),
        h("table", { style: "margin-top:12px" },
          h("tbody", null, ...SKILLS.map(s => h("tr", null, h("td", null, s.el), h("td", null, h("span", { class: "lvl l" + (d[s.id] ?? 0) }, String(d[s.id] ?? "–"))))),
            h("tr", null, h("td", null, "Στάδιο διαδρομής κλασμάτων"), h("td", null, String(S.profile.path.stage) + (S.profile.path.done ? " ✓" : ""))),
            h("tr", null, h("td", null, "Λέξεις"), h("td", null, String(S.profile.words.length))))),
        h("p", { class: "muted" }, "Χωρίς όνομα ή στοιχεία ταυτότητας. Η οικογένεια το δείχνει μόνο αν το θέλει."),
        S.profile.cert ? h("button", { class: "small-btn", onclick: () => showCertificate(S.profile) }, "📜 Βεβαίωση") : null));
  }

  /* ---------- Εκπαιδευτικός (PIN) ---------- */
  async function pinScreen(next) {
    if (typeof next !== "function") next = null;
    setDir(null);
    const stored = (await DB.get("pin")) || "1234";
    let entry = "";
    const shown = h("div", { class: "center", style: "font-size:32px;letter-spacing:12px;min-height:48px", "aria-live": "polite" }, "");
    const msg = h("p", { class: "muted center" }, stored === "1234" ? "Αρχικό PIN: 1234. Άλλαξέ το μετά την πρώτη είσοδο." : "");
    const press = k => {
      if (k === "⌫") entry = entry.slice(0, -1); else if (entry.length < 6) entry += k;
      shown.textContent = "•".repeat(entry.length);
      if (entry.length >= 4 && entry === stored) (next || teacherScreen)();
    };
    screen(topBar(next ? menuScreen : langScreen, h("span", null, "🔒")), h("div", { class: "card" }, h("h2", { class: "center" }, "PIN εκπαιδευτικού"), shown,
      h("div", { class: "pin-pad" }, ...["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map(k => k ? h("button", { "aria-label": k === "⌫" ? "Σβήσιμο" : k, onclick: () => press(k) }, k) : h("span"))), msg));
  }
  async function teacherScreen() {
    setDir(null);
    const profiles = (await allProfiles()).sort((x, y) => (y.updated || 0) - (x.updated || 0));
    const lv = v => h("span", { class: "lvl l" + (v ?? 0) }, String(v ?? "–"));
    const table = h("table", null,
      h("thead", null, h("tr", null, h("th", null, "Εικονίδιο"), ...SKILLS.map(s => h("th", null, s.el)), h("th", null, "Στάδιο"), h("th", null, "Σωστές"), h("th", null, ""))),
      h("tbody", null, ...profiles.map(p => h("tr", null,
        h("td", { style: "font-size:26px" }, p.icon, " ", h("span", { class: "muted" }, C.languages[p.lang].name)),
        ...(p.diag ? SKILLS.map(s => h("td", null, lv(p.diag[s.id]))) : [h("td", { colspan: SKILLS.length, class: "muted" }, "🧩 Το διαγνωστικό δεν ολοκληρώθηκε ακόμα")]),
        h("td", null, p.diag ? stageSelect(p) : "–"),
        h("td", null, p.path.answered ? Math.round(100 * p.path.correct / p.path.answered) + "%" : "–"),
        h("td", null, h("button", { class: "small-btn", "aria-label": "Διαγραφή " + p.icon, onclick: async () => {
          if (!confirm("Διαγραφή του προφίλ " + p.icon + ";")) return;
          await DB.set("p:" + p.icon, null); if (S.profile && S.profile.icon === p.icon) S.profile = null; teacherScreen();
        } }, "🗑️"))))));

    // Πρόταση ομάδων για κοινές δραστηριότητες (σταθερός κανόνας: επίπεδο κλασμάτων)
    const groups = { "Ομάδα Α · κλάσματα 0–1": [], "Ομάδα Β · κλάσματα 2": [], "Ομάδα Γ · κλάσματα 3": [] };
    const gk = Object.keys(groups);
    for (const p of profiles.filter(x => x.diag)) { const f = p.diag.fr ?? 0; groups[gk[f <= 1 ? 0 : f === 2 ? 1 : 2]].push(p.icon); }

    const lvlSel = h("select", { "aria-label": "Επίπεδο φύλλου", style: "min-height:48px;font:inherit;border-radius:12px;padding:0 8px" },
      h("option", { value: "1" }, "Επίπεδο 1 (μισά, τέταρτα)"), h("option", { value: "2" }, "Επίπεδο 2 (τρίτα, τέταρτα)"), h("option", { value: "3" }, "Επίπεδο 3 (όγδοα, έκτα)"));

    screen(topBar(langScreen, h("span", null, "👩‍🏫")),
      h("div", { class: "card" }, h("h2", null, "Αποτελέσματα ανά εικονίδιο"),
        profiles.length ? h("div", { class: "tbl" }, table) : h("p", { class: "muted" }, "Δεν υπάρχουν ακόμα αποτελέσματα σε αυτή τη συσκευή."),
        h("p", { class: "muted" }, "Επίπεδα 0–3 από το διαγνωστικό με σταθερούς κανόνες. Είναι ένδειξη, όχι αξιολόγηση: την απόφαση την παίρνετε εσείς.")),
      h("div", { class: "card", style: "margin-top:12px" }, h("h2", null, "Πρόταση ομάδων για κοινές δραστηριότητες"),
        ...gk.map(k => h("p", null, h("strong", null, k + ": "), groups[k].length ? groups[k].join(" ") : "—")),
        h("p", { class: "muted" }, "Μόνο για κοινές δραστηριότητες στο κανονικό μάθημα. Δεν χρησιμοποιείται για χωρισμό σε ξεχωριστά τμήματα.")),
      h("div", { class: "card", style: "margin-top:12px" }, h("h2", null, "Εργαλεία"),
        h("div", { class: "row" },
          h("button", { class: "small-btn", onclick: () => talkScreen("teacher") }, "💬 Γέφυρα επικοινωνίας"),
          h("button", { class: "small-btn", onclick: verifyScreen }, "✅ Έλεγχος βεβαίωσης"),
          h("button", { class: "small-btn", onclick: () => studioScreen("ar") }, "🎙️ Φωνές της κοινότητας"))),
      h("div", { class: "card", style: "margin-top:12px" }, h("h2", null, "Φύλλο εργασίας στα ελληνικά"),
        h("div", { class: "row" }, lvlSel, h("button", { class: "small-btn", onclick: () => printWorksheet(+lvlSel.value) }, "🖨️ Εκτύπωση"))),
      h("div", { class: "card", style: "margin-top:12px" }, h("h2", null, "Ρυθμίσεις συσκευής"),
        h("div", { class: "row" },
          h("button", { class: "small-btn", onclick: changePin }, "Αλλαγή PIN"),
          h("button", { class: "small-btn", style: "border-color:#b3261e;color:#b3261e", onclick: wipeAll }, "Διαγραφή όλων των δεδομένων")),
        h("p", { class: "muted" }, `Πακέτο περιεχομένου ${C.version}. Αραβικά: ${C.reviewed.ar ? "ελεγμένα" : "ΠΡΟΧΕΙΡΑ, θέλουν αναθεώρηση"}. Φαρσί: ${C.reviewed.fa ? "ελεγμένα" : "ΠΡΟΧΕΙΡΑ, θέλουν αναθεώρηση"}. Όλα τα δεδομένα μένουν σε αυτή τη συσκευή.`)));
  }
  function stageSelect(p) {
    const sel = h("select", { "aria-label": "Στάδιο για " + p.icon, style: "min-height:44px;font:inherit;border-radius:10px;padding:0 6px", onchange: async () => {
      const v = sel.value; const q = await DB.get("p:" + p.icon); if (!q) return;
      if (v === "done") q.path.done = true; else { q.path.done = false; q.path.stage = +v; q.path.recent = []; }
      q.updated = Date.now(); await DB.set("p:" + p.icon, q);
      if (S.profile && S.profile.icon === p.icon) S.profile = q;
    } }, ...[["1", "1"], ["2", "2"], ["3", "3"], ["done", "3 ✓"]].map(([v, l]) => h("option", { value: v }, l)));
    sel.value = p.path.done ? "done" : String(p.path.stage);
    return sel;
  }
  function changePin() {
    const inp = h("input", { type: "password", inputmode: "numeric", autocomplete: "off", "aria-label": "Νέο PIN", maxlength: "6" });
    const msg = h("p", { class: "muted", "aria-live": "polite" });
    screen(topBar(teacherScreen), h("div", { class: "card" }, h("h2", null, "Αλλαγή PIN"), inp, msg,
      h("button", { class: "small-btn", style: "margin-top:12px", onclick: async () => {
        if (!/^\d{4,6}$/.test(inp.value)) { msg.textContent = "Το PIN πρέπει να έχει 4–6 ψηφία."; return; }
        await DB.set("pin", inp.value); msg.textContent = "Το PIN άλλαξε."; setTimeout(teacherScreen, 700);
      } }, "Αποθήκευση")));
  }
  function wipeAll() {
    screen(topBar(teacherScreen), h("div", { class: "card" }, h("h2", null, "Διαγραφή όλων των δεδομένων"),
      h("p", null, "Θα διαγραφεί όλη η πρόοδος από αυτή τη συσκευή. Δεν αναιρείται."),
      h("div", { class: "row" },
        h("button", { class: "small-btn", onclick: teacherScreen }, "Ακύρωση"),
        h("button", { class: "small-btn", style: "border-color:#b3261e;color:#b3261e", onclick: async () => {
          await DB.clear(); S = { lang: null, icon: null, profile: null }; langScreen();
        } }, "Ναι, διαγραφή"))));
  }
  function printWorksheet(level) {
    const sets = { 1: [[1, 2], [1, 4], [3, 4], [2, 4], [1, 2], [2, 2]], 2: [[1, 3], [2, 3], [3, 4], [1, 4], [2, 6], [3, 3]], 3: [[3, 8], [5, 8], [1, 6], [5, 6], [7, 8], [2, 8]] };
    const ws = document.getElementById("ws");
    ws.replaceChildren(h("h2", null, "Κλάσματα · Φύλλο εργασίας"), h("p", null, "Γράψε το κλάσμα που έχει χρώμα."),
      ...sets[level].map(([a, b], i) => h("div", { class: "item" }, shapeSVG(i % 2 ? "bar" : "circle", a, b, 120), h("div", { class: "blank" }, "____ / ____"))),
      h("p", { style: "font-size:10pt;margin-top:8mm" }, "PolyMath-Bridge · CC BY-SA 4.0"));
    try { window.print(); } catch (e) { }
  }

  /* ---------- Εκκίνηση ---------- */
  // Οθόνη έναρξης: η μπάρα ακολουθεί την πραγματική φόρτωση (βάση, φωνές, γραμματοσειρές), τουλάχιστον ~3 δευτ. για το εφέ
  const SP = document.getElementById("splash");
  let spPct = 0;
  function spSet(v) { if (!SP) return; spPct = Math.max(spPct, Math.min(100, Math.round(v))); SP.querySelector(".sp-bar i").style.width = spPct + "%"; SP.querySelector(".sp-bar em").textContent = spPct + "%"; SP.querySelector(".sp-bar").setAttribute("aria-valuenow", spPct); }
  const SP_TIPS = ["🍕 ½ = ²⁄₄", "🍫 ¾ > ½", "🎧 👂 → 👆", "⚔️ 🧒 vs 🤖", "💡 → 🧠", "🏝️ → 🏫"];
  const spStart = Date.now();
  let spTick = null;
  // 3D κλίση: ακολουθεί το δάχτυλο/ποντίκι ή την κλίση του κινητού
  if (SP) {
    const C3 = SP.querySelector(".sp-center");
    const tilt = (x, y) => { if (C3 && Date.now() - spStart > 1300) C3.style.transform = `rotateY(${(x * 14).toFixed(1)}deg) rotateX(${(-y * 10).toFixed(1)}deg)`; };
    SP.addEventListener("pointermove", e => tilt(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5));
    window.addEventListener("deviceorientation", e => { if (SP.isConnected && e.gamma != null) tilt(Math.max(-1, Math.min(1, e.gamma / 30)) / 2, Math.max(-1, Math.min(1, (e.beta - 45) / 30)) / 2); });
  }
  if (SP && !sessionStorage.getItem("pmbSplash")) {
    let k = 0;
    spTick = setInterval(() => { spSet(spPct + (spPct < 70 ? 4 : 1)); if (Date.now() - spStart > 650 * (k + 1)) { k++; SP.querySelector(".sp-tip").textContent = SP_TIPS[k % SP_TIPS.length]; } }, 120);
  } else if (SP) SP.remove();
  function spDone() {
    if (!SP || !SP.isConnected) return langScreen();
    const wait = Math.max(0, 3000 - (Date.now() - spStart));
    setTimeout(() => {
      clearInterval(spTick); spSet(100);
      const go = SP.querySelector(".sp-go"); go.hidden = false; go.focus();
      go.onclick = () => {
        try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.16, 0.07, "triangle")); } catch (e) { }
        try { sessionStorage.setItem("pmbSplash", "1"); } catch (e) { }
        SP.classList.add("out"); setTimeout(() => SP.remove(), 650);
        langScreen();
      };
    }, wait);
  }
  DB.open().then(async () => {
    spSet(25); REC = new Set((await DB.get("recidx")) || []);
    spSet(45); await loadBundle();
    spSet(80); try { await document.fonts.ready; } catch (e) { }
    spDone();
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  }
})();
