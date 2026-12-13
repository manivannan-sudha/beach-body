(function () {
  "use strict";

  // ---------- small helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // The Claude-hosted copy (an artifact) sets this; it keeps its data in the artifact's database instead of on the phone.
  const CL = !!window.BB_ARTIFACT;
  const num = (v) => { if (v == null || v === "") return null; const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; };
  const r0 = (n) => Math.round(n);
  const r1 = (n) => Math.round(n * 10) / 10;
  const fmt = (n, d = 0) => (n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  const signed = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmt(Math.abs(v), d);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  function deepMerge(a, b) {
    const out = isObj(a) ? Object.assign({}, a) : {};
    for (const k of Object.keys(b)) {
      if (b[k] === undefined) continue;
      if (b[k] === null) { delete out[k]; continue; }
      out[k] = isObj(b[k]) ? deepMerge(isObj(out[k]) ? out[k] : {}, b[k]) : b[k];
    }
    return out;
  }
  const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "")) ? u : "#");

  const NK = window.NUTRIENT_KEYS;
  const zeroN = () => Object.fromEntries(NK.map((k) => [k, 0]));
  const scaleN = (n, f) => Object.fromEntries(NK.map((k) => [k, (Number(n && n[k]) || 0) * f]));
  const addN = (a, b) => { for (const k of NK) a[k] += Number(b && b[k]) || 0; return a; };
  const roundN = (n) => Object.fromEntries(NK.map((k) => [k, r1(Number(n && n[k]) || 0)]));

  // ---------- dates ----------
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  // Weeks start on Sunday.
  const dow = (s) => parseISO(s).getDay(); // Sunday = 0
  const weekStartOf = (s) => addDays(s, -dow(s));
  const fmtDate = (s, o) => parseISO(s).toLocaleDateString("en-IN", o || { weekday: "short", day: "numeric", month: "short" });
  const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  // ---------- constants ----------
  const MICROS = [
    { k: "fib", label: "Fiber", unit: "g", min: 35 },
    { k: "sug", label: "Sugar", unit: "g", max: 50 },
    { k: "sf", label: "Saturated fat", unit: "g", max: 22 },
    { k: "na", label: "Sodium", unit: "mg", max: 2300 },
    { k: "k", label: "Potassium", unit: "mg", min: 3500 },
    { k: "ca", label: "Calcium", unit: "mg", min: 1000 },
    { k: "fe", label: "Iron", unit: "mg", min: 18 },
    { k: "mg", label: "Magnesium", unit: "mg", min: 400 },
    { k: "zn", label: "Zinc", unit: "mg", min: 14 },
    { k: "vc", label: "Vitamin C", unit: "mg", min: 90 },
    { k: "b12", label: "Vitamin B12", unit: "mcg", min: 2.4 },
    { k: "vd", label: "Vitamin D", unit: "mcg", min: 15 },
  ];
  const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snacks"], ["dinner", "Dinner"], ["other", "Other"]];
  const mealLabel = (k) => (MEALS.find((m) => m[0] === k) || [k, "Other"])[1];
  const CARDIO = [["run", "Run"], ["walk", "Walk"], ["cycle", "Indoor cycling"], ["swim", "Swim"], ["football", "Football"], ["other", "Other"]];
  const cardioLabel = (k) => (CARDIO.find((c) => c[0] === k) || [k, cap(String(k || "Cardio"))])[1];
  // Weekly check-in spots, in inches. No numbers live in the code: the page is public, and each device keeps its own.
  const MEAS = [
    { k: "chest", l: "Chest" }, { k: "belly", l: "Belly (navel)" }, { k: "iwline", l: "Inner wear line", s: "IW line" },
    { k: "bum", l: "Bum (widest)" }, { k: "thighU", l: "Upper thigh", s: "Up thigh" }, { k: "thighL", l: "Lower thigh", s: "Low thigh" },
    { k: "neck", l: "Neck" }, { k: "bicep", l: "Bicep (flexed)" }, { k: "bf", l: "Body fat", s: "Fat %", u: "%" },
  ];
  const POSES = ["front", "side", "back"];
  // Only general defaults: age, height, weight and calorie target come from Settings on each device.
  const DEFAULT_PROFILE = { name: "", sex: "male", age: null, heightCm: null, weightKg: null, goalKg: null, goalBf: null, goalBelly: null, goalText: "", foodNotes: "", trainNotes: "", activity: 1.55, deficit: 20, proteinMax: 120, stepGoal: 6000, override: {} };

  const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    left: svg('<path d="M15 6l-6 6 6 6"/>'),
    right: svg('<path d="M9 6l6 6-6 6"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    camera: svg('<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    run: svg('<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v4M6 12l3-4h4l2 3 3 1M11 15l-1.5-4"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
    trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4"/>'),
  };

  // ---------- state ----------
  const S = {
    col: { days: {}, workouts: {}, measures: {}, config: {} },
    loaded: false,
    meta: {},
    persisted: false,
    ui: { tab: "today", date: today(), trainSub: "week", trainWeek: 0, bodyDate: today(), cmpA: null, cmpB: null, cmpPose: "front", review: null },
    sheet: null,
  };
  const prof = () => Object.assign({}, DEFAULT_PROFILE, S.col.config.profile || {});
  const myFoods = () => (S.col.config.myfoods && S.col.config.myfoods.items) || {};
  const day = (d) => S.col.days[d] || {};

  // ---------- storage: IndexedDB on this device ----------
  const IDB = {
    db: null,
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open("beachbody", 1);
        r.onupgradeneeded = () => { const d = r.result; ["docs", "photos", "meta"].forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); }); };
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error("Storage is blocked by another open copy of the app"));
      });
    },
    run(store, mode, fn) {
      return new Promise((res, rej) => {
        const t = this.db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        t.oncomplete = () => res(r ? r.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error("Storage write aborted"));
      });
    },
    get(store, key) { return this.run(store, "readonly", (s) => s.get(key)); },
    put(store, key, val) { return this.run(store, "readwrite", (s) => s.put(val, key)); },
    del(store, key) { return this.run(store, "readwrite", (s) => s.delete(key)); },
    keys(store) { return this.run(store, "readonly", (s) => s.getAllKeys()); },
    values(store) { return this.run(store, "readonly", (s) => s.getAll()); },
  };

  // ---------- Claude-hosted copy: data lives in the artifact database (readable by the coach), photos in artifact assets ----------
  const CLOUD = {
    db: null, assets: null, q: new Map(),
    async open() {
      const t = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
      this.db = await t(window.claude.use("db"), 30000);
      if (!this.db) throw new Error("db unavailable");
      this.assets = await t(window.claude.use("assets"), 15000).catch(() => null);
    },
    write(col, id, v) {
      const k = col + "/" + id, prev = this.q.get(k) || Promise.resolve();
      const run = prev.catch(() => {}).then(() => (v === undefined ? this.db.doc(k).delete() : this.db.doc(k).set(JSON.parse(JSON.stringify(v)))));
      this.q.set(k, run);
      return run;
    },
  };

  const Store = {
    mode: "loading",
    async init() {
      if (CL) {
        try {
          await CLOUD.open();
          for (const c of Object.keys(S.col)) {
            const snap = await CLOUD.db.collection(c).get();
            snap.docs.forEach((d) => { S.col[c][d.id] = JSON.parse(JSON.stringify(d.data())); });
          }
          try { Object.assign(S.meta, JSON.parse(localStorage.getItem("bb.meta") || "{}")); } catch (e) { /* storage blocked */ }
          this.mode = "claude";
        } catch (e) {
          console.warn("cloud storage unavailable", e);
          this.mode = "memory";
        }
        S.loaded = true;
        scheduleRender();
        return;
      }
      try {
        await IDB.open();
        const [keys, vals] = await Promise.all([IDB.keys("docs"), IDB.values("docs")]);
        keys.forEach((k, i) => { const j = String(k).indexOf("/"); const c = k.slice(0, j); if (S.col[c]) S.col[c][k.slice(j + 1)] = vals[i]; });
        for (const k of await IDB.keys("meta")) { if (k !== "indb") S.meta[k] = await IDB.get("meta", k); }
        // The databank copy is no longer used (its values were by raw ingredient weight): free the space.
        IDB.del("meta", "indb").catch(() => {});
        this.mode = "device";
      } catch (e) {
        console.warn("storage unavailable", e);
        this.mode = "memory";
      }
      try { S.persisted = !!(navigator.storage && navigator.storage.persisted && (await navigator.storage.persisted())); } catch (e) { S.persisted = false; }
      S.loaded = true;
      scheduleRender();
    },
    write(col, id) {
      if (this.mode === "claude") return CLOUD.write(col, id, S.col[col][id]).then(() => true, (e) => { saveError(e); return false; });
      if (this.mode !== "device") return Promise.resolve(false);
      const v = S.col[col][id], key = col + "/" + id;
      Supa.mark(key);
      return (v === undefined ? IDB.del("docs", key) : IDB.put("docs", key, v)).then(() => { askPersist(); return true; }, (e) => { saveError(e); return false; });
    },
    patch(col, id, patch) { S.col[col][id] = deepMerge(S.col[col][id] || {}, patch); scheduleRender(); return this.write(col, id); },
    put(col, id, data) { S.col[col][id] = data; scheduleRender(); return this.write(col, id); },
    del(col, id) { delete S.col[col][id]; scheduleRender(); return this.write(col, id); },
    setMeta(key, val) {
      if (val == null) delete S.meta[key]; else S.meta[key] = val;
      if (this.mode === "claude") { try { localStorage.setItem("bb.meta", JSON.stringify(S.meta)); } catch (e) { /* storage blocked */ } return Promise.resolve(); }
      if (this.mode !== "device") return Promise.resolve();
      return (val == null ? IDB.del("meta", key) : IDB.put("meta", key, val)).catch(saveError);
    },
  };
  function saveError(e) {
    if (e && e.name === "QuotaExceededError") toast("Your phone is out of space for this app. Free some storage, then try again.");
    else toast("Couldn't save on this device. Try again.");
    console.warn("save failed", e);
  }
  // Ask the browser not to clear this app's data when the phone runs low on space.
  let persistAsked = false;
  function askPersist() {
    if (persistAsked || S.persisted || !navigator.storage || !navigator.storage.persist) return;
    persistAsked = true;
    navigator.storage.persist().then((ok) => { S.persisted = !!ok; scheduleRender(); }, () => {});
  }
  const patchDay = (d, patch) => Store.patch("days", d, Object.assign({ date: d }, patch));

  // ---------- progress photos: blobs in IndexedDB, shown through object URLs ----------
  const Photos = {
    urls: new Map(),
    loading: new Set(),
    async save(blob) {
      if (Store.mode === "claude") {
        if (!CLOUD.assets) throw new Error("Photo storage isn't available in this view.");
        const r = await CLOUD.assets.upload(new Blob([blob], { type: blob.type || "image/jpeg" }));
        return r.id;
      }
      const id = "ph-" + uid();
      if (Store.mode === "device") { await IDB.put("photos", id, blob); Supa.markPhoto(id); }
      else this.urls.set(id, URL.createObjectURL(blob));
      return id;
    },
    url(v) {
      if (!v) return "";
      if (String(v).startsWith("data:")) return v;
      if (Store.mode === "claude") return "/_blob/" + encodeURIComponent(v);
      const u = this.urls.get(v);
      if (u) return u;
      if (Store.mode === "device" && !this.loading.has(v)) {
        this.loading.add(v);
        this.blob(v).then((b) => { if (b) { this.urls.set(v, URL.createObjectURL(b)); scheduleRender(); } }, () => {});
      }
      return "";
    },
    // From this phone, or from the cloud copy when this phone doesn't have it (a new phone, or a restored log).
    async blob(v) {
      if (String(v).startsWith("data:")) return (await fetch(v)).blob();
      if (Store.mode === "claude") { const r = await fetch("/_blob/" + encodeURIComponent(v)); return r.ok ? r.blob() : null; }
      if (Store.mode !== "device") return null;
      return (await IDB.get("photos", v).catch(() => null)) || (await Supa.fetchPhoto(v));
    },
    async remove(v) {
      const u = this.urls.get(v);
      if (u) URL.revokeObjectURL(u);
      this.urls.delete(v);
      if (Store.mode === "device") { await IDB.del("photos", v).catch(() => {}); Supa.markPhoto(v, true); }
    },
  };

  // ---------- cloud sync: a copy of the log in your own Supabase database ----------
  // Claude reads it there for the weekly analysis and can change targets, which arrive here on the next sync.
  // The tables are reachable only through bb_* database functions that check this phone's sync key;
  // the database keeps only a hash of that key. The newest edit of each record wins.
  const SUPA = { url: "https://fcjjwhcktynhqkctelsb.supabase.co", key: "sb_publishable_7auFvn8IneveNAiqazfIsQ_V05pEPsW" };
  const Supa = {
    busy: false, again: false, timer: 0, err: "", errCode: "",
    on() { return Store.mode === "device" && !!S.meta.supaKey; },
    pending() { return Object.keys(S.meta.supaDirty || {}).length + Object.keys(S.meta.supaPhotos || {}).length + (S.meta.supaPhotoDels || []).length; },
    async rpc(fn, body, keepalive) {
      const json = JSON.stringify(body);
      const r = await fetch(`${SUPA.url}/rest/v1/rpc/${fn}`, {
        method: "POST", headers: { apikey: SUPA.key, "Content-Type": "application/json" }, body: json,
        keepalive: !!keepalive && json.length < 60000,
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error((j && j.message) || "HTTP " + r.status), { status: r.status, code: (j && j.code) || "" });
      return j;
    },
    // Remember what changed here until the cloud has it.
    mark(key) {
      if (!this.on()) return;
      const d = Object.assign({}, S.meta.supaDirty);
      d[key] = Math.max(Date.now(), (d[key] || 0) + 1);
      Store.setMeta("supaDirty", d);
      this.soon();
    },
    markPhoto(id, gone) {
      if (!this.on()) return;
      const up = Object.assign({}, S.meta.supaPhotos), dels = (S.meta.supaPhotoDels || []).filter((x) => x !== id);
      if (!gone) up[id] = 1;
      else if (up[id]) delete up[id];
      else dels.push(id);
      Store.setMeta("supaPhotos", up);
      Store.setMeta("supaPhotoDels", dels);
      this.soon();
    },
    soon(ms = 3000) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), ms); },
    async run(opts = {}) {
      if (!this.on()) return;
      if (this.busy) { this.again = true; return; }
      clearTimeout(this.timer);
      this.busy = true; this.again = false; scheduleRender();
      const first = !S.meta.supaAt;
      let changed = 0, coach = "";
      try {
        // Photos first, so a check-in never reaches the cloud before its pictures.
        for (const id of Object.keys(S.meta.supaPhotos || {})) {
          const b = await IDB.get("photos", id).catch(() => null);
          if (b) await this.rpc("bb_photo_put", { p_key: S.meta.supaKey, p_id: id, p_mime: /^image\/(jpeg|png|webp)$/.test(b.type) ? b.type : "image/jpeg", p_data: (await blobToDataURL(b)).split(",")[1] });
          const up = Object.assign({}, S.meta.supaPhotos); delete up[id];
          await Store.setMeta("supaPhotos", up);
        }
        const dirty = Object.assign({}, S.meta.supaDirty), keys = Object.keys(dirty);
        let i = 0;
        do {
          const chunk = keys.slice(i, i + 200), sent = {}, dels = (S.meta.supaPhotoDels || []).slice();
          i += 200;
          const docs = chunk.map((k) => {
            const j = k.indexOf("/"), v = (S.col[k.slice(0, j)] || {})[k.slice(j + 1)];
            sent[k] = dirty[k];
            return { k, v: v === undefined ? null : v, t: dirty[k] };
          });
          const res = await this.rpc("bb_sync", { p_key: S.meta.supaKey, p_since: S.meta.supaSeq || 0, p_docs: docs, p_photo_dels: dels }, opts.keepalive);
          // Clear what the cloud now has, unless it changed here again in the meantime.
          const d2 = Object.assign({}, S.meta.supaDirty);
          chunk.forEach((k) => { if (d2[k] === dirty[k]) delete d2[k]; });
          await Store.setMeta("supaDirty", d2);
          await Store.setMeta("supaPhotoDels", (S.meta.supaPhotoDels || []).filter((x) => !dels.includes(x)));
          const a = await this.apply((res && res.docs) || [], sent);
          changed += a.n; coach = coach || a.coach;
          await Store.setMeta("supaSeq", (res && res.seq) || 0);
        } while (i < keys.length);
        await Store.setMeta("supaAt", Date.now());
        this.err = ""; this.errCode = "";
      } catch (e) {
        console.warn("sync failed", e);
        this.errCode = e && e.code === "42501" ? "key" : e instanceof TypeError || !navigator.onLine ? "offline" : "other";
        this.err = this.errCode === "key" ? "The cloud copy doesn't accept this phone's sync key. Stop syncing here, then link again with the right key."
          : this.errCode === "offline" ? "Couldn't reach the cloud. Your changes are safe on this phone and go up when you're back online."
          : "Couldn't sync: " + ((e && e.message) || "unknown error") + ". It tries again in a minute.";
        if (this.errCode !== "key") this.soon(60000);
      }
      this.busy = false;
      scheduleRender();
      if (S.sheet && S.sheet.type === "settings" && opts.fromSheet) renderSheet();
      if (coach && !first) toast(coach === "config/profile" ? "Claude updated your targets" : "Claude updated your log");
      if (this.again) this.soon(300);
      return changed;
    },
    // Records that changed in the cloud. One edited here more recently stays, and goes up next.
    async apply(docs, sent) {
      let n = 0, coach = "";
      for (const d of docs) {
        if (sent[d.k] === d.t) continue;
        const dt = (S.meta.supaDirty || {})[d.k];
        if (dt && dt >= d.t) continue;
        const j = d.k.indexOf("/"), c = d.k.slice(0, j), id = d.k.slice(j + 1);
        if (!S.col[c] || !id) continue;
        if (d.v == null) { delete S.col[c][id]; await IDB.del("docs", d.k); }
        else { S.col[c][id] = d.v; await IDB.put("docs", d.k, d.v); }
        if (dt) { const x = Object.assign({}, S.meta.supaDirty); delete x[d.k]; await Store.setMeta("supaDirty", x); }
        n++;
        if (d.src === "claude" && !coach) coach = d.k;
      }
      if (n) scheduleRender();
      return { n, coach };
    },
    async fetchPhoto(id) {
      if (!this.on() || !navigator.onLine) return null;
      try {
        const r = await this.rpc("bb_photo_get", { p_key: S.meta.supaKey, p_id: id });
        if (!r || !r.data) return null;
        const b = await (await fetch(`data:${r.mime};base64,${r.data}`)).blob();
        await IDB.put("photos", id, b).catch(() => {});
        return b;
      } catch (e) { return null; }
    },
    // Turn sync on with a new key, or link this phone to an existing cloud copy with that copy's key.
    async enable(linkKey) {
      const key = linkKey || "bbs_" + Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("");
      await this.rpc("bb_claim", { p_key: key });
      // Everything already here goes up. When linking, the cloud copy wins any record that exists in both.
      const t = linkKey ? 1 : Date.now(), d = {}, ph = {};
      for (const c of Object.keys(S.col)) for (const id of Object.keys(S.col[c])) d[c + "/" + id] = t;
      for (const id of await IDB.keys("photos").catch(() => [])) ph[id] = 1;
      await Store.setMeta("supaKey", key);
      await Store.setMeta("supaSeq", 0);
      await Store.setMeta("supaAt", null);
      await Store.setMeta("supaDirty", d);
      await Store.setMeta("supaPhotos", ph);
      await Store.setMeta("supaPhotoDels", []);
      return this.run({ fromSheet: true });
    },
    async disable() {
      clearTimeout(this.timer);
      for (const k of ["supaKey", "supaSeq", "supaAt", "supaDirty", "supaPhotos", "supaPhotoDels"]) await Store.setMeta(k, null);
      this.err = ""; this.errCode = "";
    },
  };

  // ---------- Claude, through the official Anthropic SDK, with the key kept on this device ----------
  const SDK_URL = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.131.0/+esm";
  // Always the fastest, cheapest Claude model.
  const MODEL = "claude-haiku-5-5";
  const aiOn = () => !!S.meta.apiKey;
  const AI = {
    Anthropic: null,
    client: null,
    clientKey: null,
    async get() {
      if (!S.meta.apiKey) throw { code: "no_key" };
      if (!this.Anthropic) this.Anthropic = (await import(SDK_URL)).default;
      if (!this.client || this.clientKey !== S.meta.apiKey) {
        this.client = new this.Anthropic({ apiKey: S.meta.apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
        this.clientKey = S.meta.apiKey;
      }
      return this.client;
    },
    // If Anthropic rejects structured output with a 400, the call is retried once asking for plain JSON
    // (rejected requests are not billed) and structured output stays off for the rest of the session.
    isBadRequest(e) { return !!(this.Anthropic && e instanceof this.Anthropic.BadRequestError); },
    async create(body, signal) {
      const client = await this.get();
      return client.messages.create(Object.assign({ model: MODEL, max_tokens: 16000 }, body), { signal });
    },
    text(resp) {
      if (resp.stop_reason === "refusal") throw { code: "refused" };
      if (resp.stop_reason === "max_tokens") throw { code: "truncated" };
      return resp.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    },
    async json(prompt, schema, opts = {}) {
      const content = [];
      for (const img of opts.images || []) {
        const type = /^image\/(jpeg|png|gif|webp)$/.test(img.type) ? img.type : "image/jpeg";
        content.push({ type: "image", source: { type: "base64", media_type: type, data: await blobToBase64(img) } });
      }
      const effort = opts.effort || "low";
      if (!this.noFormat) {
        try {
          const resp = await this.create({ output_config: { effort, format: { type: "json_schema", schema } }, messages: [{ role: "user", content: content.concat({ type: "text", text: prompt }) }] }, opts.signal);
          return JSON.parse(this.text(resp));
        } catch (e) {
          if (!this.isBadRequest(e)) throw e;
          console.warn("Structured output rejected; asking for plain JSON instead:", e.message);
          this.noFormat = true;
        }
      }
      const ask = prompt + "\n\nReply with only one JSON object that matches this JSON Schema, and no other text:\n" + JSON.stringify(schema);
      const raw = this.text(await this.create({ output_config: { effort }, messages: [{ role: "user", content: content.concat({ type: "text", text: ask }) }] }, opts.signal));
      return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    },
    async write(prompt, opts = {}) {
      const resp = await this.create({ output_config: { effort: opts.effort || "low" }, messages: [{ role: "user", content: prompt }] }, opts.signal);
      return this.text(resp);
    },
  };
  const FOOD_SCHEMA = {
    type: "object", additionalProperties: false, required: ["items", "notes"],
    properties: {
      items: {
        type: "array",
        items: {
          type: "object", additionalProperties: false, required: ["name", "grams"].concat(NK, ["confidence"]),
          properties: Object.assign({ name: { type: "string" }, grams: { type: "number" }, confidence: { type: "string", enum: ["high", "medium", "low"] } }, Object.fromEntries(NK.map((k) => [k, { type: "number" }]))),
        },
      },
      notes: { type: "string" },
    },
  };
  const WORKOUT_SCHEMA = {
    type: "object", additionalProperties: false, required: ["title", "date", "durationMin", "exercises"],
    properties: {
      title: { type: "string" }, date: { type: "string" }, durationMin: { type: "number" },
      exercises: {
        type: "array",
        items: {
          type: "object", additionalProperties: false, required: ["name", "sets"],
          properties: {
            name: { type: "string" },
            sets: { type: "array", items: { type: "object", additionalProperties: false, required: ["kg", "reps", "sec"], properties: { kg: { type: "number" }, reps: { type: "number" }, sec: { type: "number" } } } },
          },
        },
      },
    },
  };
  // Returns "" when the person stopped the request themselves.
  function aiError(e) {
    const A = AI.Anthropic;
    if (e && e.code === "no_key") return "Add your Anthropic API key in Settings to use Claude's estimates.";
    if (e && e.code === "refused") return "Claude declined this one. Describe the food in words instead.";
    if (e && e.code === "truncated") return "Claude's answer was cut off. Try fewer items at once.";
    if (e instanceof SyntaxError) return "Claude's answer came back unreadable. Try again.";
    if (A) {
      if (e instanceof A.APIUserAbortError) return "";
      if (e instanceof A.AuthenticationError) return "Anthropic rejected the API key. Check it in Settings.";
      if (A.PermissionDeniedError && e instanceof A.PermissionDeniedError) return "This API key can't use that model. Pick another model in Settings.";
      if (A.NotFoundError && e instanceof A.NotFoundError) return "That model isn't available to this API key. Pick another model in Settings.";
      if (e instanceof A.RateLimitError) return "Rate or spend limit reached. Wait a minute, or check your Anthropic console.";
      if (e instanceof A.BadRequestError) return "Anthropic rejected the request: " + String(e.message || "").slice(0, 180);
      if (e instanceof A.APIConnectionError) return navigator.onLine === false ? "You're offline. Food search works offline; estimates need a connection." : "Couldn't reach Anthropic. Try again.";
      if (e instanceof A.APIError) return `Anthropic returned an error (${e.status || "unknown"}). Try again.`;
    }
    if (e && e.name === "AbortError") return "";
    return navigator.onLine === false ? "You're offline. Estimates need a connection." : "Couldn't load or reach Claude. Try again.";
  }

  // ---------- domain ----------
  function foodsOf(date) {
    const f = day(date).foods || {};
    return Object.keys(f).filter((id) => f[id] && f[id].n).map((id) => Object.assign({ id }, f[id])).sort((a, b) => (a.t || 0) - (b.t || 0));
  }
  function totalsOf(date) { const t = zeroN(); foodsOf(date).forEach((e) => addN(t, e.n)); return t; }
  function cardioOf(date) {
    const c = day(date).cardio || {};
    return Object.keys(c).filter((id) => c[id]).map((id) => Object.assign({ id, date }, c[id])).sort((a, b) => (a.t || 0) - (b.t || 0));
  }
  function workoutsOn(date) {
    return Object.keys(S.col.workouts).filter((id) => S.col.workouts[id] && S.col.workouts[id].date === date).map((id) => Object.assign({ id }, S.col.workouts[id]));
  }
  const gymDone = (d) => workoutsOn(d).length > 0 || !!(day(d).checks && day(d).checks.gym);

  // Daily habits, shown as colored marks on the week calendar.
  const HABITS = [
    { k: "gym", label: "Gym", color: "var(--accent)" },
    { k: "cardio", label: "Cardio", color: "var(--c-c)" },
    { k: "steps", label: "Steps", color: "var(--c-fib)" },
    { k: "food", label: "Food", color: "var(--c-f)" },
    { k: "skin", label: "Skincare", color: "var(--c-skin)" },
  ];
  // Food counts when calories land within 90–110% of the target and protein reaches 90% of it.
  function foodOnTarget(d) {
    if (!foodsOf(d).length) return false;
    const t = targets(), x = totalsOf(d);
    return x.kcal >= t.kcal * 0.9 && x.kcal <= t.kcal * 1.1 && x.p >= t.p * 0.9;
  }
  function habitsOn(d) {
    const dd = day(d);
    return { gym: gymDone(d), cardio: cardioOf(d).length > 0, steps: dd.steps >= stepGoal(), food: foodOnTarget(d), skin: !!(dd.checks && dd.checks.skin) };
  }
  const habitMarks = (h) => `<span class="marks" aria-hidden="true">${HABITS.map((x) => `<i${h[x.k] ? ` class="on" style="background:${x.color}"` : ""}></i>`).join("")}</span>`;

  function weights() {
    return Object.values(S.col.days).filter((d) => d && d.date && num(d.weight)).map((d) => ({ date: d.date, v: num(d.weight) })).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  function avgWeight(end, span = 7) {
    const from = addDays(end, -(span - 1));
    const ws = weights().filter((w) => w.date >= from && w.date <= end);
    return ws.length ? ws.reduce((s, w) => s + w.v, 0) / ws.length : null;
  }
  function currentWeight() { const ws = weights(); return ws.length ? avgWeight(ws[ws.length - 1].date) : null; }

  function targets() {
    const p = prof();
    const w = currentWeight() || p.weightKg;
    let t = { kcal: 2100, p: 120, c: 225, f: 60, fib: 35, estimated: true };
    if (w && p.heightCm && p.age) {
      const bmr = 10 * w + 6.25 * p.heightCm - 5 * p.age + (p.sex === "female" ? -161 : 5);
      const tdee = bmr * (p.activity || 1.55);
      let kcal = Math.round((tdee * (1 - (p.deficit || 20) / 100)) / 50) * 50;
      kcal = Math.max(kcal, Math.round((bmr * 1.1) / 50) * 50);
      const prot = Math.min(p.proteinMax || 120, Math.max(90, Math.round(w * 1.8)));
      const fat = Math.max(45, Math.round(w * 0.8));
      const carbs = Math.max(100, Math.round((kcal - prot * 4 - fat * 9) / 4));
      t = { kcal, p: prot, c: carbs, f: fat, fib: 35, bmr: Math.round(bmr), tdee: Math.round(tdee), estimated: false };
    }
    const o = p.override || {};
    ["kcal", "p", "c", "f"].forEach((k) => { if (num(o[k])) t[k] = num(o[k]); });
    // Your own calories without your own carbs: carbs take whatever protein and fat leave.
    if (num(o.kcal) && !num(o.c)) t.c = Math.max(50, Math.round((t.kcal - t.p * 4 - t.f * 9) / 4));
    // A short-term plan from the coach (coach.json) sits on top until its end date, then lapses by itself.
    const cp = coachPlan(), ct = (cp && cp.targets) || {};
    if (cp) {
      ["kcal", "p", "c", "f"].forEach((k) => { if (num(ct[k])) t[k] = num(ct[k]); });
      if (num(ct.kcal) && !num(ct.c)) t.c = Math.max(100, Math.round((t.kcal - t.p * 4 - t.f * 9) / 4));
    }
    return t;
  }

  const stepGoal = () => { const cp = coachPlan(); return (cp && num(cp.stepGoal)) || num(prof().stepGoal) || 6000; };

  // ---------- coach plan: a small public file (coach.json) with this week's targets, read on open ----------
  function coachPlan() {
    const c = S.meta.coach, d = today();
    if (!c || typeof c !== "object") return null;
    if ((c.from && d < c.from) || (c.until && d > c.until)) return null;
    return c;
  }
  async function loadCoach() {
    if (CL) {
      try {
        if (!CLOUD.db) return;
        const snap = await CLOUD.db.doc("coach/plan").get();
        const j = snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
        if (JSON.stringify(j) !== JSON.stringify(S.meta.coach || null)) { await Store.setMeta("coach", j); scheduleRender(); }
      } catch (e) { /* keep the last plan */ }
      return;
    }
    try {
      const r = await fetch("coach.json", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (j && typeof j === "object" && JSON.stringify(j) !== JSON.stringify(S.meta.coach || null)) { await Store.setMeta("coach", j); scheduleRender(); }
    } catch (e) { /* offline: keep the last plan */ }
  }

  function rateCheck() {
    const ws = weights();
    if (ws.length < 4) return { cls: "", short: "not enough weigh-ins yet", msg: "Weigh in every morning after the toilet, before food. After two weeks the weekly rate check shows up here." };
    const last = ws[ws.length - 1].date;
    const a = avgWeight(last), b = avgWeight(addDays(last, -7));
    if (b == null) return { cls: "", short: "one week of data so far", msg: "One more week of weigh-ins and this compares your weekly averages." };
    const pct = ((a - b) / b) * 100;
    const short = `${signed(a - b, 1)} kg (${signed(pct, 1)}%) week on week`;
    if (pct < -1) return { cls: "warn", short, msg: `Down ${fmt(-pct, 1)}% this week. That is faster than you need. Add about 150 kcal a day, mostly carbs around training, so you keep muscle.` };
    if (pct <= -0.4) return { cls: "good", short, msg: `Down ${fmt(-pct, 1)}% this week. Right in the 0.4–1% window. Change nothing.` };
    if (pct < 0.2) return { cls: "warn", short, msg: "Roughly flat this week. If it stays flat for two weeks, cut 150 kcal a day or add 2,000 steps. Weeks 1–2 back in the gym often hold extra water, so give it time." };
    return { cls: "bad", short, msg: "Up this week. Check portion weights and cooking oil first. If it rises again next week, cut 150 kcal a day." };
  }

  // ---------- rendering ----------
  let renderQueued = false, renderDeferred = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(() => {
      renderQueued = false;
      const a = document.activeElement;
      if (a && a.closest && a.closest("#view") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { renderDeferred = true; return; }
      render();
    }, 0);
  }
  document.addEventListener("focusout", () => { if (renderDeferred) { renderDeferred = false; setTimeout(scheduleRender, 0); } });

  function render() {
    const sync = $("#sync");
    const mode = Store.mode;
    if (Supa.on()) {
      // Changes wait a few seconds before going up, so a run of edits travels together.
      sync.className = "sync " + (Supa.errCode === "key" ? "bad" : Supa.err ? "local" : "cloud");
      sync.textContent = Supa.errCode === "key" ? "Sync off" : Supa.err ? "Not synced" : Supa.busy || Supa.pending() ? "Syncing" : "Synced";
      sync.title = S.meta.supaAt ? "Last synced " + new Date(S.meta.supaAt).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Not synced yet";
    } else {
      sync.className = "sync " + (mode === "claude" ? "cloud" : mode === "device" ? (S.persisted ? "cloud" : "local") : mode === "memory" ? "bad" : "");
      sync.textContent = mode === "claude" ? "In your Claude" : mode === "device" ? "On this phone" : mode === "memory" ? "Not saving" : "Loading";
      sync.title = mode === "claude" ? "Saved to your Claude account" : mode === "device" ? (S.persisted ? "Saved on this device, protected from automatic clean-up" : "Saved on this device. Download backups now and then.") : "";
    }
    $$(".tab").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === S.ui.tab ? "page" : "false"));
    syncFab();
    const tab = S.ui.tab;
    const html = tab === "train" ? viewTrain() : tab === "body" ? viewBody() : tab === "trends" ? viewTrends() : viewToday();
    $("#view").innerHTML = (mode === "memory" ? `<p class="note warn">This browser is blocking storage (private mode or blocked site data), so nothing you log will be kept. Open the app in a normal Chrome window.</p>` : "") + html;
    bindCharts($("#view"));
  }

  // ----- Today -----
  function viewToday() {
    const d = S.ui.date, t = targets(), tot = totalsOf(d);
    const isToday = d === today();
    return `
    <div class="datebar">
      <button class="icon-btn" data-act="day" data-n="-1" aria-label="Previous day">${I.left}</button>
      <button class="datebtn" data-act="day" data-n="0" title="Jump to today">${isToday ? "<span>Today</span>" : ""}${esc(fmtDate(d, { weekday: "short", day: "numeric", month: "short" }))}</button>
      <button class="icon-btn" data-act="day" data-n="1" aria-label="Next day">${I.right}</button>
    </div>
    ${isToday && coachPlan() && coachPlan().message ? `<div class="note"><b>Coach plan${coachPlan().until ? " until " + esc(fmtDate(coachPlan().until, { day: "numeric", month: "short" })) : ""}.</b> ${esc(coachPlan().message)}</div>` : ""}
    ${S.loaded && t.estimated ? `<div class="note warn spread"><span>Add your height and weight to get your own calorie and macro targets. Until then the log uses 2,100 kcal and 120 g protein.</span><button class="btn small primary" data-act="settings">Set targets</button></div>` : ""}
    <section class="hero" aria-label="Calories and macros">
      ${dial(tot.kcal, t.kcal)}
      <div class="macros">
        ${macroRow("Protein", tot.p, t.p, "var(--c-p)")}
        ${macroRow("Carbs", tot.c, t.c, "var(--c-c)")}
        ${macroRow("Fat", tot.f, t.f, "var(--c-f)")}
        ${macroRow("Fiber", tot.fib, t.fib, "var(--c-fib)")}
      </div>
    </section>
    ${trainingCard(d)}
    ${quickCard(d)}
    ${foodCard(d)}
    ${microCard(tot, "Micronutrients", isToday ? "Today" : fmtDate(d))}`;
  }

  function dial(eaten, target) {
    const frac = target > 0 ? eaten / target : 0;
    const over = eaten > target;
    const shown = Math.min(frac, 1);
    const R = 80, C = 2 * Math.PI * R;
    let ticks = "";
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
      const long = i % 5 === 0;
      const ra = long ? 88 : 92, rb = 98;
      const on = shown > 0 && i / 60 < shown;
      ticks += `<line class="tick${on ? (over ? " over" : " on") : ""}" x1="${(100 + ra * Math.cos(a)).toFixed(2)}" y1="${(100 + ra * Math.sin(a)).toFixed(2)}" x2="${(100 + rb * Math.cos(a)).toFixed(2)}" y2="${(100 + rb * Math.sin(a)).toFixed(2)}" stroke-width="${long ? 2.2 : 1.2}"/>`;
    }
    const ha = shown * 2 * Math.PI - Math.PI / 2;
    const left = Math.round(target - eaten);
    return `<div class="dial"><svg viewBox="0 0 200 200" role="img" aria-label="${fmt(eaten)} of ${fmt(target)} kcal eaten">
      ${ticks}
      <circle class="track" cx="100" cy="100" r="${R}" fill="none" stroke-width="9"/>
      ${shown > 0 ? `<circle class="arc${over ? " over" : ""}" cx="100" cy="100" r="${R}" fill="none" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(C * shown).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>` : ""}
      <circle class="hand" cx="${(100 + R * Math.cos(ha)).toFixed(1)}" cy="${(100 + R * Math.sin(ha)).toFixed(1)}" r="6.5" style="stroke:var(--surface)" stroke-width="2.5"/>
      <text class="lbl" x="100" y="72" text-anchor="middle">${over ? "kcal over" : "kcal left"}</text>
      <text class="big" x="100" y="115" text-anchor="middle">${fmt(Math.abs(left))}</text>
      <text class="sub" x="100" y="139" text-anchor="middle">${fmt(eaten)} / ${fmt(target)}</text>
    </svg></div>`;
  }

  function macroRow(label, v, t, color) {
    const pct = t > 0 ? Math.min(100, (v / t) * 100) : 0;
    return `<div class="mrow"><div class="mrow-top"><span class="mlabel"><i style="background:${color}"></i>${label}</span><span class="mval"><b>${fmt(v)}</b> / ${fmt(t)} g</span></div><div class="track"><div class="fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div></div>`;
  }

  // What was trained on this day: Hevy workouts and cardio. No plan is set for now.
  function trainingCard(d) {
    const wo = workoutsOn(d), checks = day(d).checks || {};
    const gymChip = wo.length ? `<span class="chip good">${I.check}Gym done</span>`
      : checks.gym ? `<button class="chip good" data-act="check" data-k="gym">${I.check}Gym done</button>`
      : `<button class="chip" data-act="check" data-k="gym">Mark gym done</button>`;
    const skinChip = checks.skin ? `<button class="chip good" data-act="check" data-k="skin">${I.check}Skincare done</button>`
      : `<button class="chip" data-act="check" data-k="skin">Mark skincare done</button>`;
    return `<section class="card">
      <div class="card-h"><h2>Training</h2><span class="eyebrow">${DOW_LONG[dow(d)]}</span></div>
      ${wo.length || cardioOf(d).length ? "" : `<p class="muted">Nothing logged yet. Paste a Hevy workout or log a walk, run or ride.</p>`}
      ${workoutList(wo)}
      ${cardioList(d)}
      <div class="spread"><div class="chips">${gymChip}${skinChip}</div>
        <div class="row"><button class="btn small" data-act="hevy">Paste from Hevy</button><button class="btn small" data-act="cardio">Log cardio</button></div>
      </div>
    </section>`;
  }

  function paceText(c) {
    if (!(c.km > 0 && c.min > 0) || !["run", "walk"].includes(c.type)) return "";
    const p = c.min / c.km, m = Math.floor(p), s = Math.round((p - m) * 60);
    return `${m}:${pad(s === 60 ? 0 : s)} /km`;
  }
  // The day's workouts with their size and any PRs; tapping one opens the Workouts list.
  function workoutList(wo) {
    if (!wo.length) return "";
    const st = exerciseStats();
    return `<ul class="items">${wo.map((w) => {
      const exs = w.exercises || [], sets = exs.reduce((s, e) => s + (e.sets || []).length, 0);
      const pr = Object.keys(st.prs[w.id] || {}).map((k) => st.byKey.get(k).name);
      return `<li class="item" data-act="tab" data-tab="train" data-sub="hevy" role="button" tabindex="0"><div class="nm">${esc(w.title || "Workout")}<small>${exs.length} exercise${exs.length === 1 ? "" : "s"} · ${sets} sets · ${fmt(w.volumeKg != null ? w.volumeKg : volumeOf(exs))} kg${pr.length ? " · PR: " + esc(pr.join(", ")) : ""}</small></div>${pr.length ? `<span class="chip good">${I.trophy}${pr.length} PR${pr.length === 1 ? "" : "s"}</span>` : "<span></span>"}<span></span></li>`;
    }).join("")}</ul>`;
  }
  function cardioList(d) {
    const list = cardioOf(d);
    if (!list.length) return "";
    return `<ul class="items">${list.map((c) => `<li class="item" style="cursor:default"><div class="nm">${esc(cardioLabel(c.type))}<small>${[c.min ? fmt(c.min) + " min" : "", c.km ? fmt(c.km, 2) + " km" : "", paceText(c), c.rpe ? "effort " + c.rpe + "/10" : "", c.note ? esc(c.note) : ""].filter(Boolean).join(" · ")}</small></div><span></span><button class="icon-btn" data-act="delcardio" data-date="${d}" data-id="${esc(c.id)}" aria-label="Delete ${esc(cardioLabel(c.type))}">${I.trash}</button></li>`).join("")}</ul>`;
  }

  function quickCard(d) {
    const dd = day(d);
    return `<section class="card"><div class="quick">
      <label class="q" for="q-weight">Weight<div class="inp-u"><input id="q-weight" type="number" inputmode="decimal" step="0.1" min="20" max="250" data-field="weight" value="${dd.weight == null ? "" : dd.weight}" placeholder="–"><em>kg</em></div></label>
      <label class="q" for="q-steps"><span>Steps <small>goal ${fmt(stepGoal())}</small></span><input id="q-steps" type="number" inputmode="numeric" step="100" min="0" data-field="steps" value="${dd.steps == null ? "" : dd.steps}" placeholder="–"></label>
      <div class="q"><span>Water <small>goal 3.5 L</small></span><div class="water"><button data-act="water" data-n="-250" aria-label="Remove 250 ml">−</button><b>${fmt((dd.water || 0) / 1000, 2)} L</b><button data-act="water" data-n="250" aria-label="Add 250 ml">+</button></div></div>
      <label class="q" for="q-sleep">Sleep<div class="inp-u"><input id="q-sleep" type="number" inputmode="decimal" step="0.5" min="0" max="16" data-field="sleep" value="${dd.sleep == null ? "" : dd.sleep}" placeholder="–"><em>h</em></div></label>
    </div></section>`;
  }

  function guessMeal() {
    if (S.ui.date !== today()) return "lunch";
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    return h < 11 ? "breakfast" : h < 15.5 ? "lunch" : h < 19 ? "snack" : "dinner";
  }

  function srcLabel(src) { return { ai: "Claude estimate", claude: "Logged by Claude", manual: "Manual", mine: "My food" }[src] || ""; }
  function itemRow(e) {
    const src = srcLabel(e.src);
    return `<li class="item" data-act="entry" data-id="${esc(e.id)}" role="button" tabindex="0"><div class="nm">${esc(e.name)}<small>${fmt(e.g)} g${src ? " · " + src : ""}</small></div><div class="v">${fmt(e.n.kcal)}<small>kcal</small></div><div class="v">${fmt(e.n.p)}<small>prot</small></div></li>`;
  }

  function foodCard(d) {
    const items = foodsOf(d);
    const yItems = foodsOf(addDays(d, -1));
    return `<section class="card"><div class="card-h"><h2>Food</h2><div class="row"><button class="btn small" data-act="guide">Food guide</button><button class="btn small" data-act="addfood" data-mode="voice" aria-label="Log food by voice">${I.mic}Voice</button><button class="btn small primary" data-act="addfood">${I.plus}Add food</button></div></div>
    ${MEALS.map(([k, label]) => {
      const list = items.filter((e) => (e.meal || "other") === k);
      if (k === "other" && !list.length) return "";
      const sum = list.reduce((a, e) => addN(a, e.n), zeroN());
      const canCopy = !list.length && yItems.some((e) => e.meal === k);
      return `<div class="meal"><div class="meal-h"><h3>${label}</h3><span class="sum">${list.length ? `${fmt(sum.kcal)} kcal · ${fmt(sum.p)} g protein` : ""}</span>
        ${canCopy ? `<button class="link" data-act="copymeal" data-meal="${k}">Same as yesterday</button>` : ""}
        ${list.length ? `<button class="link" data-act="savemeal-open" data-meal="${k}">Save meal</button>` : ""}
        <button class="icon-btn" data-act="addfood" data-meal="${k}" aria-label="Add to ${label}">${I.plus}</button></div>
        ${list.length ? `<ul class="items">${list.map(itemRow).join("")}</ul>` : ""}
      </div>`;
    }).join("")}
    ${items.length ? "" : `<p class="empty">Nothing logged yet. Snap a photo of your plate and Claude estimates it, or search the Indian food list.</p>`}
    </section>`;
  }

  const fmtMicro = (v) => (Math.abs(v) < 10 ? fmt(v, 1) : fmt(v));
  function microCard(tot, title, sub) {
    return `<section class="card"><div class="card-h"><h2>${title}</h2><small>${esc(sub)}</small></div><div class="micros">${MICROS.map((m) => {
      const v = tot[m.k] || 0, tg = m.min || m.max, pct = tg ? (v / tg) * 100 : 0;
      const color = m.max ? (pct > 100 ? "var(--bad)" : pct > 85 ? "var(--warn)" : "var(--dot)") : pct >= 100 ? "var(--good)" : "var(--accent)";
      return `<div class="mi"><div class="mi-top"><span>${m.label}</span><span>${fmtMicro(v)} / ${m.max ? "≤ " : ""}${fmtMicro(tg)} ${m.unit}</span></div><div class="track"><div class="fill" style="width:${Math.min(100, pct).toFixed(1)}%;background:${color}"></div></div></div>`;
    }).join("")}</div><small>Daily values for an adult man (ICMR and US DRI). Sugar, saturated fat and sodium are upper limits. All numbers are estimates.</small></section>`;
  }

  // ----- Train -----
  function viewTrain() {
    const tabs = [["week", "Week"], ["hevy", "Workouts"], ["lifts", "Exercises"], ["cardio", "Cardio"]];
    const sub = tabs.some(([k]) => k === S.ui.trainSub) ? S.ui.trainSub : "week";
    return `<div class="seg" role="group" aria-label="Training views">${tabs.map(([k, l]) => `<button data-act="trainsub" data-sub="${k}" aria-pressed="${sub === k}">${l}</button>`).join("")}</div>
    ${sub === "hevy" ? trainHevy() : sub === "lifts" ? trainLifts() : sub === "cardio" ? trainCardio() : trainWeek()}`;
  }

  // A Sunday-to-Saturday week of what was logged: Hevy workouts (or "gym done") and cardio.
  function trainWeek() {
    const sun = addDays(weekStartOf(today()), S.ui.trainWeek * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(sun, i));
    const label = S.ui.trainWeek === 0 ? "This week" : S.ui.trainWeek === -1 ? "Last week" : S.ui.trainWeek === 1 ? "Next week" : "Week of " + fmtDate(sun, { day: "numeric", month: "short" });
    const cells = days.map((d) => ({ d, h: habitsOn(d), cd: cardioOf(d) }));
    const past = cells.filter((c) => c.d <= today());
    const count = (k) => past.filter((c) => c.h[k]).length;
    const cardioMin = cells.reduce((a, c) => a + c.cd.reduce((s, x) => s + (Number(x.min) || 0), 0), 0);
    const steps = days.map((d) => day(d).steps).filter((v) => v > 0);
    const doneText = (c) => HABITS.filter((x) => c.h[x.k]).map((x) => x.label).join(", ") || (c.d > today() ? "upcoming" : "nothing done");
    return `<section class="card">
      <div class="spread"><div class="row"><button class="icon-btn" data-act="trainweek" data-n="-1" aria-label="Previous week">${I.left}</button><h2>${esc(label)}</h2><button class="icon-btn" data-act="trainweek" data-n="1" aria-label="Next week">${I.right}</button></div>
      ${S.ui.trainWeek ? `<button class="link" data-act="trainweek" data-n="0">This week</button>` : ""}</div>
      <small>${esc(fmtDate(sun, { weekday: "short", day: "numeric", month: "short" }))} – ${esc(fmtDate(days[6], { weekday: "short", day: "numeric", month: "short" }))}</small>
      <div class="week">${cells.map((c) => `<button class="wd${c.d === today() ? " today" : ""}" data-act="gotoday" data-date="${c.d}" aria-label="${esc(fmtDate(c.d, { weekday: "long", day: "numeric", month: "short" }))}: ${esc(doneText(c))}"><span class="d1">${DOW_SHORT[dow(c.d)]}</span><span class="d2">${parseISO(c.d).getDate()}</span>${habitMarks(c.h)}</button>`).join("")}</div>
      <div class="habits">${HABITS.map((x) => `<span><i style="background:${x.color}"></i>${x.label} <b>${count(x.k)}/${past.length || 7}</b></span>`).join("")}</div>
      <small>Steps: ${fmt(stepGoal())}+ a day. Food: calories within 90–110% of your target and protein at 90%+. This week: ${fmt(cardioMin)} min cardio, ${steps.length ? fmt(steps.reduce((a, b) => a + b, 0) / steps.length) : "–"} steps a day on average.</small>
    </section>
    <section class="card">${cells.map((c) => {
      const wo = workoutsOn(c.d);
      const done = [wo.map((w) => esc(w.title || "Workout")).join(", "), c.cd.map((x) => esc(cardioLabel(x.type)) + (x.min ? " " + fmt(x.min) + " min" : "")).join(", ")].filter(Boolean).join(" · ");
      const gymOnly = !wo.length && c.h.gym ? "Gym" : "";
      return `<div class="dayrow" data-act="gotoday" data-date="${c.d}" role="button" tabindex="0"><div class="dn">${DOW_SHORT[dow(c.d)]}<small>${esc(fmtDate(c.d, { day: "numeric", month: "short" }))}</small></div><div class="ds">${done || gymOnly ? `<b>${[gymOnly, done].filter(Boolean).join(" · ")}</b>` : `<span class="muted">${c.d > today() ? "–" : "No training"}</span>`}</div>${c.d > today() ? "<span></span>" : habitMarks(c.h)}</div>`;
    }).join("")}</section>`;
  }

  function sortedWorkouts() {
    return Object.keys(S.col.workouts).map((id) => Object.assign({ id }, S.col.workouts[id])).filter((w) => w.date)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)));
  }
  const exKey = (n) => String(n || "").toLowerCase().replace(/\s+/g, " ").trim();
  const topKg = (e) => Math.max(0, ...(e.sets || []).map((s) => Number(s.kg) || 0));
  const volumeOf = (exs) => (exs || []).reduce((v, e) => v + (e.sets || []).reduce((s, x) => s + (Number(x.kg) || 0) * (Number(x.reps) || 0), 0), 0);
  function setText(s) {
    if (s.sec) return `${fmt(s.sec)} s`;
    if (s.kg) return `${fmt(s.kg, 1)} × ${fmt(s.reps)}`;
    if (s.reps) return `${fmt(s.reps)} reps`;
    return esc(s.raw || "set");
  }
  // ----- Exercise history and PRs, worked out from the saved workouts (nothing extra is stored) -----
  // Estimated 1RM uses the Epley formula, and only sets of 1–12 reps, where it holds up.
  const e1rmOf = (kg, reps) => (kg > 0 && reps > 0 && reps <= 12 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);
  const PR_KINDS = ["kg", "e1rm", "reps", "sec"]; // session volume is tracked as a best but not badged as a PR
  function exerciseStats() {
    const byKey = new Map(), prs = {};
    sortedWorkouts().reverse().forEach((w) => {
      (w.exercises || []).forEach((e) => {
        const k = exKey(e.name);
        if (!k) return;
        let x = byKey.get(k);
        if (!x) { x = { key: k, name: e.name, sessions: [], best: {} }; byKey.set(k, x); }
        const s = { wid: w.id, date: w.date, title: w.title || "Workout", sets: e.sets || [], kg: 0, kgReps: 0, e1rm: 0, reps: 0, sec: 0, vol: 0, prs: [] };
        s.sets.forEach((st) => {
          const kg = Number(st.kg) || 0, reps = Number(st.reps) || 0, sec = Number(st.sec) || 0;
          if (reps > 0 && kg > 0 && (kg > s.kg || (kg === s.kg && reps > s.kgReps))) { s.kg = kg; s.kgReps = reps; }
          s.e1rm = Math.max(s.e1rm, e1rmOf(kg, reps));
          if (!kg) s.reps = Math.max(s.reps, reps); // most reps only means something for bodyweight sets
          s.sec = Math.max(s.sec, sec);
          s.vol += kg * reps;
        });
        // A PR beats every earlier session of the same exercise, so the first session never counts as one.
        ["kg", "e1rm", "reps", "sec", "vol"].forEach((kind) => {
          const v = s[kind], b = x.best[kind];
          if (!(v > 0)) return;
          if (b && v <= b.v + 1e-9) {
            // Same top weight for more reps: that set becomes the record, without a badge of its own.
            if (kind === "kg" && v >= b.v - 1e-9 && s.kgReps > b.reps) Object.assign(b, { date: s.date, reps: s.kgReps });
            return;
          }
          if (b && PR_KINDS.includes(kind)) s.prs.push(kind);
          x.best[kind] = { v, date: s.date, reps: kind === "kg" ? s.kgReps : 0 };
        });
        if (s.prs.length) (prs[w.id] = prs[w.id] || {})[k] = s.prs;
        x.sessions.push(s);
      });
    });
    const last = (x) => x.sessions[x.sessions.length - 1].date;
    const list = [...byKey.values()].sort((a, b) => (last(a) < last(b) ? 1 : last(a) > last(b) ? -1 : b.sessions.length - a.sessions.length));
    return { list, byKey, prs };
  }
  function prText(s) {
    const k = s.prs.includes("kg") ? "kg" : s.prs[0];
    return k === "kg" ? `${fmt(s.kg, 1)} kg × ${fmt(s.kgReps)}` : k === "e1rm" ? `1RM ${fmt(s.e1rm, 1)} kg` : k === "reps" ? `${fmt(s.reps)} reps` : `${fmt(s.sec)} s`;
  }
  function exRow(e, w, all, st) {
    const prev = all.find((x) => x.date < w.date && (x.exercises || []).some((pe) => exKey(pe.name) === exKey(e.name)));
    let chip = "";
    if (prev) {
      const pe = prev.exercises.find((p) => exKey(p.name) === exKey(e.name));
      const diff = topKg(e) - topKg(pe);
      if (topKg(e) > 0) chip = diff > 0 ? `<span class="chip good">+${fmt(diff, 1)} kg</span>` : diff < 0 ? `<span class="chip warn">−${fmt(-diff, 1)} kg</span>` : `<span class="chip">same weight</span>`;
    } else if (topKg(e) > 0) chip = `<span class="chip">first time</span>`;
    const x = st.byKey.get(exKey(e.name)), s = x && x.sessions.find((ss) => ss.wid === w.id);
    const pr = s && s.prs.length ? `<span class="chip good">${I.trophy}PR ${esc(prText(s))}</span>` : "";
    return `<div class="ex"><button class="exn link" data-act="lift" data-k="${esc(exKey(e.name))}">${esc(e.name)}</button><span class="chips">${pr}${chip}</span><span class="sets">${(e.sets || []).map(setText).join(", ")}</span></div>`;
  }
  function trainHevy() {
    const list = sortedWorkouts(), st = exerciseStats();
    return `<section class="card"><div class="card-h"><h2>Workouts from Hevy</h2><button class="btn small" data-act="hevy">Paste from Hevy</button></div>
      <p class="muted">After a workout, open its Hevy link in Chrome, select all the text, copy it, then tap Paste from Hevy. The phone reads it itself, with no AI. Each lift shows how it compares with last time and gets a badge when it's a PR. Tap a lift's name for its full history.</p>
      ${list.length ? list.slice(0, 60).map((w) => {
        const sets = (w.exercises || []).reduce((s, e) => s + (e.sets || []).length, 0);
        const vol = w.volumeKg != null ? w.volumeKg : volumeOf(w.exercises);
        const nPr = Object.keys(st.prs[w.id] || {}).length;
        return `<details class="wo"><summary><div><div class="wo-t">${esc(w.title || "Workout")}</div><div class="wo-m">${esc(fmtDate(w.date))}${w.durationMin ? " · " + fmt(w.durationMin) + " min" : ""} · ${sets} sets · ${fmt(vol)} kg moved${nPr ? ` · ${nPr} PR${nPr === 1 ? "" : "s"}` : ""}</div></div>${I.right}</summary>
          <div class="wo-body">${(w.exercises || []).map((e) => exRow(e, w, list, st)).join("")}
            <div class="spread">${w.url ? `<a class="link" href="${esc(safeUrl(w.url))}" target="_blank" rel="noopener">Open in Hevy</a>` : "<span></span>"}<button class="btn small danger" data-act="delwo" data-id="${esc(w.id)}">Delete</button></div>
          </div></details>`;
      }).join("") : `<p class="empty">No workouts yet. Your first Hevy session shows up here with sets, weights and how they compare with last time.</p>`}
    </section>`;
  }

  // Every lift ever logged, newest first, with recent PRs on top. Tapping one opens its history sheet.
  function bestText(x) {
    const b = x.best;
    return b.kg ? `${fmt(b.kg.v, 1)}<small>kg best</small>` : b.reps ? `${fmt(b.reps.v)}<small>reps best</small>` : b.sec ? `${fmt(b.sec.v)}<small>sec best</small>` : "–";
  }
  function trainLifts() {
    const st = exerciseStats();
    if (!st.list.length) return `<section class="card"><div class="card-h"><h2>Exercises</h2><button class="btn small" data-act="hevy">Paste from Hevy</button></div><p class="empty">No lifts yet. Paste a Hevy workout and each exercise gets its own history and PRs here.</p></section>`;
    const since = addDays(today(), -30), recent = [];
    st.list.forEach((x) => x.sessions.forEach((s) => { if (s.prs.length && s.date >= since) recent.push({ x, s }); }));
    recent.sort((a, b) => (a.s.date < b.s.date ? 1 : a.s.date > b.s.date ? -1 : 0));
    const short = { day: "numeric", month: "short" };
    return `<section class="card"><div class="card-h"><h2>Recent PRs</h2><small>last 30 days</small></div>
      ${recent.length ? `<ul class="items">${recent.slice(0, 15).map(({ x, s }) => `<li class="item" data-act="lift" data-k="${esc(x.key)}" role="button" tabindex="0"><div class="nm">${esc(x.name)}<small>${esc(fmtDate(s.date, short))}</small></div><span class="chip good">${I.trophy}${esc(prText(s))}</span><span></span></li>`).join("")}</ul>`
        : `<p class="muted">No PRs in the last 30 days yet. A lift shows up here the day you beat your best.</p>`}
    </section>
    <section class="card"><div class="card-h"><h2>Exercises</h2><small>${st.list.length} logged</small></div>
      <ul class="items">${st.list.map((x) => {
        const n = x.sessions.length, last = x.sessions[n - 1];
        return `<li class="item" data-act="lift" data-k="${esc(x.key)}" role="button" tabindex="0"><div class="nm">${esc(x.name)}<small>${n} session${n === 1 ? "" : "s"} · last ${esc(fmtDate(last.date, short))}</small></div><div class="v">${bestText(x)}</div><span></span></li>`;
      }).join("")}</ul>
      <small>PRs count from your second session of a lift. Est. 1RM uses the Epley formula on sets of 12 reps or fewer.</small>
    </section>`;
  }

  function allCardio() {
    const out = [];
    Object.values(S.col.days).forEach((dd) => { if (dd && dd.cardio && dd.date) Object.keys(dd.cardio).forEach((id) => { const c = dd.cardio[id]; if (c) out.push(Object.assign({ id, date: dd.date }, c)); }); });
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)));
  }
  function trainCardio() {
    const list = allCardio();
    const sun = weekStartOf(today());
    const wk = list.filter((c) => c.date >= sun);
    const byType = {};
    wk.forEach((c) => { byType[c.type] = (byType[c.type] || 0) + (Number(c.min) || 0); });
    return `<section class="card"><div class="card-h"><h2>Cardio</h2><button class="btn small primary" data-act="cardio" data-date="${today()}">${I.plus}Log cardio</button></div>
      <div class="chips">${Object.keys(byType).length ? Object.keys(byType).map((k) => `<span class="chip">${esc(cardioLabel(k))} ${fmt(byType[k])} min this week</span>`).join("") : `<span class="chip">Nothing logged this week</span>`}</div>
      ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Activity</th><th class="n">Time</th><th class="n">Distance</th><th class="n">Pace</th><th class="n">Effort</th><th></th></tr></thead><tbody>
        ${list.slice(0, 60).map((c) => `<tr><td>${esc(fmtDate(c.date, { day: "numeric", month: "short" }))}</td><td>${esc(cardioLabel(c.type))}${c.note ? `<br><small>${esc(c.note)}</small>` : ""}</td><td class="n">${c.min ? fmt(c.min) + " min" : "–"}</td><td class="n">${c.km ? fmt(c.km, 2) + " km" : "–"}</td><td class="n">${paceText(c) || "–"}</td><td class="n">${c.rpe ? c.rpe + "/10" : "–"}</td><td><button class="icon-btn" data-act="delcardio" data-date="${c.date}" data-id="${esc(c.id)}" aria-label="Delete">${I.trash}</button></td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">Runs, walks, cycling, swims and football all go here. Pace is worked out for runs and walks.</p>`}
    </section>`;
  }

  function foodByName(name) { return window.FOODS.find((f) => f.name === name); }
  function portion(name, g) { const f = foodByName(name); return f ? scaleN(f.per100, g / 100) : zeroN(); }

  function nutritionGuide() {
    const t = targets();
    const prot = [
      ["Chicken breast (raw)", 150, "150 g raw"], ["Soya chunks (raw)", 50, "50 g dry"], ["Paneer (raw)", 100, "100 g"],
      ["Whey protein", 32, "1 scoop"], ["Greek yogurt (plain)", 200, "200 g"], ["Tofu (firm)", 100, "100 g"],
      ["Pesarattu", 150, "2 pesarattu"], ["Chana sundal", 100, "1 cup"], ["Chole / chana masala", 150, "1 katori"], ["Dal tadka (toor)", 150, "1 katori"],
      ["Milk (toned, 3%)", 250, "1 glass"], ["Roasted chana", 30, "1 handful"],
    ];
    const dayPlan = [
      ["Breakfast", "3 idlis + 1 katori sambar + 2 tbsp coconut chutney + 150 g hung curd", [["Idli", 135], ["Sambar", 150], ["Coconut chutney", 30], ["Greek yogurt (plain)", 150]]],
      ["Lunch", "1 cup rice + 1 katori chicken curry + beans poriyal + rasam", [["Rice (cooked)", 150], ["Chicken curry (South Indian)", 150], ["Beans poriyal", 100], ["Rasam", 150]]],
      ["Before gym", "Banana + 1 cup chana sundal", [["Banana", 110], ["Chana sundal", 100]]],
      ["Dinner", "2 pesarattu + 1 katori sambar + 75 g paneer", [["Pesarattu", 150], ["Sambar", 150], ["Paneer (raw)", 75]]],
      ["Night", "1 glass toned milk", [["Milk (toned, 3%)", 250]]],
    ];
    const dayTot = zeroN();
    dayPlan.forEach((m) => m[2].forEach(([n, g]) => addN(dayTot, portion(n, g))));
    return `
      <p class="muted">${t.estimated ? "Add your height and weight (gear icon, top right) for exact numbers. These are the defaults." : `Maintenance is about ${fmt(t.tdee)} kcal. Eating ${fmt(t.kcal)} loses fat at roughly 0.5–0.8% of body weight a week.`}</p>
      <div class="preview-n"><div><b>${fmt(t.kcal)}</b><span>kcal</span></div><div><b>${fmt(t.p)}</b><span>protein g</span></div><div><b>${fmt(t.c)}</b><span>carbs g</span></div><div><b>${fmt(t.f)}</b><span>fat g</span></div></div>
      <h3>Protein that fits how you eat</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Food</th><th>Amount</th><th class="n">Protein</th><th class="n">kcal</th></tr></thead><tbody>
        ${prot.map(([n, g, lbl]) => { const x = portion(n, g); return `<tr><td>${esc(n)}</td><td>${esc(lbl)}</td><td class="n"><b>${fmt(x.p)} g</b></td><td class="n">${fmt(x.kcal)}</td></tr>`; }).join("")}
      </tbody></table></div>
      <h3>Rules that do the most work</h3>
      <ul class="plain">
        <li>Weigh food for the first two weeks. Your eye gets accurate fast.</li>
        <li>Measure cooking oil. One tablespoon is about 120 kcal; ask for 1–2 teaspoons per dish.</li>
        <li>Split protein into four servings of 25–35 g: every meal plus one snack.</li>
        <li>Fill half the plate with poriyal, kootu or salad. Fiber target is 35 g.</li>
        <li>Eat most of your rice, dosa and chapati in the meals before and after training.</li>
        <li>Keep coffee and tea an hour away from dal, keerai and chana so you absorb the iron; lemon or amla helps.</li>
        <li>Vada, bonda, murukku and sweets are fine when planned and logged. Keep them under 10% of calories.</li>
      </ul>
      <h3>A day that fits</h3>
      <div class="tbl-wrap"><table class="tbl"><tbody>${dayPlan.map((m) => { const x = zeroN(); m[2].forEach(([n, g]) => addN(x, portion(n, g))); return `<tr><td><b>${m[0]}</b></td><td>${esc(m[1])}</td><td class="n">${fmt(x.kcal)} kcal<br><small>${fmt(x.p)} g protein</small></td></tr>`; }).join("")}</tbody></table></div>
      <p class="muted">About ${fmt(dayTot.kcal)} kcal and ${fmt(dayTot.p)} g protein, with no whey. Add a teaspoon of ghee, fruit or more rice to reach a higher target.</p>
      <h3>Worth considering</h3>
      <ul class="plain">
        <li>Creatine monohydrate, 3–5 g a day. Vegetarians tend to respond well to it.</li>
        <li>Vitamin B12 and D3: get a blood test first. Both are commonly low in Indian vegetarians.</li>
        <li>A scoop of protein (whey, or a plant or yeast protein), only on days you fall short.</li>
        <li>Omega-3: a tablespoon of ground flax or a few walnuts a day.</li>
      </ul>
      <small>General guidance, not medical advice. Check with a doctor if you have a health condition.</small>`;
  }

  // ----- Body -----
  function viewBody() { return weightCard() + checkinCard() + historyCard() + compareCard(); }

  function deltaLine(delta, label, downIsGood) {
    if (Math.abs(delta) < 0.05) return `<span class="t-d">steady ${label}</span>`;
    const good = (delta < 0) === downIsGood;
    return `<span class="t-d ${good ? "good" : "warn"}">${signed(delta, 1)} kg ${label}</span>`;
  }

  function weightCard() {
    const ws = weights(), td = today(), dd = day(td);
    const last = ws[ws.length - 1];
    const avg = last ? avgWeight(last.date) : null;
    const prev = last ? avgWeight(addDays(last.date, -7)) : null;
    const first = ws[0], goal = num(prof().goalKg);
    // Distance to the goal from the 7-day average, in whichever direction the goal lies from the first weigh-in.
    let goalLine = "";
    if (goal && avg) {
      const losing = (first ? first.v : avg) >= goal, left = losing ? avg - goal : goal - avg;
      goalLine = `<p class="goal-line">Goal <b>${fmt(goal, 1)} kg</b>: ${left > 0.05 ? `${fmt(left, 1)} kg to ${losing ? "lose" : "gain"}` : "reached"}</p>`;
    }
    return `<section class="card"><div class="card-h"><h2>Weight</h2><small>Every morning, after the toilet, before food</small></div>
      <div class="grid3">
        <label class="q span-n" for="b-weight">Today<div class="inp-u"><input id="b-weight" type="number" inputmode="decimal" step="0.1" min="20" max="250" data-field="weight" data-date="${td}" value="${dd.weight == null ? "" : dd.weight}" placeholder="–"><em>kg</em></div></label>
        <div class="tile"><span class="t-l">7-day average</span><span class="t-v">${avg ? fmt(avg, 1) : "–"}<small> kg</small></span>${avg && prev ? deltaLine(avg - prev, "vs last week", true) : `<span class="t-d">needs a week of data</span>`}</div>
        <div class="tile"><span class="t-l">Since first weigh-in</span><span class="t-v">${first && avg && ws.length > 1 ? signed(avg - first.v, 1) : "–"}<small> kg</small></span><span class="t-d">${first ? "from " + fmt(first.v, 1) + " kg on " + esc(fmtDate(first.date, { day: "numeric", month: "short" })) : "no weigh-ins yet"}</span></div>
      </div>
      ${goalLine}
      ${weightChart(60)}
    </section>`;
  }

  function weightChart(days) {
    const end = today(), start = addDays(end, -(days - 1));
    const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
    const raw = new Map(weights().filter((w) => w.date >= start).map((w) => [w.date, w.v]));
    const avg = new Map();
    let seen = false;
    dates.forEach((d) => { if (raw.has(d)) seen = true; if (seen) { const v = avgWeight(d); if (v != null) avg.set(d, v); } });
    return chart("wt", {
      label: "Weight over the last 60 days", dates, unit: "kg", dec: 1, endLabel: true, target: num(prof().goalKg) || null, targetLabel: "Goal",
      series: [{ name: "Weigh-in", kind: "dot", color: "var(--dot)", vals: raw }, { name: "7-day average", kind: "line", color: "var(--accent)", vals: avg }],
      empty: "Your weigh-ins and the 7-day average line appear here.",
    });
  }

  // US Navy tape method for men, in inches: 86.010·log10(belly − neck) − 70.041·log10(height) + 36.76. About ±3–4%.
  function navyBodyFat(belly, neck) {
    const p = prof(), h = num(p.heightCm) / 2.54;
    if (p.sex === "female" || !(neck > 0) || !(belly > neck) || !(h > 0)) return null;
    return r1(86.01 * Math.log10(belly - neck) - 70.041 * Math.log10(h) + 36.76);
  }
  const bfNote = (est) => est == null ? "Add belly, neck and your height (Settings) to estimate body fat." : `Body fat about ${fmt(est, 1)}% from belly, neck and height (US Navy tape method, ±3–4%). Leave it blank to use this, or type a reading from a scale or calipers.`;
  function checkinCard() {
    const d = S.ui.bodyDate;
    const m = S.col.measures[d] || {};
    const est = navyBodyFat(num(m.belly), num(m.neck));
    return `<section class="card"><div class="card-h"><h2>Weekly check-in</h2><label class="row" for="m-date" style="font-size:13px;font-weight:600;color:var(--ink-2)">Date <input id="m-date" type="date" value="${d}" data-change="mdate" style="width:auto"></label></div>
      <p class="muted">Sunday morning, before food, in inches. Tape snug, not tight: chest at the nipple line, belly at the navel, inner wear line where your waistband sits, bum at its widest, upper thigh just below the glute, lower thigh just above the knee, neck just below the Adam's apple, bicep flexed at its peak.</p>
      <div class="grid3">${MEAS.map((f) => {
        const isBf = f.k === "bf", v = isBf && m.bfEst ? null : m[f.k];
        return `<label class="f${isBf ? " span-n" : ""}" for="m-${f.k}">${f.l}<div class="inp-u"><input id="m-${f.k}" type="number" inputmode="decimal" step="0.1" min="0" value="${v == null ? "" : v}" placeholder="${isBf && est != null ? "about " + fmt(est, 1) : "–"}"${f.k === "belly" || f.k === "neck" ? ` data-input="meas"` : ""}><em>${f.u || "in"}</em></div></label>`;
      }).join("")}</div>
      <small id="m-bf-note">${bfNote(est)}</small>
      <div class="row end"><button class="btn primary" data-act="savemeasure">Save check-in</button></div>
      <hr class="sep">
      <div class="card-h"><h3>Progress photos</h3><small>Same spot, same light, same distance</small></div>
      <div class="photos">${POSES.map((pose) => {
        const v = m.photos && m.photos[pose], src = Photos.url(v);
        return `<label class="ph" for="ph-${pose}">${v ? (src ? `<img src="${esc(src)}" alt="${cap(pose)} photo, ${esc(fmtDate(d))}">` : `<span>Loading…</span>`) + `<span class="tag">${cap(pose)}</span>` : `${I.camera}<span>Add ${pose}</span>`}</label><input id="ph-${pose}" class="vh" type="file" accept="image/*" data-file="photo" data-pose="${pose}">`;
      }).join("")}</div>
      <small>Tap a photo to replace it. Photos stay on this phone only, so download a backup from Settings now and then.</small>
    </section>`;
  }

  function historyCard() {
    const list = Object.values(S.col.measures).filter((m) => m && m.date && MEAS.some((f) => m[f.k] != null)).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!list.length) return `<section class="card"><h2>Check-in history</h2><p class="empty">Your first check-in becomes the baseline. Do it before week 1 starts.</p></section>`;
    const cols = MEAS.filter((f) => list.some((m) => m[f.k] != null));
    const goalBelly = num(prof().goalBelly), goalBf = num(prof().goalBf);
    const first = list[list.length - 1], last = list[0];
    const belly = list.filter((m) => m.belly != null).slice().reverse();
    return `<section class="card"><h2>Check-in history</h2>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th>${cols.map((f) => `<th class="n">${esc(f.s || f.l.replace(/ \(.*\)/, ""))}</th>`).join("")}</tr></thead><tbody>
        ${list.length > 1 ? `<tr class="cur"><td><b>Change</b></td>${cols.map((f) => `<td class="n"><b>${first[f.k] != null && last[f.k] != null ? signed(last[f.k] - first[f.k], 1) : "–"}</b></td>`).join("")}</tr>` : ""}
        ${goalBelly || goalBf ? `<tr><td><b>Goal</b></td>${cols.map((f) => `<td class="n">${f.k === "belly" && goalBelly ? fmt(goalBelly, 1) : f.k === "bf" && goalBf ? fmt(goalBf, 1) : ""}</td>`).join("")}</tr>` : ""}
        ${list.map((m) => `<tr><td><button class="link" data-act="bodydate" data-date="${m.date}">${esc(fmtDate(m.date, { day: "numeric", month: "short" }))}</button></td>${cols.map((f) => `<td class="n">${m[f.k] != null ? fmt(m[f.k], 1) : "–"}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>
      ${belly.length > 1 ? `<h3>Belly</h3>${chart("belly", { label: "Belly measurement at each check-in", dates: belly.map((m) => m.date), unit: "in", dec: 1, endLabel: true, series: [{ name: "Belly", kind: "line", color: "var(--accent)", vals: new Map(belly.map((m) => [m.date, m.belly])) }] })}` : ""}
    </section>`;
  }

  function compareCard() {
    const withPhotos = Object.values(S.col.measures).filter((m) => m && m.date && m.photos && POSES.some((p) => m.photos[p])).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (withPhotos.length < 2) return `<section class="card"><h2>Compare photos</h2><p class="empty">After two check-ins with photos, compare them side by side here.</p></section>`;
    const a = withPhotos.find((m) => m.date === S.ui.cmpA) || withPhotos[0];
    const b = withPhotos.find((m) => m.date === S.ui.cmpB) || withPhotos[withPhotos.length - 1];
    const pose = S.ui.cmpPose || "front";
    const opts = (sel) => withPhotos.map((m) => `<option value="${m.date}"${m.date === sel ? " selected" : ""}>${esc(fmtDate(m.date, { day: "numeric", month: "short", year: "numeric" }))}</option>`).join("");
    const fig = (m) => `<figure>${m.photos[pose] && Photos.url(m.photos[pose]) ? `<img src="${esc(Photos.url(m.photos[pose]))}" alt="${cap(pose)} photo, ${esc(fmtDate(m.date))}">` : `<div class="ph-empty">No ${pose} photo</div>`}<figcaption>${esc(fmtDate(m.date, { day: "numeric", month: "short" }))}${m.belly != null ? " · belly " + fmt(m.belly, 1) + " in" : ""}</figcaption></figure>`;
    return `<section class="card"><h2>Compare photos</h2>
      <div class="seg" role="group" aria-label="Pose">${POSES.map((p) => `<button data-act="cmppose" data-pose="${p}" aria-pressed="${p === pose}">${cap(p)}</button>`).join("")}</div>
      <div class="grid2"><label class="f" for="cmp-a">Before<select id="cmp-a" data-change="cmpa">${opts(a.date)}</select></label><label class="f" for="cmp-b">After<select id="cmp-b" data-change="cmpb">${opts(b.date)}</select></label></div>
      <div class="cmp">${fig(a)}${fig(b)}</div>
    </section>`;
  }

  // ----- Trends -----
  function viewTrends() {
    const t = targets(), end = today();
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(end, -i));
    const logged = last7.filter((d) => foodsOf(d).length);
    const avgN = logged.length ? scaleN(logged.reduce((a, d) => addN(a, totalsOf(d)), zeroN()), 1 / logged.length) : null;
    const stepDays = last7.map((d) => day(d).steps).filter((v) => v > 0);
    const avgSteps = stepDays.length ? stepDays.reduce((a, b) => a + b, 0) / stepDays.length : null;
    const sun = weekStartOf(end);
    const wkDays = Array.from({ length: 7 }, (_, i) => addDays(sun, i)).filter((d) => d <= end);
    let gymD = 0, cardioMin = 0;
    wkDays.forEach((d) => { if (gymDone(d)) gymD++; cardioOf(d).forEach((c) => { cardioMin += Number(c.min) || 0; }); });
    const ws = weights(), lastW = ws[ws.length - 1];
    const avgW = lastW ? avgWeight(lastW.date) : null, prevW = lastW ? avgWeight(addDays(lastW.date, -7)) : null;
    const rate = rateCheck();
    const steps14 = Array.from({ length: 14 }, (_, i) => addDays(end, i - 13));
    const kcalMap = new Map(), protMap = new Map(), stepMap = new Map();
    steps14.forEach((d) => { if (foodsOf(d).length) { const x = totalsOf(d); kcalMap.set(d, x.kcal); protMap.set(d, x.p); } if (day(d).steps > 0) stepMap.set(d, day(d).steps); });
    const goalSteps = stepGoal();
    const tile = (l, v, u, d) => `<div class="tile"><span class="t-l">${l}</span><span class="t-v">${v}${u ? `<small> ${u}</small>` : ""}</span>${d || ""}</div>`;
    return `
    <div class="tiles">
      ${tile("Weight, 7-day avg", avgW ? fmt(avgW, 1) : "–", "kg", avgW && prevW ? deltaLine(avgW - prevW, "vs last week", true) : `<span class="t-d">weigh in daily</span>`)}
      ${tile("Calories, 7-day avg", avgN ? fmt(avgN.kcal) : "–", "kcal", `<span class="t-d">target ${fmt(t.kcal)}</span>`)}
      ${tile("Protein, 7-day avg", avgN ? fmt(avgN.p) : "–", "g", `<span class="t-d ${avgN && avgN.p >= t.p * 0.9 ? "good" : ""}">target ${fmt(t.p)} g</span>`)}
      ${tile("Steps, 7-day avg", avgSteps ? fmt(avgSteps) : "–", "", `<span class="t-d">goal ${fmt(goalSteps)}</span>`)}
      ${tile("Training this week", `${gymD}<small> gym</small> · ${fmt(cardioMin)}`, "min cardio", `<span class="t-d">since ${esc(fmtDate(sun, { weekday: "short", day: "numeric", month: "short" }))}</span>`)}
      ${tile("Food logged", `${logged.length}<small> of 7</small>`, "days", `<span class="t-d">${logged.length >= 6 ? "solid tracking" : "log every day for clean numbers"}</span>`)}
    </div>
    <section class="card"><div class="card-h"><h2>Fat-loss rate</h2>${rate.cls ? `<span class="chip ${rate.cls}">${esc(rate.short)}</span>` : ""}</div><p>${esc(rate.msg)}</p></section>
    <section class="card"><div class="card-h"><h2>Weight</h2><small>Last 60 days</small></div>${weightChart(60)}</section>
    <section class="card"><div class="card-h"><h2>Calories</h2><small>Last 14 days, logged days only</small></div>${chart("kcal", { label: "Calories eaten per day", dates: steps14, unit: "kcal", zero: true, target: t.kcal, series: [{ name: "Calories", kind: "bar", color: "var(--accent)", vals: kcalMap }], empty: "Log food and your daily calories appear here." })}</section>
    <section class="card"><div class="card-h"><h2>Protein</h2><small>Last 14 days</small></div>${chart("prot", { label: "Protein eaten per day", dates: steps14, unit: "g", zero: true, target: t.p, series: [{ name: "Protein", kind: "bar", color: "var(--c-p)", vals: protMap }], empty: "Log food and your daily protein appears here." })}</section>
    <section class="card"><div class="card-h"><h2>Steps</h2><small>Last 14 days</small></div>${chart("steps", { label: "Steps per day", dates: steps14, unit: "steps", zero: true, target: goalSteps, series: [{ name: "Steps", kind: "bar", color: "var(--c-c)", vals: stepMap }], empty: "Enter your steps on Today and they appear here." })}</section>
    ${avgN ? microCard(avgN, "Micronutrients", `Average of ${logged.length} logged day${logged.length > 1 ? "s" : ""}`) : ""}
    ${reviewCard()}`;
  }

  function reviewCard() {
    const r = S.ui.review || {};
    const off = !aiOn();
    return `<section class="card"><div class="card-h"><h2>Weekly review</h2>${off ? `<button class="btn small" data-act="settings">Add API key</button>` : `<button class="btn small primary" data-act="review"${r.busy ? " disabled" : ""}>${I.spark}${r.text ? "Write it again" : "Ask Claude"}</button>`}</div>
      ${off ? `<p class="muted">Add your Anthropic API key in Settings and Claude will write a review of your week.</p>` : ""}
      ${r.busy ? `<div class="busy"><span class="spinner"></span><span>Reading your week…</span><button class="btn small" data-act="review-stop">Stop</button></div>` : ""}
      <div class="review" id="review-text">${esc(r.text || (r.busy || off ? "" : "Claude reads your last 7 days of food, weight, steps and training, then says what to keep and what to change."))}</div>
      ${r.err ? `<p class="err">${esc(r.err)}</p>` : ""}
    </section>`;
  }

  // ---------- charts ----------
  const CH = {};
  const chartW = () => Math.max(260, Math.min(728, (($("#view") && $("#view").clientWidth) || 360) - 34));
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  const fmtTick = (v, step) => (Math.abs(v) >= 1000 ? fmt(v / 1000, 1) + "K" : fmt(v, step < 1 ? 1 : 0));
  const barPath = (x, y, w, h, r) => `M${x},${y + h}L${x},${y + r}Q${x},${y} ${x + r},${y}L${x + w - r},${y}Q${x + w},${y} ${x + w},${y + r}L${x + w},${y + h}Z`;

  function chart(id, o) {
    const W = o.width || chartW();
    const H = Math.round(Math.min(230, Math.max(170, W * 0.4)));
    const L = 42, R = o.endLabel ? 44 : 12, T = 18, B = 24;
    const n = o.dates.length, pw = W - L - R, ph = H - T - B;
    const vals = [];
    o.series.forEach((s) => o.dates.forEach((d) => { const v = s.vals.get(d); if (v != null && isFinite(v)) vals.push(v); }));
    if (!vals.length || !n) return `<p class="empty">${esc(o.empty || "No data yet.")}</p>`;
    if (o.target) vals.push(o.target);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (o.zero) lo = 0;
    if (hi === lo) { hi += 1; if (!o.zero) lo -= 1; }
    const span = hi - lo;
    if (!o.zero) lo -= span * 0.12;
    hi += span * 0.12;
    const step = niceStep((hi - lo) / 4);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const band = pw / n;
    const xAt = (i) => L + band * (i + 0.5);
    const yAt = (v) => T + ph - ((v - lo) / (hi - lo)) * ph;
    let g = "";
    for (let v = lo; v <= hi + step / 2; v += step) {
      const y = yAt(v);
      g += `<line class="${Math.abs(v - lo) < 1e-9 && o.zero ? "axis" : "grid"}" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="ytxt" x="${L - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end">${fmtTick(v, step)}</text>`;
    }
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 74))));
    for (let i = 0; i < n; i += every) g += `<text class="xtxt" x="${xAt(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(fmtDate(o.dates[i], { day: "numeric", month: "short" }))}</text>`;
    o.series.forEach((s) => {
      if (s.kind === "bar") {
        const bw = Math.max(3, Math.min(24, band * 0.62));
        o.dates.forEach((d, i) => {
          const v = s.vals.get(d);
          if (v == null || v <= 0) return;
          const x = xAt(i) - bw / 2, y = yAt(v), h = yAt(lo) - y;
          g += `<path d="${barPath(+x.toFixed(1), +y.toFixed(1), +bw.toFixed(1), +h.toFixed(1), Math.min(4, bw / 2, h))}" style="fill:${s.color}"/>`;
        });
      } else if (s.kind === "dot") {
        o.dates.forEach((d, i) => { const v = s.vals.get(d); if (v == null) return; g += `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="4" style="fill:${s.color};stroke:var(--surface)" stroke-width="2"/>`; });
      } else {
        let path = "", pen = false, lastI = -1;
        o.dates.forEach((d, i) => { const v = s.vals.get(d); if (v == null) { pen = false; return; } path += `${pen ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`; pen = true; lastI = i; });
        if (path) g += `<path d="${path}" fill="none" style="stroke:${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
        if (lastI >= 0) {
          const v = s.vals.get(o.dates[lastI]);
          g += `<circle cx="${xAt(lastI).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="4.5" style="fill:${s.color};stroke:var(--surface)" stroke-width="2"/>`;
          if (o.endLabel) g += `<text class="endtxt" x="${(xAt(lastI) + 9).toFixed(1)}" y="${(yAt(v) + 4).toFixed(1)}">${fmt(v, o.dec || 0)}</text>`;
        }
      }
    });
    if (o.target) {
      const y = yAt(o.target);
      g += `<line class="tgt" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }
    CH[id] = { W, L, band, n, xs: o.dates.map((_, i) => xAt(i)), dates: o.dates, series: o.series, unit: o.unit, dec: o.dec || 0 };
    const keys = o.series.length > 1 ? o.series.map((s) => `<span><i class="${s.kind === "line" ? "ln" : "dot"}" style="background:${s.color}"></i>${esc(s.name)}</span>`) : [];
    if (o.target) keys.push(`<span><i class="ln" style="background:var(--ink-2)"></i>${esc(o.targetLabel || "Target")} ${fmt(o.target, o.dec || 0)}${o.unit && o.unit !== "steps" ? " " + esc(o.unit) : ""}</span>`);
    const legend = keys.length ? `<div class="legend">${keys.join("")}</div>` : "";
    return `${legend}<div class="chart" data-chart="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}<line class="xh" x1="0" x2="0" y1="${T}" y2="${T + ph}" visibility="hidden"/><rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}"/></svg><div class="tip" hidden></div></div>`;
  }

  function bindCharts(root) {
    $$(".chart", root).forEach((el) => {
      const c = CH[el.dataset.chart];
      if (!c) return;
      const svgEl = el.querySelector("svg"), tip = el.querySelector(".tip"), xh = el.querySelector(".xh"), hit = el.querySelector(".hit");
      const hide = () => { tip.hidden = true; xh.setAttribute("visibility", "hidden"); };
      const move = (e) => {
        const r = svgEl.getBoundingClientRect();
        const sx = (e.clientX - r.left) * (c.W / r.width);
        const i = Math.max(0, Math.min(c.n - 1, Math.floor((sx - c.L) / c.band)));
        const d = c.dates[i];
        const rows = c.series.map((s) => { const v = s.vals.get(d); return v == null ? "" : `<div>${esc(s.name)}: <b>${fmt(v, c.dec)}</b> ${esc(c.unit || "")}</div>`; }).join("");
        if (!rows) { hide(); return; }
        tip.innerHTML = `<div>${esc(fmtDate(d))}</div>${rows}`;
        tip.hidden = false;
        const px = c.xs[i] * (r.width / c.W);
        tip.style.left = Math.max(70, Math.min(r.width - 70, px)) + "px";
        xh.setAttribute("x1", c.xs[i]); xh.setAttribute("x2", c.xs[i]); xh.setAttribute("visibility", "visible");
      };
      hit.addEventListener("pointermove", move);
      hit.addEventListener("pointerdown", move);
      hit.addEventListener("pointerleave", hide);
    });
  }

  // ---------- sheets ----------
  function syncFab() { const f = $("#fab"); if (f) f.hidden = S.ui.tab !== "today" || !!S.sheet; }
  function openSheet(state) {
    S.sheet = state;
    $("#sheet").hidden = false;
    document.body.style.overflow = "hidden";
    syncFab();
    renderSheet();
    const p = $("#sheet-panel"); p.setAttribute("tabindex", "-1"); p.focus({ preventScroll: true });
  }
  let updateWhenIdle = () => {}; // set at start-up: reloads into a new version once nothing is being edited
  function closeSheet() {
    const sh = S.sheet;
    if (sh && sh.ctl) sh.ctl.abort();
    if (sh && sh.rec) { const rec = sh.rec; clearTimeout(sh.recMax); clearTimeout(sh.recKill); sh.rec = null; sh.listening = false; try { rec.abort(); } catch (e) { /* already stopped */ } }
    if (sh && sh.photos) sh.photos.forEach((p) => URL.revokeObjectURL(p.url));
    S.sheet = null;
    $("#sheet").hidden = true;
    document.body.style.overflow = "";
    syncFab();
    scheduleRender();
    setTimeout(() => updateWhenIdle(), 1500); // after what the sheet saved has been written
  }
  const head = (title) => `<div class="sheet-h"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" data-act="close" aria-label="Close">${I.close}</button></div>`;
  function renderSheet() {
    const sh = S.sheet;
    if (!sh) return;
    if (sh.type === "food") grabFoodInputs(sh);
    const html = sh.type === "food" ? sheetFood(sh) : sh.type === "entry" ? sheetEntry(sh) : sh.type === "cardio" ? sheetCardio(sh)
      : sh.type === "guide" ? sheetGuide() : sh.type === "hevy" ? sheetHevy(sh) : sh.type === "settings" ? sheetSettings(sh)
      : sh.type === "savemeal" ? sheetSaveMeal(sh) : sh.type === "editfood" ? sheetEditFood(sh) : sh.type === "editmeal" ? sheetEditMeal(sh) : sh.type === "lift" ? sheetLift(sh) : "";
    $("#sheet-panel").innerHTML = html;
    if (sh.type === "lift") bindCharts($("#sheet-panel"));
  }

  // ----- exercise history sheet -----
  function sheetLift(sh) {
    const x = exerciseStats().byKey.get(sh.key);
    if (!x) return `${head("Exercise")}<p class="empty">No sessions saved for this exercise.</p>`;
    const b = x.best, short = { day: "numeric", month: "short" };
    const tiles = [
      b.kg && ["Heaviest", `${fmt(b.kg.v, 1)}<small> kg × ${fmt(b.kg.reps)}</small>`, b.kg.date],
      b.e1rm && ["Best 1RM (est.)", `${fmt(b.e1rm.v, 1)}<small> kg</small>`, b.e1rm.date],
      b.reps && ["Most reps", `${fmt(b.reps.v)}`, b.reps.date],
      b.sec && ["Longest hold", `${fmt(b.sec.v)}<small> s</small>`, b.sec.date],
      b.vol && ["Best session", `${fmt(b.vol.v)}<small> kg</small>`, b.vol.date],
    ].filter(Boolean);
    // One point per day: the best of that day's sessions.
    const dates = [...new Set(x.sessions.map((s) => s.date))];
    const byDay = (k) => new Map(dates.map((d) => [d, Math.max(...x.sessions.filter((s) => s.date === d).map((s) => s[k]))]).filter(([, v]) => v > 0));
    const series = b.kg ? [{ name: "Top weight", kind: "line", color: "var(--accent)", vals: byDay("kg") }].concat(b.e1rm ? [{ name: "Est. 1RM", kind: "line", color: "var(--c-f)", vals: byDay("e1rm") }] : [])
      : b.reps ? [{ name: "Most reps", kind: "line", color: "var(--accent)", vals: byDay("reps") }]
      : b.sec ? [{ name: "Longest hold", kind: "line", color: "var(--accent)", vals: byDay("sec") }] : [];
    const width = Math.max(260, Math.min(728, ($("#sheet-panel").clientWidth || 360) - 34));
    const n = x.sessions.length;
    return `${head(x.name)}
      <p class="muted">${n} session${n === 1 ? "" : "s"} since ${esc(fmtDate(x.sessions[0].date))}</p>
      ${tiles.length ? `<div class="tiles lift-tiles">${tiles.map(([l, v, d]) => `<div class="tile"><span class="t-l">${l}</span><span class="t-v">${v}</span><span class="t-d">${esc(fmtDate(d, short))}</span></div>`).join("")}</div>` : ""}
      ${series.length ? chart("lift", { dates, series, unit: b.kg ? "kg" : b.reps ? "reps" : "s", dec: 1, label: `${x.name} over time`, width }) : ""}
      <h3>History</h3>
      <div class="stack">${x.sessions.slice().reverse().map((s) => `<div class="ex"><span class="exn">${esc(fmtDate(s.date, { weekday: "short", day: "numeric", month: "short" }))}<small> · ${esc(s.title)}</small></span><span class="chips">${s.prs.length ? `<span class="chip good">${I.trophy}PR ${esc(prText(s))}</span>` : ""}</span><span class="sets">${s.sets.map(setText).join(", ")}${s.e1rm ? ` · 1RM ≈ ${fmt(s.e1rm, 1)} kg` : ""}</span></div>`).join("")}</div>`;
  }

  // ----- food sheet -----
  function grabFoodInputs(sh) {
    const v = (id) => { const el = $("#" + id); return el ? el.value : undefined; };
    if (v("f-note") !== undefined) sh.note = v("f-note");
    if (v("f-grams") !== undefined) sh.grams = v("f-grams");
    if (v("f-desc") !== undefined) sh.desc = v("f-desc");
    if (v("v-text") !== undefined) sh.vtext = v("v-text");
  }
  // ----- voice panel -----
  const APP_VERSION = 32; // keep in step with CACHE in sw.js; shown in Settings
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function voicePanel(sh) {
    return `${SpeechRec ? `<button class="btn ${sh.listening ? "rec" : "primary"} wide" data-act="voice-mic" id="v-mic">${I.mic}${sh.listening ? "Listening… tap to stop" : sh.vtext ? "Tap and say more" : "Tap and speak"}</button>`
        : `<p class="note">This browser can't listen. Tap the box below and use the mic on your keyboard instead.</p>`}
      <label class="f" for="v-text">What you said. Fix any word here and the list updates.
        <textarea id="v-text" rows="3" data-input="voice-text" placeholder="dinner chicken breast 100 grams, 1 chapati, snacks 1 black coffee">${esc(sh.vtext || "")}</textarea></label>
      ${sh.verror ? `<p class="err">${esc(sh.verror)}</p>` : ""}
      <div id="v-items">${voiceList(sh)}</div>
      <small>Say a meal (breakfast, lunch, snacks, dinner), then each food with its amount: "1 chapati", "chicken breast 100 grams", "2 idlis". Anything before a meal word goes to ${esc(mealLabel(sh.meal))}. Your phone's speech-to-text turns speech into words; the foods are read on this phone, with no AI.</small>`;
  }
  function voiceRowN(it) {
    const f = it.cands[it.fi], g = voiceGrams(it);
    if (!f || !(g > 0)) return "–";
    const n = scaleN(f.per100, g / 100);
    return `${fmt(n.kcal)} kcal · ${fmt(n.p, 1)} g protein · ${fmt(g)} g`;
  }
  function voiceList(sh) {
    const items = sh.vitems || [];
    if (!items.length) return "";
    const ok = items.filter((it) => it.cands[it.fi] && voiceGrams(it) > 0);
    const tot = ok.reduce((a, it) => addN(a, scaleN(it.cands[it.fi].per100, voiceGrams(it) / 100)), zeroN());
    return `<div class="vlist">${items.map((it, i) => {
      const f = it.cands[it.fi];
      const head = `<div class="vrow-h"><span>Heard “${esc(it.said)}”</span><button class="icon-btn" data-act="v-del" data-i="${i}" aria-label="Remove ${esc(it.said)}">${I.close}</button></div>`;
      if (!f) return `<div class="vrow miss">${head}<p class="err">Not in the food list. Fix the words above, or add it from Search.</p></div>`;
      const sLabel = /^[\d.,]+ g$/.test(f.serving.label) ? `${fmt(f.serving.g)} g serving` : f.serving.label.replace(/^1 /, "");
      return `<div class="vrow">${head}
        <select data-input="v-food" data-i="${i}" aria-label="Food">${it.cands.map((c, k) => `<option value="${k}"${k === it.fi ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <div class="grid3">
          <input type="number" inputmode="decimal" min="0" step="${it.unit === "g" ? 5 : 0.5}" value="${r1(it.qty)}" data-input="v-qty" data-i="${i}" aria-label="Amount">
          <select data-input="v-unit" data-i="${i}" aria-label="Unit"><option value="s"${it.unit === "s" ? " selected" : ""}>× ${esc(sLabel)}</option><option value="g"${it.unit === "g" ? " selected" : ""}>grams</option></select>
          <select data-input="v-meal" data-i="${i}" aria-label="Meal">${MEALS.map(([k, l]) => `<option value="${k}"${k === it.meal ? " selected" : ""}>${l}</option>`).join("")}</select>
        </div>
        <span class="vn" id="v-n${i}">${voiceRowN(it)}</span></div>`;
    }).join("")}</div>
    <button class="btn primary wide" data-act="voice-add"${ok.length ? "" : " disabled"}>Add ${ok.length} item${ok.length === 1 ? "" : "s"} · ${fmt(tot.kcal)} kcal, ${fmt(tot.p)} g protein</button>`;
  }
  function voiceReparse(sh) {
    sh.vitems = voiceItems(sh.vtext || "", sh.meal);
    const box = $("#v-items");
    if (box) box.innerHTML = voiceList(sh);
  }
  function voiceListen(sh) {
    if (!SpeechRec) return;
    if (sh.rec) voiceKill(sh); // one still winding down from the last tap
    const rec = new SpeechRec();
    rec.lang = "en-IN"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    // Each tap adds to what was already said, so a meal can be logged in a few goes.
    const before = (sh.vtext || "").trim();
    rec.onresult = (e) => {
      if (sh.rec !== rec) return;
      // Some Android builds repeat earlier words in each new result; keep the longest version instead of doubling up.
      const parts = Array.from(e.results).map((r) => r[0].transcript.trim()).filter(Boolean);
      const said = parts.reduce((acc, p) => (!acc ? p : p.toLowerCase().startsWith(acc.toLowerCase()) ? p : acc + " " + p), "");
      sh.vtext = before && said ? before + ", " + said : before || said;
      const ta = $("#v-text");
      if (ta) ta.value = sh.vtext;
      voiceReparse(sh);
      // A final result means a pause: end this go, so the mic never stays on by itself.
      if (e.results.length && e.results[e.results.length - 1].isFinal) voiceStop(sh);
    };
    rec.onspeechend = () => voiceStop(sh, true);
    rec.onerror = (e) => {
      sh.verror = e.error === "not-allowed" || e.error === "service-not-allowed" ? "The microphone is blocked for this app. Allow it in Chrome's site settings, or use the mic on your keyboard."
        : e.error === "no-speech" ? "Didn't hear anything. Tap and try again." : e.error === "network" ? "Speech-to-text needs a connection right now. Type it instead, or use the mic on your keyboard."
        : e.error === "aborted" ? null : "Listening stopped. Tap and try again.";
    };
    rec.onend = () => { if (sh.rec === rec) voiceDone(sh); };
    sh.rec = rec; sh.listening = true; sh.verror = null;
    sh.recMax = setTimeout(() => voiceStop(sh), 20000); // a long ramble still ends on its own
    try { rec.start(); } catch (e) { voiceDone(sh); sh.verror = "Couldn't start listening. Tap and try again."; }
    renderSheet();
  }
  function voiceDone(sh) {
    clearTimeout(sh.recMax); clearTimeout(sh.recKill);
    sh.rec = null; sh.listening = false;
    if (S.sheet === sh) { grabFoodInputs(sh); renderSheet(); }
  }
  function voiceKill(sh) { const rec = sh.rec; voiceDone(sh); try { rec.abort(); } catch (e) { /* already ended */ } }
  // A tap cuts the mic off at once with abort(): on Android, stop() can leave it listening. What was heard is
  // already in the box (it fills in as you speak). When speech just ends (soft), Chrome gets under a second to
  // send its final words before the mic is cut off anyway; the button changes back straight away either way.
  function voiceStop(sh, soft) {
    if (!sh || !sh.rec) return;
    if (!soft) { voiceKill(sh); return; }
    const rec = sh.rec;
    try { rec.stop(); } catch (e) { /* already stopped */ }
    sh.listening = false;
    clearTimeout(sh.recKill);
    sh.recKill = setTimeout(() => { if (sh.rec === rec) voiceKill(sh); }, 800);
    if (S.sheet === sh) { grabFoodInputs(sh); renderSheet(); }
  }
  // ----- dish builder: ingredients + servings -> one My Foods entry whose serving is 1 portion -----
  const dishDens = (i) => (i.unit === "ml" ? (/oil|ghee|butter/i.test(i.name) ? 0.92 : 1) : 1);
  const dishG = (i) => (Number(i.amt) || 0) * dishDens(i);
  function dishCalc(d) {
    const tot = zeroN(); let w = 0;
    d.ings.forEach((i) => { addN(tot, scaleN(i.per100, dishG(i) / 100)); w += dishG(i); });
    const cooked = num(d.cooked) > 0 ? num(d.cooked) : w;
    const sv = num(d.servings) > 0 ? num(d.servings) : 1;
    return { tot, w, cooked, sv, per: scaleN(tot, 1 / sv) };
  }
  function dishSummary(d) {
    const c = dishCalc(d);
    if (!d.ings.length) return `<p class="empty">Search above and tap ingredients to add them.</p>`;
    return `<small>Whole dish ${fmt(c.tot.kcal)} kcal · ${fmt(c.tot.p, 1)} g protein · ${fmt(c.cooked)} g cooked</small><span class="eyebrow">Per serving (1 of ${fmt(c.sv, 1)} · ${fmt(c.cooked / c.sv)} g)</span>${previewN(c.per)}`;
  }
  function dishQuick() {
    const sm = savedMeals(), ids = Object.keys(sm).filter((id) => sm[id] && Array.isArray(sm[id].items));
    const mine = myFoodList().sort((a, b) => b.t - a.t).slice(0, 5);
    S.sheet.opts = Object.assign(S.sheet.opts || {}, Object.fromEntries(mine.map((f) => [f.id, f])));
    let h = "";
    if (ids.length) h += `<span class="eyebrow">Add a saved meal</span><ul class="flist">${ids.map((id) => `<li class="fopt" data-act="dish-addmeal" data-id="${esc(id)}" role="button" tabindex="0"><div class="nm">${esc(sm[id].name)}<small>${esc(sm[id].items.map((e) => e.name).join(", ").slice(0, 80))}</small></div><div class="k">+<small> all items</small></div></li>`).join("")}</ul>`;
    if (mine.length) h += `<span class="eyebrow">Add a saved dish or food</span><ul class="flist">${mine.map((f) => `<li class="fopt" data-act="dish-add" data-fid="${esc(f.id)}" role="button" tabindex="0"><div class="nm">${esc(f.name)}</div><div class="k">${fmt(f.per100.kcal)}<small> /100g</small></div></li>`).join("")}</ul>`;
    return h;
  }
  function dishPanel(sh) {
    const d = sh.dish || (sh.dish = { name: "", servings: "3", cooked: "", ings: [], q: "" });
    const res = searchFoods(d.q || "");
    if (res) sh.opts = Object.fromEntries(res.map((f) => [f.id, f]));
    return `<label class="f" for="d-name">Dish name<input id="d-name" type="text" data-input="dish-field" data-k="name" value="${esc(d.name)}" placeholder="e.g. Paneer maida dessert"></label>
      <input id="d-q" type="search" data-input="dish-search" placeholder="Search an ingredient to add…" value="${esc(d.q || "")}" aria-label="Search ingredient" autocomplete="off">
      <div id="d-results">${res ? (res.length ? `<ul class="flist">${res.slice(0, 6).map((f) => `<li class="fopt" data-act="dish-add" data-fid="${esc(f.id)}" role="button" tabindex="0"><div class="nm">${esc(f.name)}</div><div class="k">${fmt(f.per100.kcal)}<small> /100g</small></div></li>`).join("")}</ul>` : `<p class="empty">No match.</p>`) : ""}</div>
      ${!d.q && !d.ings.length ? dishQuick() : ""}
      ${d.ings.map((i, k) => `<div class="res-bot"><span>${esc(i.name)}</span><div class="inp-u"><input type="number" inputmode="decimal" min="0" data-input="dish-ing" data-i="${k}" value="${i.amt}" aria-label="Amount of ${esc(i.name)}"><select data-input="dish-unit" data-i="${k}" aria-label="Unit"><option value="g"${i.unit === "g" ? " selected" : ""}>g</option><option value="ml"${i.unit === "ml" ? " selected" : ""}>ml</option></select></div><button class="icon-btn" data-act="dish-del" data-i="${k}" aria-label="Remove ${esc(i.name)}">${I.close}</button></div>`).join("")}
      <div class="grid2">
        <label class="f" for="d-serv">Servings<input id="d-serv" type="number" inputmode="decimal" min="1" step="1" data-input="dish-field" data-k="servings" value="${esc(d.servings)}"></label>
        <label class="f" for="d-cooked">Cooked weight (optional)<div class="inp-u"><input id="d-cooked" type="number" inputmode="decimal" min="0" data-input="dish-field" data-k="cooked" value="${esc(d.cooked)}" placeholder="sum of ingredients"><em>g</em></div></label>
      </div>
      <div id="d-sum">${dishSummary(d)}</div>
      <div class="row end"><button class="btn" data-act="dish-save">Save dish</button><button class="btn primary" data-act="dish-save" data-add="1">Save + add 1 serving</button></div>`;
  }
  function saveDish(d) {
    const c = dishCalc(d), name = d.name.trim().slice(0, 80);
    const mf = myFoods();
    const id = (d.editId && mf[d.editId] ? d.editId : null) || Object.keys(mf).find((k) => mf[k] && String(mf[k].name).toLowerCase() === name.toLowerCase()) || uid();
    const sg = c.cooked / c.sv;
    Store.patch("config", "myfoods", { items: { [id]: { name, per100: roundN(scaleN(c.tot, 100 / c.cooked)), serving: { label: "1 serving", g: r1(sg) }, dish: { servings: c.sv, cooked: r1(c.cooked), ings: d.ings.map((i) => ({ name: i.name, amt: i.amt, unit: i.unit, per100: roundN(i.per100) })) }, t: Date.now() } } });
    return { c, sg };
  }
  function sheetFood(sh) {
    const modes = [["search", "Search"], ["voice", "Voice"], ["photo", "Photo"], ["text", "Describe"], ["manual", "Manual"], ["dish", "Dish"]];
    const aiOff = !aiOn();
    let body = "";
    if (sh.results) body = resultsEditor(sh);
    else if (sh.pick) body = pickPanel(sh);
    else if (sh.mode === "voice") body = voicePanel(sh);
    else if (sh.mode === "photo" || sh.mode === "text") {
      if (aiOff) body = `<div class="note spread"><span>Add your Anthropic API key in Settings to estimate dishes that aren't in the food list. Search works without it.</span><button class="btn small primary" data-act="settings">Add key</button></div>`;
      else if (sh.mode === "photo") {
        const photos = sh.photos || [], maxP = photoCap();
        body = `${photos.length ? `<div class="thumbs">${photos.map((p, i) => `<figure class="thumb"><img src="${p.url}" alt="Meal photo ${i + 1}"><button class="thumb-x" data-act="food-unphoto" data-i="${i}" aria-label="Remove photo ${i + 1}">${I.close}</button></figure>`).join("")}</div>` : ""}
          ${photos.length < maxP ? `<div class="drop" data-drop="food">
            ${photos.length ? `<small>Add another angle or a separate dish (up to ${maxP} photos).</small>` : `${I.camera}<b>Photograph your plate</b><small>Shoot from above in good light. On a computer you can also drag a photo here or paste one with Ctrl+V.</small>`}
            <div class="row"><label class="btn primary cam-only" for="f-cam">${I.camera}Take photo</label><label class="btn" for="f-photo">${photos.length ? "Add photo" : "Choose photo"}</label></div>
          </div>` : ""}
          <input id="f-cam" class="vh" type="file" accept="image/*" capture="environment" data-file="foodphoto">
          <input id="f-photo" class="vh" type="file" accept="image/*" multiple data-file="foodphoto">
          <div class="grid2">
            <label class="f" for="f-grams">Total weight (optional)<div class="inp-u"><input id="f-grams" type="number" inputmode="numeric" min="0" value="${esc(sh.grams || "")}" placeholder="e.g. 350"><em>g</em></div></label>
            <label class="f" for="f-note">What's on the plate? (optional)<input id="f-note" type="text" value="${esc(sh.note || "")}" placeholder="meals: rice, sambar, beans poriyal, curd"></label>
          </div>
          <button class="btn primary wide" data-act="food-estimate"${!photos.length || sh.busy ? " disabled" : ""}>${I.spark}Estimate with Claude</button>`;
      } else {
        body = `<label class="f" for="f-desc">What did you eat? Add weights or katori counts where you know them.
            <textarea id="f-desc" rows="4" placeholder="3 idlis, 1 medu vada, 1 katori sambar, 2 tbsp coconut chutney">${esc(sh.desc || "")}</textarea></label>
          <button class="btn primary wide" data-act="food-estimate"${sh.busy ? " disabled" : ""}>${I.spark}Estimate with Claude</button>`;
      }
      if (sh.busy) body += `<div class="busy"><span class="spinner"></span><span>Claude is working out your plate. Every item gets saved, so next time it's an instant search.</span><button class="btn small" data-act="food-stop">Stop</button></div>`;
      if (sh.error) body += `<p class="err">${esc(sh.error)}</p>`;
    } else if (sh.mode === "dish") {
      body = dishPanel(sh);
    } else if (sh.mode === "search") {
      body = `<input id="f-q" type="search" data-input="food-search" placeholder="Search idli, dosa, vada, sambar, chicken…" value="${esc(sh.query || "")}" aria-label="Search foods" autocomplete="off">
        <div id="f-results">${foodOptions(sh)}</div>`;
    } else {
      body = `<label class="f" for="mn-name">Name<input id="mn-name" type="text" placeholder="e.g. Office canteen meals"></label>
        <div class="grid3">
          <label class="f" for="mn-g">Weight<div class="inp-u"><input id="mn-g" type="number" min="0" value="100"><em>g</em></div></label>
          <label class="f" for="mn-kcal">Calories<div class="inp-u"><input id="mn-kcal" type="number" min="0"><em>kcal</em></div></label>
          <label class="f" for="mn-p">Protein<div class="inp-u"><input id="mn-p" type="number" min="0" step="0.1"><em>g</em></div></label>
          <label class="f" for="mn-c">Carbs<div class="inp-u"><input id="mn-c" type="number" min="0" step="0.1"><em>g</em></div></label>
          <label class="f" for="mn-f">Fat<div class="inp-u"><input id="mn-f" type="number" min="0" step="0.1"><em>g</em></div></label>
          <label class="f" for="mn-fib">Fiber<div class="inp-u"><input id="mn-fib" type="number" min="0" step="0.1"><em>g</em></div></label>
        </div>
        <label class="chk"><input id="mn-save" type="checkbox"> Save to My Foods for next time</label>
        <button class="btn primary wide" data-act="manual-add">Add to ${mealLabel(sh.meal)}</button>`;
    }
    return `${head(sh.dish && sh.dish.editId ? "Edit dish" : "Add food")}
      <div class="chips" role="group" aria-label="Meal">${MEALS.map(([k, l]) => `<button class="chip" data-act="food-meal" data-meal="${k}" aria-pressed="${sh.meal === k}">${l}</button>`).join("")}</div>
      ${sh.results || sh.pick || (sh.dish && sh.dish.editId) ? "" : `<div class="seg" role="group" aria-label="How to add">${modes.map(([k, l]) => `<button data-act="food-mode" data-mode="${k}" aria-pressed="${sh.mode === k}">${l}</button>`).join("")}</div>`}
      ${body}`;
  }

  const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const wordSet = (s) => s.split(" ").sort().join(" ");
  // The names a food answers to exactly: "Curd / dahi (whole milk)" is "curd dahi whole milk", "curd dahi", "curd" and "dahi".
  function nameKeys(f) {
    if (!f._keys) {
      const base = f.name.replace(/\s*\([^)]*\)/g, "");
      f._keys = Array.from(new Set([f.name, base].concat(base.split("/")).map((x) => wordSet(normName(x))).filter(Boolean)));
    }
    return f._keys;
  }
  function myFoodList() {
    const mf = myFoods();
    return Object.keys(mf).filter((id) => mf[id] && mf[id].per100).map((id) => ({ id: "m:" + id, name: mf[id].name, serving: mf[id].serving || { label: "100 g", g: 100 }, per100: mf[id].per100, aliases: "", mine: true, t: mf[id].t || 0 }));
  }
  function searchFoods(q) {
    const toks = normName(q).split(" ").filter(Boolean);
    if (!toks.length) return null;
    const qk = wordSet(toks.join(" "));
    const mine = myFoodList();
    // Each food shows once: a saved food with the same name as a built-in one takes its place.
    const mineNames = new Set(mine.map((f) => normName(f.name)));
    return mine.concat(window.FOODS.filter((f) => !mineNames.has(normName(f.name)))).map((f) => {
      const name = normName(f.name);
      if (!toks.every((t) => (name + " " + normName(f.aliases)).includes(t))) return null;
      // Exact name first, then the name starts with the word, then a word in the name starts with it, then the rest.
      return { f, score: (nameKeys(f).includes(qk) ? -2 : 0) + (name.startsWith(toks[0]) ? 0 : 1) + (toks.every((t) => (" " + name).includes(" " + t)) ? 0 : 0.5) - (f.mine ? 0.5 : 0) };
    }).filter(Boolean).sort((a, b) => a.score - b.score || a.f.name.length - b.f.name.length).slice(0, 40).map((x) => x.f);
  }
  // The built-in food an estimated item clearly is, so it gets the list's values instead of a second set:
  // its exact name ("Dosa", "Rice", "Chapati"), or a phrase that only one food lists ("plain dosa", "steamed rice").
  function dbFood(itemName) {
    const q = normName(itemName);
    if (!q) return null;
    const exact = window.FOODS.find((f) => normName(f.name) === q);
    if (exact) return exact;
    const named = window.FOODS.filter((f) => nameKeys(f).includes(wordSet(q)));
    if (named.length) return named.length === 1 ? named[0] : null;
    const alias = window.FOODS.filter((f) => (" " + normName(f.aliases) + " ").includes(" " + q + " "));
    return alias.length === 1 ? alias[0] : null;
  }
  // ----- Voice logging: the phone's speech-to-text gives the words, and this reads them against the
  // food list with no AI. "dinner chicken breast 100 grams, 1 chapati, snacks 1 black coffee" becomes
  // three items: meal words switch the meal, a number starts an item, and grams after a food belong to it.
  const V_MEALS = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner", supper: "dinner", snack: "snack", snacks: "snack" };
  const V_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 0.5, quarter: 0.25 };
  const V_WEIGHT = { g: 1, gm: 1, gms: 1, gram: 1, grams: 1, gr: 1, grm: 1, grms: 1, ml: 1, mls: 1, millilitre: 1, millilitres: 1, milliliter: 1, milliliters: 1, kg: 1000, kgs: 1000, kilo: 1000, kilos: 1000, kilogram: 1000, kilograms: 1000, l: 1000, litre: 1000, litres: 1000, liter: 1000, liters: 1000, ltr: 1000 };
  const V_COUNT = new Set("piece pieces pc pcs nos serving servings plate plates bowl bowls katori katoris cup cups glass glasses scoop scoops slice slices tumbler tumblers bottle bottles tbsp tablespoon tablespoons tsp teaspoon teaspoons spoon spoons handful handfuls packet packets pack packs ladle ladles".split(" "));
  const V_JOIN = new Set(["and", "plus", "then", "also"]);
  const V_STOP = new Set("i had have ate eaten eat took take drank drink for of the some my with about around approx approximately roughly today just little bit small medium large big in at on me is was it like um uh ok okay so add log please evening morning night pre post".split(" "));
  // How speech-to-text tends to spell foods that the list spells differently.
  const V_SPELL = { chapathi: "chapati", chappati: "chapati", chapatti: "chapati", chappathi: "chapati", idly: "idli", idlie: "idli", sambhar: "sambar", puri: "poori", panner: "paneer", panir: "paneer", yoghurt: "yogurt", biriyani: "biryani", briyani: "biryani", parota: "parotta", porotta: "parotta", barotta: "parotta", upuma: "upma", vadai: "vada", wada: "vada", dosai: "dosa", korma: "kurma", dhal: "dal", daal: "dal" };
  function voiceTokens(text) {
    return String(text || "").toLowerCase().replace(/&/g, " and ").replace(/\+/g, " plus ")
      .replace(/(\d)\.(\d)/g, "$1§$2").replace(/[,;.!?]+/g, " , ").replace(/§/g, ".")
      .replace(/(\d)([a-z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2")
      .replace(/[^a-z0-9., ]+/g, " ").split(/\s+/).filter(Boolean);
  }
  // A number at toks[i]: digits or words ("two hundred", "one and a half", "a" before a food), with how many tokens it used.
  function voiceNumber(toks, i) {
    const t = toks[i];
    let v, j = i + 1;
    if (/^\d+(\.\d+)?$/.test(t)) v = parseFloat(t);
    else if (t in V_NUM) {
      v = V_NUM[t];
      while (j < toks.length) {
        const w = toks[j];
        if (w === "hundred" && v < 100) { v *= 100; j++; } else if (w in V_NUM && V_NUM[w] >= 1 && V_NUM[w] < 10 && v >= 20 && v % 10 === 0) { v += V_NUM[w]; j++; } else break;
      }
    } else if ((t === "a" || t === "an") && toks[i + 1] && !(toks[i + 1] in V_NUM) && !/^\d/.test(toks[i + 1])) return { v: 1, len: 1 };
    else return null;
    if (toks[j] === "and" && toks[j + 1] === "half") { v += 0.5; j += 2; } else if (toks[j] === "and" && toks[j + 1] === "a" && toks[j + 2] === "half") { v += 0.5; j += 3; }
    return { v, len: j - i };
  }
  function parseVoice(text, meal0) {
    const toks = voiceTokens(text), items = [];
    let meal = meal0, cur = null;
    const close = () => {
      if (cur && cur.words.length) items.push(cur);
      else if (cur && cur.qty != null) {
        // "chicken breast, 100 grams": an amount on its own belongs to the food just before it.
        const last = items[items.length - 1];
        if (last && last.qty == null && last.meal === cur.meal) Object.assign(last, { qty: cur.qty, mult: cur.mult, said: last.said.concat(cur.said) });
      }
      cur = null;
    };
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (V_MEALS[t]) { close(); meal = V_MEALS[t]; continue; }
      if (t === ",") { close(); continue; }
      const n = voiceNumber(toks, i);
      if (n) {
        const said = toks.slice(i, i + n.len);
        i += n.len - 1;
        const u = toks[i + 1], mult = V_WEIGHT[u];
        if (mult || V_COUNT.has(u)) { said.push(u); i++; }
        if (mult && cur && cur.words.length && cur.qty == null) { Object.assign(cur, { qty: n.v, mult }); cur.said = cur.said.concat(said); close(); continue; }
        close();
        cur = { meal, qty: n.v, mult: mult || 0, words: [], said, soft: [] };
        continue;
      }
      if (V_JOIN.has(t)) {
        // "and" before an amount starts a new item; otherwise it may be part of a dish ("coffee with milk and sugar").
        if (i + 1 < toks.length && (voiceNumber(toks, i + 1) || V_MEALS[toks[i + 1]])) close();
        else if (cur && cur.words.length) cur.soft.push(cur.words.length);
        continue;
      }
      if (V_STOP.has(t) || (t.length === 1 && !/\d/.test(t))) continue;
      if (!cur) cur = { meal, qty: null, mult: 0, words: [], said: [], soft: [] };
      cur.words.push(t); cur.said.push(t);
    }
    close();
    return items;
  }
  // Foods matching spoken words, best first, preferring what was logged lately. Strict: every word has to match.
  function voiceCandidates(words, strict) {
    const toks = words.map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).map((w) => V_SPELL[w] || w);
    if (strict) return searchFoods(toks.join(" ")) || [];
    const all = myFoodList().concat(window.FOODS);
    const known = toks.filter((t) => all.some((f) => (normName(f.name) + " " + normName(f.aliases)).includes(t)));
    let res = searchFoods(known.join(" ")) || [];
    // Still nothing: drop words from the front, then from the back ("tasty dosa", "dosa please").
    for (let k = 1; !res.length && k < known.length; k++) {
      res = searchFoods(known.slice(k).join(" ")) || [];
      if (!res.length) res = searchFoods(known.slice(0, -k).join(" ")) || [];
    }
    if (!res.length) {
      // "blackcoffee": compare with the spaces taken out.
      const q = toks.join("");
      res = q.length > 3 ? all.filter((f) => (normName(f.name) + normName(f.aliases)).replace(/ /g, "").includes(q)) : [];
    }
    const recent = new Set(recentFoods().map((f) => f.name.toLowerCase()));
    const top = res.slice(0, 6), r = top.findIndex((f) => recent.has(f.name.toLowerCase()));
    if (r > 0) top.unshift(top.splice(r, 1)[0]);
    return top;
  }
  function voiceItems(text, meal0) {
    const out = [];
    parseVoice(text, meal0).forEach((it) => {
      let parts = [it];
      // No food for the whole phrase: try it as separate foods where an "and" was heard.
      if (it.soft.length && !voiceCandidates(it.words, true).length) {
        const cuts = [0].concat(it.soft, [it.words.length]);
        // The amount belongs to the first food, so its "heard" text keeps the amount but not the later foods.
        const later = it.words.slice(cuts[1]), said0 = it.said.slice();
        for (let w = later.length - 1, j = said0.length - 1; w >= 0 && j >= 0; j--) if (said0[j] === later[w]) { said0.splice(j, 1); w--; }
        parts = cuts.slice(0, -1).map((c, k) => ({ meal: it.meal, qty: k ? null : it.qty, mult: k ? 0 : it.mult, words: it.words.slice(c, cuts[k + 1]), said: k ? it.words.slice(c, cuts[k + 1]) : said0 }));
      }
      parts.forEach((p) => {
        const cands = voiceCandidates(p.words);
        const unit = p.mult ? "g" : "s", qty = p.mult ? p.qty * p.mult : p.qty == null ? 1 : p.qty;
        out.push({ meal: p.meal, said: p.said.join(" "), cands, fi: 0, unit, qty });
      });
    });
    return out;
  }
  const voiceGrams = (it) => { const f = it.cands[it.fi]; return f ? (it.unit === "g" ? it.qty : it.qty * f.serving.g) : 0; };

  function recentFoods() {
    const out = [], seen = new Set();
    const dates = Object.keys(S.col.days).sort().reverse().slice(0, 30);
    for (const d of dates) {
      for (const e of foodsOf(d).reverse()) {
        const key = String(e.name).toLowerCase();
        if (seen.has(key) || !(e.g > 0)) continue;
        seen.add(key);
        out.push({ id: "r:" + d + ":" + e.id, name: e.name, serving: { label: fmt(e.g) + " g", g: e.g }, per100: scaleN(e.n, 100 / e.g), aliases: "", recent: true });
        if (out.length >= 12) return out;
      }
    }
    return out;
  }
  const savedMeals = () => (S.col.config.meals && S.col.config.meals.items) || {};
  function foodRow(f) {
    return `<li class="fopt" data-act="food-pick" data-fid="${esc(f.id)}" role="button" tabindex="0"><div class="nm">${esc(f.name)}<small>${esc(f.serving.label)}${/ g$/.test(f.serving.label) ? "" : " · " + fmt(f.serving.g) + " g"}${f.mine ? " · My food" : ""}</small></div><div class="k">${fmt((f.per100.kcal * f.serving.g) / 100)}<small> kcal</small></div></li>`;
  }
  function foodOptions(sh) {
    const res = searchFoods(sh.query || "");
    if (res) {
      sh.opts = Object.fromEntries(res.map((f) => [f.id, f]));
      const qn = normName(sh.query || ""), sm0 = savedMeals();
      const mealHits = Object.keys(sm0).filter((id) => sm0[id] && Array.isArray(sm0[id].items) && normName(sm0[id].name).includes(qn));
      const mealHtml = mealHits.length ? `<span class="eyebrow">Saved meals</span><ul class="flist">${mealHits.map((id) => { const m = sm0[id], k = m.items.reduce((a, e) => a + (Number(e.n && e.n.kcal) || 0), 0); return `<li class="fopt" data-act="addsaved" data-id="${esc(id)}" role="button" tabindex="0"><div class="nm">${esc(m.name)}<small>${esc(m.items.map((e) => e.name).join(", ").slice(0, 80))}</small></div><div class="k">${fmt(k)}<small> kcal</small></div></li>`; }).join("")}</ul>` : "";
      if (!res.length) return mealHtml || `<p class="empty">No match. Try another word${aiOn() ? ", or let Claude estimate it under Photo or Describe" : ", or add it under Manual"}.</p>`;
      return `${mealHtml}<ul class="flist">${res.map(foodRow).join("")}</ul>`;
    }
    const mine = myFoodList().sort((a, b) => b.t - a.t).slice(0, 8);
    const mineNames = new Set(mine.map((f) => f.name.toLowerCase()));
    const recent = recentFoods().filter((f) => !mineNames.has(f.name.toLowerCase()));
    sh.opts = Object.fromEntries(mine.concat(recent).map((f) => [f.id, f]));
    const sm = savedMeals(), smIds = Object.keys(sm).filter((id) => sm[id] && Array.isArray(sm[id].items));
    let html = "";
    if (smIds.length) {
      html += `<span class="eyebrow">Saved meals</span><ul class="flist">${smIds.map((id) => {
        const m = sm[id], k = m.items.reduce((a, e) => a + (Number(e.n && e.n.kcal) || 0), 0);
        return `<li class="fopt" data-act="addsaved" data-id="${esc(id)}" role="button" tabindex="0"><div class="nm">${esc(m.name)}<small>${esc(m.items.map((e) => e.name).join(", ").slice(0, 80))}</small></div><div class="k">${fmt(k)}<small> kcal</small></div></li>`;
      }).join("")}</ul>`;
    }
    if (mine.length) html += `<span class="eyebrow">My foods</span><ul class="flist">${mine.map(foodRow).join("")}</ul>`;
    if (recent.length) html += `<span class="eyebrow">Recent</span><ul class="flist">${recent.map(foodRow).join("")}</ul>`;
    return html || `<p class="empty">Type to search Indian foods and dishes. Anything Claude estimates for you is saved here too.</p>`;
  }
  const previewN = (n) => `<div class="preview-n"><div><b>${fmt(n.kcal)}</b><span>kcal</span></div><div><b>${fmt(n.p, 1)}</b><span>protein</span></div><div><b>${fmt(n.c, 1)}</b><span>carbs</span></div><div><b>${fmt(n.f, 1)}</b><span>fat</span></div></div>`;
  function pickGrams(sh) {
    const q = num($("#p-qty") && $("#p-qty").value);
    const u = ($("#p-unit") && $("#p-unit").value) || sh.pick.unit;
    const qty = q == null ? sh.pick.qty : q;
    return u === "g" ? qty : qty * sh.pick.f.serving.g;
  }
  function pickPanel(sh) {
    const f = sh.pick.f;
    const sLabel = /^[\d.,]+ g$/.test(f.serving.label) ? null : f.serving.label;
    return `<div class="stack"><h3>${esc(f.name)}</h3>
      <div class="grid2">
        <label class="f" for="p-qty">Amount<input id="p-qty" type="number" inputmode="decimal" min="0" step="${sh.pick.unit === "g" ? 5 : 0.5}" value="${sh.pick.qty}" data-input="pick"></label>
        <label class="f" for="p-unit">Unit<select id="p-unit" data-input="pick">${sLabel ? `<option value="s"${sh.pick.unit === "s" ? " selected" : ""}>${esc(sLabel.replace(/^1 /, ""))} (${fmt(f.serving.g)} g)</option>` : ""}<option value="g"${sh.pick.unit === "g" ? " selected" : ""}>grams</option></select></label>
      </div>
      <div id="p-prev">${previewN(scaleN(f.per100, pickGrams(sh) / 100))}</div>
      <div class="row end"><button class="btn" data-act="pick-back">Back</button>${f.mine ? `<button class="btn" data-act="food-edit" data-id="${esc(f.id.slice(2))}">Edit</button>` : ""}<button class="btn primary" data-act="pick-add">Add to ${mealLabel(sh.meal)}</button></div></div>`;
  }

  function resNums(r) { const n = scaleN(r.n0, r.g / r.g0); return `<b>${fmt(n.kcal)}</b> kcal · ${fmt(n.p, 1)} P · ${fmt(n.c, 1)} C · ${fmt(n.f, 1)} F`; }
  function resTotal(rs) { const t = zeroN(); rs.forEach((r) => addN(t, scaleN(r.n0, r.g / r.g0))); return `Total <b>${fmt(t.kcal)}</b> kcal · ${fmt(t.p)} g protein · ${fmt(t.c)} g carbs · ${fmt(t.f)} g fat`; }
  function resultsEditor(sh) {
    return `${sh.aiNotes ? `<p class="note">${esc(sh.aiNotes)}</p>` : ""}
      <p class="muted">Check the names and weights. Changing a weight rescales that item. Items marked food list use the list's values.</p>
      <ul class="results">${sh.results.map((r, i) => `<li class="res">
        <div class="res-top"><input type="text" data-input="res-name" data-i="${i}" value="${esc(r.name)}" aria-label="Food name"><button class="icon-btn" data-act="res-del" data-i="${i}" aria-label="Remove ${esc(r.name)}">${I.close}</button></div>
        <div class="res-bot"><div class="inp-u"><input type="number" inputmode="numeric" min="0" data-input="res-g" data-i="${i}" value="${r1(r.g)}" aria-label="Grams"><em>g</em></div><span class="res-n" id="res-n-${i}">${resNums(r)}</span>${r.db ? `<span class="chip">food list</span>` : `<span class="chip${r.conf === "low" ? " warn" : ""}">${esc(r.conf)}</span>`}</div>
        ${r.db ? "" : `<label class="chk"><input type="checkbox" data-change="res-save" data-i="${i}"${r.save ? " checked" : ""}> Save to My Foods</label>`}
      </li>`).join("")}</ul>
      <div class="total-bar"><div class="res-n" id="res-total">${resTotal(sh.results)}</div>
        <div class="row end"><button class="btn" data-act="res-back">Start over</button><button class="btn primary" data-act="res-add">Add to ${mealLabel(sh.meal)}</button></div></div>`;
  }

  function foodPrompt(note, grams, nPhotos) {
    const hasPhoto = nPhotos > 0, food = prof().foodNotes;
    return [
      "You are a sports nutritionist who knows Indian home and restaurant food well (IFCT 2017 and USDA values).",
      nPhotos > 1 ? `Estimate the nutrition of the meal in the ${nPhotos} attached photos. They show the same meal from different angles or its separate dishes, so count each item once.`
        : hasPhoto ? "Estimate the nutrition of the food in the attached photo." : "Estimate the nutrition of the food described below.",
      note ? `The person says: """${String(note).slice(0, 1500)}"""` : "",
      grams ? `Total weight of all the food: ${grams} g. Split that weight across the items realistically.` : "No total weight was given. Estimate portions from the photo or description using typical South Indian servings: 1 idli about 45 g, 1 plain dosa about 55 g, 1 hotel masala dosa about 200 g, 1 medu vada about 45 g, 1 katori of sambar, kootu or poriyal about 100 to 150 g, 1 cup cooked rice about 150 g, a full meals plate about 900 g, 1 chapati about 42 g.",
      "Assume South Indian home-style cooking (coconut, coconut or gingelly oil, ghee on dosa and pongal) with normal amounts of oil unless it looks like hotel food, and include the cooking fat in each dish's numbers. Deep-fried items such as vada, bonda and bajji absorb oil, so count it.",
      food ? `What the person eats, in their words: """${food}""" Read ambiguous items accordingly.` : "",
      "List each distinct item separately (for example rice, sambar and poriyal as three items). Name each by its plain everyday name, like \"Dosa\", \"Rice\", \"Chapati\", \"Sambar\" or \"Beans poriyal\", with no sizes or adjectives, so it can be matched to the food list.",
      "Units: p (protein), c (carbs), f (fat), fib (fiber), sug (sugar), sf (saturated fat) in grams; na (sodium), k (potassium), ca (calcium), fe (iron), mg (magnesium), zn (zinc), vc (vitamin C) in mg; b12 and vd (vitamin D) in mcg. Every value is the total for that item's grams, not per 100 g. notes is one short sentence on what you assumed.",
    ].filter(Boolean).join("\n");
  }
  function normalizeItems(out) {
    const arr = Array.isArray(out) ? out : out && Array.isArray(out.items) ? out.items : [];
    return arr.slice(0, 20).map((it) => {
      const g = Math.max(1, num(it && it.grams) || 100);
      const n = {};
      NK.forEach((k) => { n[k] = Math.max(0, num(it && it[k]) || 0); });
      return { name: String((it && it.name) || "Food").slice(0, 80), g0: g, g, n0: n, conf: ["high", "medium", "low"].includes(it && it.confidence) ? it.confidence : "medium", save: true };
    }).filter((r) => r.n0.kcal > 0 || r.n0.p > 0);
  }
  // An estimated item that is already in the food list takes the list's values, so each food has one set of numbers.
  function useListValues(r) {
    const f = dbFood(r.name);
    return f ? Object.assign(r, { name: f.name, n0: scaleN(f.per100, r.g0 / 100), db: true, save: false }) : r;
  }
  async function estimateFood() {
    const sh = S.sheet;
    grabFoodInputs(sh);
    const isPhoto = sh.mode === "photo";
    const blobs = (sh.photos || []).map((p) => p.blob);
    if (isPhoto && !blobs.length) return;
    if (!isPhoto && !String(sh.desc || "").trim()) { sh.error = "Describe what you ate first."; renderSheet(); return; }
    if (!aiOn()) { sh.error = aiError({ code: "no_key" }); renderSheet(); return; }
    sh.busy = true; sh.error = null; sh.ctl = new AbortController();
    renderSheet();
    const prompt = foodPrompt(isPhoto ? sh.note : sh.desc, isPhoto ? num(sh.grams) : null, isPhoto ? blobs.length : 0);
    try {
      const out = await AI.json(prompt, FOOD_SCHEMA, { images: isPhoto ? blobs : [], signal: sh.ctl.signal, effort: "low" });
      if (S.sheet !== sh) return;
      const items = normalizeItems(out).map(useListValues);
      if (!items.length) sh.error = "Claude couldn't find food in that. Try a clearer photo, or describe it.";
      else { sh.results = items; sh.aiNotes = String((out && out.notes) || "").slice(0, 300); }
    } catch (e) {
      if (S.sheet !== sh) return;
      sh.error = aiError(e) || null;
    }
    sh.busy = false; sh.ctl = null;
    renderSheet();
  }

  function addEntries(date, meal, list) {
    const foods = {}, t = Date.now();
    list.forEach((e, i) => { foods[uid() + i] = { meal, name: String(e.name).slice(0, 80), g: r1(e.g), n: roundN(e.n), src: e.src || "db", t: t + i }; });
    patchDay(date, { foods });
    toast(`Added ${list.length} item${list.length > 1 ? "s" : ""} to ${mealLabel(meal)}`);
  }
  // One saved entry per food name: saving the same name again updates it.
  function saveMyFood(name, n, g) {
    if (!(g > 0)) return;
    name = String(name).trim().slice(0, 80);
    const mf = myFoods();
    const id = Object.keys(mf).find((k) => mf[k] && String(mf[k].name).toLowerCase() === name.toLowerCase()) || uid();
    Store.patch("config", "myfoods", { items: { [id]: { name, per100: roundN(scaleN(n, 100 / g)), serving: { label: fmt(g) + " g", g: r1(g) }, t: Date.now() } } });
  }
  function saveMeal(name, mealKey, items) {
    Store.patch("config", "meals", { items: { [uid()]: { name: String(name).trim().slice(0, 60) || mealLabel(mealKey), meal: mealKey, items: items.map((e) => ({ name: e.name, g: e.g, n: roundN(e.n), src: e.src || "db" })), t: Date.now() } } });
  }

  // ----- entry sheet -----
  function sheetEntry(sh) {
    const e = foodsOf(sh.date).find((x) => x.id === sh.id);
    if (!e) return head("Food") + `<p class="empty">This item was removed.</p>`;
    const g = sh.g == null ? e.g : sh.g;
    return `${head("Edit food")}
      <label class="f" for="e-name">Name<input id="e-name" type="text" value="${esc(e.name)}"></label>
      <div class="grid2">
        <label class="f" for="e-g">Weight<div class="inp-u"><input id="e-g" type="number" inputmode="decimal" min="0" value="${r1(g)}" data-input="entry-g"><em>g</em></div></label>
        <label class="f" for="e-meal">Meal<select id="e-meal">${MEALS.map(([k, l]) => `<option value="${k}"${(e.meal || "other") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      </div>
      <div id="e-prev">${previewN(scaleN(e.n, g / e.g))}</div>
      <small>${srcLabel(e.src) || "From the food list"}. Fiber ${fmt((e.n.fib * g) / e.g, 1)} g · sodium ${fmt((e.n.na * g) / e.g)} mg · iron ${fmt((e.n.fe * g) / e.g, 1)} mg</small>
      <div class="spread"><button class="btn danger" data-act="entry-del">${I.trash}Delete</button>
        <div class="row"><button class="btn" data-act="entry-mine">Save to My Foods</button><button class="btn primary" data-act="entry-save">Save</button></div></div>`;
  }

  // ----- cardio sheet -----
  function sheetCardio(sh) {
    const type = sh.ctype || "walk";
    return `${head("Log cardio")}
      <small>${esc(fmtDate(sh.date, { weekday: "long", day: "numeric", month: "short" }))}</small>
      <div class="grid2">
        <label class="f" for="c-type">Activity<select id="c-type">${CARDIO.map(([k, l]) => `<option value="${k}"${k === type ? " selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="f" for="c-min">Time<div class="inp-u"><input id="c-min" type="number" inputmode="decimal" min="0" placeholder="30"><em>min</em></div></label>
        <label class="f" for="c-km">Distance (optional)<div class="inp-u"><input id="c-km" type="number" inputmode="decimal" min="0" step="0.01" placeholder="3.2"><em>km</em></div></label>
        <label class="f" for="c-rpe">Effort<select id="c-rpe"><option value="">–</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}">${i + 1} – ${["very easy", "easy", "easy", "comfortable", "steady", "steady", "hard", "hard", "very hard", "all out"][i]}</option>`).join("")}</select></label>
      </div>
      <label class="f" for="c-note">Note (optional)<input id="c-note" type="text" placeholder="Finished all intervals, shins fine"></label>
      <button class="btn primary wide" data-act="cardio-save">Save</button>`;
  }

  function sheetGuide() { return head("Food guide") + nutritionGuide(); }

  // ----- Hevy sheet -----
  function parseLooseDate(l) {
    const s = String(l).toLowerCase();
    let m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
    if (m) return `${m[3]}-${pad(MONTHS.indexOf(m[1]) + 1)}-${pad(+m[2])}`;
    m = s.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})/);
    if (m) return `${m[3]}-${pad(MONTHS.indexOf(m[2]) + 1)}-${pad(+m[1])}`;
    return null;
  }
  // Reads two layouts with no AI: Hevy's text share ("Set 1: 20 kg x 10") and the text copied from a
  // hevy.com/workout page ("1" / "50kg x 12 reps" under SETS / WEIGHT & REPS headings).
  const HEVY_NOISE = /^(sets?|weight\s*&\s*reps|weight|reps|duration|volume|records?|best\b.*|download|copy link|share|follow(ers|ing)?|workouts|distance|time|rpe|\d+|[\d,.]+\s*(kg|lbs?)|to (follow|view)\b.*|explore more\b.*)$/i;
  const hevyDuration = (s) => { const m = String(s).match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/i); return m && (m[1] || m[2]) ? (+m[1] || 0) * 60 + (+m[2] || 0) : null; };
  function hevySet(l) {
    const w = l.match(/([+-]?\d+(?:[.,]\d+)?)\s*(kg|lbs?)\s*[x×*]\s*(\d+)/i);
    if (w) { const kg = parseFloat(w[1].replace(",", ".")) * (/lb/i.test(w[2]) ? 0.4536 : 1); return { kg: Math.max(0, r1(kg)), reps: +w[3] }; }
    const prefix = l.match(/^(?:set\s+\w{1,3}\s*:?\s*|w\s*:\s*)/i);
    const rest = prefix ? l.slice(prefix[0].length) : l;
    if (prefix || /^\d+\s*reps?$/i.test(l) || /^\d+:\d{2}$/.test(l)) {
      const reps = rest.match(/^(\d+)\s*reps?\b/i), mmss = rest.match(/^(\d+):(\d{2})\b/), secs = rest.match(/^(\d+)\s*s(?:ec)?\b/i);
      if (reps) return { kg: 0, reps: +reps[1] };
      if (mmss) return { sec: +mmss[1] * 60 + +mmss[2] };
      if (secs) return { sec: +secs[1] };
      if (prefix) return { raw: l.slice(0, 40) };
    }
    return null;
  }
  function parseHevy(txt) {
    const all = String(txt).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!all.length) return null;
    const lines = all.filter((l) => !/^@hevy/i.test(l));
    let url = null, durationMin = null, pending = null, cur = null, title = null, date = null;
    const di = lines.findIndex((l) => parseLooseDate(l));
    if (di >= 0) {
      date = parseLooseDate(lines[di]);
      const next = lines[di + 1], after = lines[di + 2];
      // Web page: the title comes right after the date. Text share: the title is the line before it.
      if (next && !hevySet(next) && !HEVY_NOISE.test(next) && after && !hevySet(after) && !/^sets?$/i.test(after)) title = next;
      else if (di > 0) title = lines[di - 1];
    }
    const exercises = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const u = l.match(/https?:\/\/\S*hevy\S*/i);
      if (u) { url = u[0]; continue; }
      if (i === di || l === title) continue;
      if (/^duration$/i.test(l) && hevyDuration(lines[i + 1]) != null) { durationMin = hevyDuration(lines[++i]); continue; }
      const inline = l.match(/^duration[:\s]+(.+)$/i);
      if (inline && hevyDuration(inline[1].trim()) != null) { durationMin = hevyDuration(inline[1].trim()); continue; }
      const set = hevySet(l);
      if (set) {
        if (pending) { cur = { name: pending.slice(0, 80), sets: [] }; exercises.push(cur); pending = null; }
        if (cur) cur.sets.push(set);
      } else if (!HEVY_NOISE.test(l)) pending = l;
    }
    return { title: String(title || lines[0]).slice(0, 80), date, url, durationMin, exercises: exercises.filter((e) => e.sets.length) };
  }
  function sheetHevy(sh) {
    if (!sh.parsed) {
      return `${head("Add a Hevy workout")}
        <p class="muted">Open your Hevy workout link in Chrome, select all the text on the page, copy it, and paste it here. The phone reads it itself, with no AI.</p>
        <textarea id="h-text" rows="9" placeholder="Afternoon workout&#10;Sep 14, 2026, 8:33 AM&#10;Chest Press (Machine)&#10;1&#10;50kg x 12 reps&#10;2&#10;50kg x 12 reps">${esc(sh.text || "")}</textarea>
        ${sh.error ? `<p class="err">${esc(sh.error)}</p>` : ""}
        ${sh.link ? `<a class="btn small" href="${esc(safeUrl(sh.link))}" target="_blank" rel="noopener">Open the workout</a>` : ""}
        ${sh.busy ? `<div class="busy"><span class="spinner"></span><span>Claude is reading the workout…</span></div>` : ""}
        <div class="row end">${aiOn() ? `<button class="btn" data-act="hevy-ai"${sh.busy ? " disabled" : ""}>${I.spark}Read with Claude</button>` : ""}<button class="btn primary" data-act="hevy-parse"${sh.busy ? " disabled" : ""}>Read workout</button></div>`;
    }
    const w = sh.parsed;
    const sets = w.exercises.reduce((s, e) => s + e.sets.length, 0);
    return `${head("Check the workout")}
      <div class="grid3">
        <label class="f" for="h-title">Name<input id="h-title" type="text" value="${esc(w.title || "Workout")}"></label>
        <label class="f" for="h-date">Date<input id="h-date" type="date" value="${esc(w.date || today())}"></label>
        <label class="f" for="h-dur">Duration<div class="inp-u"><input id="h-dur" type="number" min="0" value="${w.durationMin || ""}" placeholder="–"><em>min</em></div></label>
      </div>
      <p class="muted">${w.exercises.length} exercises · ${sets} sets · ${fmt(volumeOf(w.exercises))} kg moved</p>
      <div class="stack">${w.exercises.map((e) => `<div class="ex"><span class="exn">${esc(e.name)}</span><span></span><span class="sets">${e.sets.map(setText).join(", ")}</span></div>`).join("")}</div>
      <div class="row end"><button class="btn" data-act="hevy-back">Back</button><button class="btn primary" data-act="hevy-save">Save workout</button></div>`;
  }
  function normalizeWorkout(j) {
    if (!j || !Array.isArray(j.exercises)) return null;
    const exercises = j.exercises.slice(0, 40).map((e) => ({
      name: String((e && e.name) || "Exercise").slice(0, 80),
      sets: (Array.isArray(e && e.sets) ? e.sets : []).slice(0, 30).map((s) => {
        const o = { kg: Math.max(0, r1(num(s && s.kg) || 0)) };
        if (num(s && s.reps) > 0) o.reps = r0(num(s.reps));
        if (num(s && s.sec) > 0) o.sec = r0(num(s.sec));
        return o;
      }).filter((s) => s.reps != null || s.sec != null),
    })).filter((e) => e.sets.length);
    return { title: String(j.title || "Workout").slice(0, 80), date: /^\d{4}-\d{2}-\d{2}$/.test(j.date || "") ? j.date : null, durationMin: num(j.durationMin) || null, url: j.url || null, exercises };
  }

  // ----- edit saved food / meal -----
  function sheetEditFood(sh) {
    const f = myFoods()[sh.id];
    if (!f) return head("Edit food") + `<p class="empty">This food was removed.</p>`;
    const n = f.per100 || zeroN(), sg = f.serving && f.serving.g || 100;
    const fld = (id, l, v, u, step) => `<label class="f" for="${id}">${l}<div class="inp-u"><input id="${id}" type="number" inputmode="decimal" min="0" step="${step || 0.1}" value="${r1(v)}"><em>${u}</em></div></label>`;
    return `${head("Edit food")}
      <label class="f" for="ef-name">Name<input id="ef-name" type="text" maxlength="80" value="${esc(f.name)}"></label>
      <p class="muted">Nutrition per 100 g${f.serving && !/^[\d.,]+ g$/.test(f.serving.label) ? ` · serving: ${esc(f.serving.label)}` : ""}</p>
      <div class="grid3">${fld("ef-kcal", "Calories", n.kcal, "kcal", 1)}${fld("ef-p", "Protein", n.p, "g")}${fld("ef-c", "Carbs", n.c, "g")}${fld("ef-f", "Fat", n.f, "g")}${fld("ef-fib", "Fiber", n.fib, "g")}${fld("ef-g", "Serving", sg, "g", 1)}</div>
      <div class="row end"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="editfood-save">Save changes</button></div>`;
  }
  function emResults(sh) {
    const res = sh.q ? searchFoods(sh.q) : null;
    sh.opts = res ? Object.fromEntries(res.map((f) => [f.id, f])) : {};
    if (!res) return "";
    return res.length ? `<ul class="flist">${res.slice(0, 6).map((f) => `<li class="fopt" data-act="em-add" data-fid="${esc(f.id)}" role="button" tabindex="0"><div class="nm">${esc(f.name)}<small>${esc(f.serving.label)}</small></div><div class="k">${fmt((f.per100.kcal * f.serving.g) / 100)}<small> kcal</small></div></li>`).join("")}</ul>` : `<p class="empty">No match.</p>`;
  }
  function sheetEditMeal(sh) {
    const m = sh.meal;
    const k = m.items.reduce((a, e) => a + (Number(e.n && e.n.kcal) || 0), 0), pr = m.items.reduce((a, e) => a + (Number(e.n && e.n.p) || 0), 0);
    return `${head("Edit meal")}
      <label class="f" for="em-name">Name<input id="em-name" type="text" maxlength="60" data-input="em-name" value="${esc(m.name)}"></label>
      ${m.items.map((e, i) => `<div class="res-bot"><span>${esc(e.name)}</span><div class="inp-u"><input type="number" inputmode="decimal" min="0" data-input="em-g" data-i="${i}" value="${r1(e.g)}" aria-label="Grams of ${esc(e.name)}"><em>g</em></div><button class="icon-btn" data-act="em-del" data-i="${i}" aria-label="Remove ${esc(e.name)}">${I.close}</button></div>`).join("")}
      <input id="em-q" type="search" data-input="em-search" placeholder="Search a food to add…" value="${esc(sh.q || "")}" aria-label="Search food to add" autocomplete="off">
      <div id="em-results">${emResults(sh)}</div>
      <div id="em-sum"><small>${fmt(k)} kcal · ${fmt(pr, 1)} g protein</small></div>
      <div class="row end"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="editmeal-save">Save changes</button></div>`;
  }
  function openDishEdit(id) {
    const f = myFoods()[id];
    if (!f) return;
    if (!f.dish) { openSheet({ type: "editfood", id }); return; }
    const ings = f.dish.ings.map((i) => {
      let per100 = i.per100;
      if (!per100) { const r = searchFoods(i.name); per100 = r && r[0] ? r[0].per100 : zeroN(); }
      return { name: i.name, amt: i.amt, unit: i.unit || "g", per100 };
    });
    openSheet({ type: "food", mode: "dish", meal: guessMeal(), date: S.ui.date, dish: { name: f.name, servings: String(f.dish.servings), cooked: String(f.dish.cooked), ings, q: "", editId: id } });
  }
  // ----- save-meal sheet -----
  function sheetSaveMeal(sh) {
    const items = foodsOf(sh.date).filter((e) => (e.meal || "other") === sh.meal);
    const k = items.reduce((a, e) => a + e.n.kcal, 0);
    return `${head("Save as a meal")}
      <p class="muted">${items.length} item${items.length === 1 ? "" : "s"}, ${fmt(k)} kcal: ${esc(items.map((e) => e.name).join(", "))}. Saved meals sit at the top of food search, ready to add in one tap.</p>
      <label class="f" for="sm-name">Name<input id="sm-name" type="text" maxlength="60" value="${esc("My " + mealLabel(sh.meal).toLowerCase())}"></label>
      <div class="row end"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="savemeal">Save meal</button></div>`;
  }

  // ----- settings sheet -----
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, "");
  function sheetSettings(sh) {
    const p = prof(), t = targets(), o = p.override || {};
    const sel = (id, opts, val, extra) => `<select id="${id}"${extra || ""}>${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(val) ? " selected" : ""}>${l}</option>`).join("")}</select>`;
    const sm = savedMeals(), smIds = Object.keys(sm).filter((id) => sm[id] && Array.isArray(sm[id].items));
    if (typeof window.qrcode !== "function") loadQr();
    return `${head("Settings")}
      <h3>Profile and targets</h3>
      <div class="grid2">
        <label class="f" for="s-name">Name<input id="s-name" type="text" value="${esc(p.name || "")}" placeholder="Optional"></label>
        <label class="f" for="s-age">Age<input id="s-age" type="number" min="14" max="90" value="${p.age == null ? "" : p.age}"></label>
        <label class="f" for="s-h">Height<div class="inp-u"><input id="s-h" type="number" step="0.5" min="120" max="230" value="${p.heightCm == null ? "" : p.heightCm}" placeholder="e.g. 175"><em>cm</em></div></label>
        <label class="f" for="s-w">Weight now<div class="inp-u"><input id="s-w" type="number" step="0.1" min="30" max="250" value="${p.weightKg == null ? "" : p.weightKg}" placeholder="e.g. 78"><em>kg</em></div></label>
        <label class="f" for="s-sex">Sex${sel("s-sex", [["male", "Male"], ["female", "Female"]], p.sex)}</label>
        <label class="f" for="s-act">Activity${sel("s-act", [[1.375, "Light: desk job, 3 workouts"], [1.55, "Moderate: desk job, 5–6 workouts"], [1.65, "High: active job or 6 workouts + runs"], [1.725, "Very high: physical job + training"]], p.activity)}</label>
        <label class="f" for="s-def">Deficit${sel("s-def", [[10, "Gentle, 10%"], [15, "Steady, 15%"], [20, "Standard, 20%"], [25, "Aggressive, 25%"]], p.deficit)}</label>
        <label class="f" for="s-pmax">Protein ceiling<div class="inp-u"><input id="s-pmax" type="number" min="60" max="250" value="${p.proteinMax || 120}"><em>g</em></div></label>
        <label class="f" for="s-steps">Daily step goal<input id="s-steps" type="number" inputmode="numeric" min="1000" max="40000" step="500" value="${p.stepGoal || 6000}"></label>
      </div>
      <p class="note">${t.estimated ? "Add height and weight to calculate your targets." : `Resting burn about ${fmt(t.bmr)} kcal, maintenance about ${fmt(t.tdee)} kcal. Target: <b>${fmt(t.kcal)} kcal</b>, ${fmt(t.p)} g protein, ${fmt(t.c)} g carbs, ${fmt(t.f)} g fat. ${num(o.kcal) ? "Calories stay at your number below until you change it." : "Calories follow your 7-day average weight once you weigh in daily."}`}</p>
      <p class="muted">To set your own numbers, fill these in. Leave them blank to use the calculated targets.</p>
      <div class="grid2">
        <label class="f" for="o-kcal">Calories<div class="inp-u"><input id="o-kcal" type="number" min="0" value="${o.kcal || ""}" placeholder="${t.estimated ? "" : fmt(t.kcal)}"><em>kcal</em></div></label>
        <label class="f" for="o-p">Protein<div class="inp-u"><input id="o-p" type="number" min="0" value="${o.p || ""}"><em>g</em></div></label>
        <label class="f" for="o-c">Carbs<div class="inp-u"><input id="o-c" type="number" min="0" value="${o.c || ""}"><em>g</em></div></label>
        <label class="f" for="o-f">Fat<div class="inp-u"><input id="o-f" type="number" min="0" value="${o.f || ""}"><em>g</em></div></label>
      </div>

      <h3>Goals</h3>
      <div class="grid3">
        <label class="f" for="s-goal">Weight<div class="inp-u"><input id="s-goal" type="number" step="0.1" min="30" max="250" value="${p.goalKg == null ? "" : p.goalKg}" placeholder="–"><em>kg</em></div></label>
        <label class="f" for="s-gbf">Body fat<div class="inp-u"><input id="s-gbf" type="number" step="0.5" min="3" max="50" value="${p.goalBf == null ? "" : p.goalBf}" placeholder="–"><em>%</em></div></label>
        <label class="f span-n" for="s-gbelly">Belly<div class="inp-u"><input id="s-gbelly" type="number" step="0.5" min="15" max="70" value="${p.goalBelly == null ? "" : p.goalBelly}" placeholder="–"><em>in</em></div></label>
      </div>
      <label class="f" for="s-gtext">What you're working towards<textarea id="s-gtext" rows="2" maxlength="300" placeholder="e.g. Lose fat, keep my strength, run a 5K">${esc(p.goalText || "")}</textarea></label>
      <p class="muted">Each goal is optional. Weight shows how far you have to go and draws a goal line on the weight chart; body fat and belly appear in your check-in history.</p>

      <h3>Notes for Claude</h3>
      <label class="f" for="s-food">Food: what you eat and don't<textarea id="s-food" rows="2" maxlength="300" placeholder="e.g. Pescatarian, no peanuts">${esc(p.foodNotes || "")}</textarea></label>
      <label class="f" for="s-train">Training<textarea id="s-train" rows="2" maxlength="300" placeholder="e.g. Lifting three days a week, new to running">${esc(p.trainNotes || "")}</textarea></label>
      <p class="muted">Photo estimates and the weekly review read these, with your goals.${Supa.on() ? "" : " Like everything else, they stay on this phone."}</p>
      <div class="row end"><button class="btn primary" data-act="saveprofile">Save profile and goals</button></div>

${CL ? "" : `      <hr class="sep">
      <h3>Cloud sync</h3>
      ${supaSection(sh)}

      <hr class="sep">
      <h3>Claude estimates</h3>
      <p class="muted">Food search is instant and works offline. Claude only runs when you use Photo or Describe for something new, and each item it estimates is saved to My foods for next time. It uses your own Anthropic API key, billed to your Anthropic account.</p>
      ${S.meta.apiKey ? `<p class="note">A key ending in <b>${esc(String(S.meta.apiKey).slice(-4))}</b> is saved on this phone.</p>` : ""}
      <div class="row"><input id="s-key" type="password" autocomplete="off" spellcheck="false" placeholder="${S.meta.apiKey ? "Paste a new key to replace it" : "Paste your API key (sk-ant-…)"}" aria-label="Anthropic API key" style="flex:1"><button class="btn small primary" data-act="savekey">Save key</button></div>
      ${S.meta.apiKey ? `<div class="row"><button class="btn small" data-act="checkkey"${sh.keyBusy ? " disabled" : ""}>Test the key</button><button class="btn small danger" data-act="removekey">Remove key</button></div>` : ""}
      ${sh.keyBusy ? `<div class="busy"><span class="spinner"></span><span>Checking with Anthropic…</span></div>` : ""}
      ${sh.keyMsg ? `<p class="${sh.keyOk ? "note" : "err"}">${esc(sh.keyMsg)}</p>` : ""}
      <small>Estimates use Claude Haiku 5.5, the fastest and cheapest Claude model, at roughly a tenth of a US cent per photo. The key stays on this phone and is sent only to Anthropic. Set a monthly spend limit in the Anthropic console.</small>

`}
      <hr class="sep">
      <h3>Food database</h3>
      <p class="muted">Built in: South Indian tiffin, rice, curries, chutneys, snacks and sweets, common North Indian and chicken dishes, fruit and juices, nuts and seeds, fast food, air fryer dishes, and plant and yeast protein powders. Dishes are per 100 g as eaten (cooked weight), worked out from standard home recipes with IFCT 2017 and USDA ingredient values. Raw chicken, paneer, soya chunks and oats are per 100 g as bought. When Claude estimates something already in the list, it uses the list's values; anything new is saved to My foods.</p>
      ${myFoodList().length ? `<h3>My foods and dishes</h3><ul class="items">${myFoodList().sort((a, b) => b.t - a.t).map((f) => `<li class="item" style="cursor:default"><div class="nm">${esc(f.name)}<small>${esc(f.serving.label)} · ${fmt((f.per100.kcal * f.serving.g) / 100)} kcal${myFoods()[f.id.slice(2)].dish ? " · dish" : ""}</small></div><button class="btn small" data-act="editmine" data-id="${esc(f.id.slice(2))}">Edit</button><button class="icon-btn" data-act="delmine" data-id="${esc(f.id.slice(2))}" aria-label="Delete ${esc(f.name)}">${I.trash}</button></li>`).join("")}</ul>` : ""}
      ${smIds.length ? `<h3>Saved meals</h3><ul class="items">${smIds.map((id) => { const m = sm[id], k = m.items.reduce((a, e) => a + (Number(e.n && e.n.kcal) || 0), 0); return `<li class="item" style="cursor:default"><div class="nm">${esc(m.name)}<small>${m.items.length} item${m.items.length === 1 ? "" : "s"} · ${fmt(k)} kcal</small></div><button class="btn small" data-act="editsaved" data-id="${esc(id)}">Edit</button><button class="icon-btn" data-act="delsaved" data-id="${esc(id)}" aria-label="Delete ${esc(m.name)}">${I.trash}</button></li>`; }).join("")}</ul>` : ""}

      <hr class="sep">
      <h3>Install it on your phone</h3>
      <div class="phone">${qrSvg(appUrl())}
        <ol class="plain">
          <li>Scan the code with your phone camera, or open the link below in Chrome on the phone.</li>
          <li>In Chrome tap ⋮, then <b>Install app</b> or <b>Add to Home screen</b>. It opens full screen and works offline.</li>
          <li>Each phone or browser keeps its own log. To move it, download a backup here and restore it there.</li>
        </ol>
      </div>
      <div class="row"><input id="s-link" type="text" readonly value="${esc(appUrl())}" aria-label="Link to Beach Body" style="flex:1"><button class="btn small" data-act="copylink">Copy link</button></div>

      ${S.accessOn ? `<hr class="sep">
      <h3>Privacy</h3>
      <p class="muted">Beach Body asks for your passcode the first time it opens on a device. ${Supa.on() ? "Your API key never leaves this phone, and your log goes only to your own cloud copy" : "Your log and API key never leave this phone"}, so anyone else who opens the link only gets an empty app of their own.</p>
      <div class="row"><button class="btn small" data-act="lockdevice">Lock this device</button></div>` : ""}

      <hr class="sep">
      <h3>Your data</h3>
      ${CL ? `<p class="muted">Saved to your Claude account, so it follows you across devices and your coach can read it. Photos too. Backups still work if you want a copy.${S.meta.lastBackup ? " Last backup: " + esc(fmtDate(S.meta.lastBackup, { day: "numeric", month: "short", year: "numeric" })) + "." : ""}</p>` : `<p class="muted">Everything, photos included, is stored on this device${S.persisted ? " and protected from automatic clean-up" : ""}. ${[Supa.on() ? "Cloud sync keeps a second copy in your own Supabase database." : "", syncCfg() ? "Coach sync is on, so a copy also goes to your private repo." : ""].filter(Boolean).join(" ") || "Nothing is uploaded anywhere."} Download a backup every week or two, and always before clearing Chrome's data or changing phones. ${S.meta.lastBackup ? "Last backup: " + esc(fmtDate(S.meta.lastBackup, { day: "numeric", month: "short", year: "numeric" })) + "." : "No backup yet."}</p>`}
      ${sh.importData ? `<p class="note warn">Restore ${esc(sh.importInfo)}? Entries with the same date are replaced.</p><div class="row"><button class="btn" data-act="import-cancel">Cancel</button><button class="btn primary" data-act="import-go"${sh.importBusy ? " disabled" : ""}>Restore</button></div>`
        : `<div class="row"><button class="btn small" data-act="export">Download backup</button><label class="btn small" for="s-import">Restore a backup</label><input id="s-import" class="vh" type="file" accept="application/json,.json" data-file="import"></div>`}
${CL ? "" : `      <hr class="sep">
      <h3>Coach sync (optional)</h3>
      <p class="muted">Sends a copy of your log, workouts, check-ins and progress photos to a <b>private</b> GitHub repo of yours, so your coach can read it without you sending backups. It updates when you open the app, at most every 3 hours. The token stays on this phone only.</p>
      ${syncCfg() ? `<p class="note">${S.meta.syncErr ? "<b>Last attempt failed.</b> " + esc(S.meta.syncErr) : S.meta.syncLast ? "Last sent " + esc(new Date(S.meta.syncLast).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })) + " to <b>" + esc(syncCfg().repo) + "</b>." : "Saved for <b>" + esc(syncCfg().repo) + "</b>. Not sent yet."}</p>` : `<ol class="muted">
        <li>On github.com create a <b>private</b> repo, for example <b>beach-body-data</b>.</li>
        <li>Settings, Developer settings, Fine-grained tokens: make one for that repo only, with Contents set to read and write.</li>
        <li>Paste the repo name and token here.</li></ol>`}
      <div class="row"><input id="s-syncrepo" type="text" autocomplete="off" spellcheck="false" placeholder="owner/repo" value="${esc((S.meta.sync && S.meta.sync.repo) || "")}" aria-label="Private GitHub repo" style="flex:1"></div>
      <div class="row"><input id="s-synctok" type="password" autocomplete="off" spellcheck="false" placeholder="${syncCfg() ? "Paste a new token to replace it" : "Fine-grained token (github_pat_…)"}" aria-label="GitHub token" style="flex:1"><button class="btn small primary" data-act="syncsave">Save</button></div>
      ${sh.syncMsg ? `<p class="note ${sh.syncOk ? "" : "warn"}">${esc(sh.syncMsg)}</p>` : ""}
      ${syncCfg() ? `<div class="row"><button class="btn small" data-act="syncnow"${sh.syncBusy ? " disabled" : ""}>${sh.syncBusy ? "Sending…" : "Send now"}</button><button class="btn small danger" data-act="syncoff">Turn off</button></div>` : ""}
`}
      <small class="muted">App version ${APP_VERSION}</small>`;
  }

  function supaSection(sh) {
    const msg = sh.supaMsg ? `<p class="${sh.supaOk ? "note" : "err"}">${esc(sh.supaMsg)}</p>` : "";
    if (!Supa.on()) {
      return `<p class="muted">Keep a copy of your log, photos included, in your own Supabase database. Claude reads it there for your weekly analysis, and can change your targets for you; changes arrive here the next time the app opens.</p>
        ${msg}
        <div class="row"><button class="btn primary" data-act="supaon"${sh.supaBusy ? " disabled" : ""}>Turn on sync</button></div>
        <p class="muted">Already syncing on another phone? Paste its sync key here instead.</p>
        <div class="row"><input id="s-supakey" type="password" autocomplete="off" spellcheck="false" placeholder="Sync key (bbs_…)" aria-label="Sync key from your other phone" style="flex:1"><button class="btn small" data-act="supalink"${sh.supaBusy ? " disabled" : ""}>Link</button></div>`;
    }
    const n = Supa.pending(), at = S.meta.supaAt;
    const when = at ? new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
    const status = Supa.busy ? "Syncing now…" : Supa.err ? "" : at ? `Synced ${when}.${n ? ` ${n} change${n === 1 ? "" : "s"} waiting.` : ""}` : "Not synced yet.";
    return `${status ? `<p class="note">Sync is on. ${esc(status)}</p>` : ""}
      ${Supa.err ? `<p class="err">${esc(Supa.err)}</p>` : ""}
      ${msg}
      <div class="row"><button class="btn small" data-act="supanow"${Supa.busy ? " disabled" : ""}>Sync now</button><button class="btn small" data-act="supacopy">Copy sync key</button><button class="btn small danger" data-act="supaoff">Stop syncing here</button></div>
      <small>The sync key works like a password for your cloud copy. Paste it only into Beach Body on your own phones. Stopping here keeps the cloud copy.</small>`;
  }
  async function supaAction(sh, fn, okMsg) {
    sh.supaBusy = true; sh.supaMsg = null; renderSheet();
    try { await fn(); sh.supaOk = !Supa.err; sh.supaMsg = Supa.err ? null : okMsg; }
    catch (e) {
      sh.supaOk = false;
      sh.supaMsg = e && e.code === "42501" ? "Sync is already set up from another phone. Copy the sync key there (Settings, Cloud sync) and paste it here."
        : e && e.code === "22023" ? "That isn't a sync key. Copy it again from your other phone."
        : e instanceof TypeError ? "Couldn't reach the cloud. Check your connection and try again." : "Couldn't turn on sync: " + ((e && e.message) || "unknown error");
    }
    sh.supaBusy = false;
    if (S.sheet === sh) renderSheet();
    scheduleRender();
  }

  // The QR library loads only when settings opens.
  let qrLoading = false;
  function loadQr() {
    if (qrLoading) return;
    qrLoading = true;
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
    s.onload = () => { if (S.sheet && S.sheet.type === "settings") renderSheet(); };
    s.onerror = () => { qrLoading = false; };
    document.head.appendChild(s);
  }
  // Black-on-white so every phone camera can read it, whatever the theme.
  function qrSvg(text) {
    if (typeof window.qrcode !== "function") return "";
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(text);
      qr.make();
      const n = qr.getModuleCount(), q = 4, size = n + q * 2;
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q},${r + q}h1v1h-1z`;
      return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code that opens Beach Body" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${d}" fill="#000000"/></svg>`;
    } catch (e) { return ""; }
  }

  // ---------- images ----------
  async function compressImage(file, maxDim, quality) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", quality));
      if (!blob) throw new Error("encode failed");
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  const blobToBase64 = (b) => blobToDataURL(b).then((u) => String(u).slice(String(u).indexOf(",") + 1));

  const photoCap = () => 4;
  async function addFoodPhotos(files) {
    const sh = S.sheet;
    if (!sh || sh.type !== "food") return;
    grabFoodInputs(sh);
    sh.photos = sh.photos || [];
    const list = Array.from(files || []).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || ""));
    if (!list.length) { toast("That file isn't a photo."); return; }
    const cap = photoCap();
    for (const f of list) {
      if (sh.photos.length >= cap) { toast(`Up to ${cap} photos per meal`); break; }
      let blob;
      try { blob = await compressImage(f, 1400, 0.86); } catch (e) { blob = f; }
      if (S.sheet !== sh) return;
      sh.photos.push({ blob, url: URL.createObjectURL(blob) });
    }
    sh.mode = "photo"; sh.results = null; sh.pick = null; sh.error = null;
    renderSheet();
  }
  function onFoodPhoto(input) { const files = Array.from(input.files || []); input.value = ""; addFoodPhotos(files); }

  async function onProgressPhoto(input) {
    const f = input.files && input.files[0];
    input.value = "";
    if (!f) return;
    const pose = input.dataset.pose, d = S.ui.bodyDate;
    const old = S.col.measures[d] && S.col.measures[d].photos && S.col.measures[d].photos[pose];
    try {
      const blob = await compressImage(f, 1600, 0.86).catch(() => f);
      const id = await Photos.save(blob);
      const ok = await Store.patch("measures", d, { date: d, photos: { [pose]: id } });
      if (ok && old) Photos.remove(old);
      toast("Photo saved on this phone");
    } catch (e) { saveError(e); }
  }

  // ---------- coach sync: optional, sends a copy of your log to YOUR private GitHub repo so the coach can read it ----------
  const syncCfg = () => { const c = S.meta.sync; return c && /^[\w.-]+\/[\w.-]+$/.test(c.repo || "") && c.token ? c : null; };
  const b64utf8 = (str) => {
    const b = new TextEncoder().encode(str); let bin = "";
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  async function ghPut(cfg, path, b64, message) {
    const url = `https://api.github.com/repos/${cfg.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
    const headers = { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    for (let attempt = 0; attempt < 2; attempt++) {
      let sha;
      const g = await fetch(url, { headers, cache: "no-store" });
      if (g.status === 401) throw new Error("The token was refused. Check it hasn't expired.");
      if (g.status === 200) sha = (await g.json()).sha;
      else if (g.status !== 404) throw new Error("GitHub answered " + g.status + " while checking " + path);
      const r = await fetch(url, { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, headers), body: JSON.stringify({ message, content: b64, sha }) });
      if (r.ok) return true;
      if (r.status === 409 || r.status === 422) continue;
      if (r.status === 403 || r.status === 404) throw new Error("No write access to " + cfg.repo + ". The token needs Contents: read and write on that repo.");
      throw new Error("GitHub answered " + r.status + " while saving " + path);
    }
    throw new Error("GitHub kept refusing " + path + ". Try again in a minute.");
  }
  let syncing = false;
  async function syncNow(manual) {
    const cfg = syncCfg();
    if (!cfg || syncing || Store.mode !== "device") return;
    syncing = true;
    if (manual && S.sheet && S.sheet.type === "settings") { S.sheet.syncBusy = true; S.sheet.syncMsg = null; renderSheet(); }
    try {
      const done = Object.assign({}, S.meta.syncedPhotos || {}), photoFiles = {};
      if (cfg.photos !== false) {
        for (const m of Object.values(S.col.measures)) {
          for (const pose of POSES) {
            const v = m && m.photos && m.photos[pose];
            if (!v || String(v).startsWith("data:")) continue;
            const path = `photos/${m.date}-${pose}.jpg`;
            photoFiles[v] = path;
            if (done[v]) continue;
            const b = await Photos.blob(v);
            if (!b) continue;
            await ghPut(cfg, path, await blobToBase64(b), `Photo ${m.date} ${pose}`);
            done[v] = path;
          }
        }
        await Store.setMeta("syncedPhotos", done);
      }
      const body = JSON.stringify({ app: "beach-body", v: 2, exported: new Date().toISOString(), data: S.col, photoFiles });
      await ghPut(cfg, "data.json", b64utf8(body), "Sync " + new Date().toISOString().slice(0, 16));
      await Store.setMeta("syncLast", Date.now());
      await Store.setMeta("syncErr", null);
      if (manual) toast("Sent to your coach");
    } catch (e) {
      console.warn("sync failed", e);
      const msg = e && e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : "Couldn't reach GitHub. It will try again next time you open the app.";
      await Store.setMeta("syncErr", msg);
      if (manual) toast(msg, 5000);
    } finally {
      syncing = false;
      if (S.sheet && S.sheet.type === "settings") { S.sheet.syncBusy = false; renderSheet(); }
    }
  }
  // At most every 3 hours, when the app opens or comes back to the front.
  function autoSync() {
    if (!syncCfg() || document.hidden) return;
    if (Date.now() - (S.meta.syncLast || 0) > 3 * 3600 * 1000) syncNow(false);
  }

  // ---------- backup ----------
  async function exportBackup() {
    toast("Preparing backup…", 20000);
    try {
      const photos = {};
      for (const m of Object.values(S.col.measures)) {
        for (const pose of POSES) {
          const v = m && m.photos && m.photos[pose];
          if (v && !String(v).startsWith("data:") && !photos[v]) { const b = await Photos.blob(v); if (b) photos[v] = await blobToDataURL(b); }
        }
      }
      const body = JSON.stringify({ app: "beach-body", v: 2, exported: new Date().toISOString(), data: S.col, photos });
      const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = `beach-body-backup-${today()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      await Store.setMeta("lastBackup", today());
      toast("Backup downloaded");
      if (S.sheet && S.sheet.type === "settings") renderSheet();
    } catch (e) { console.warn(e); toast("Couldn't make the backup. Try again."); }
  }
  async function onImport(input) {
    const f = input.files && input.files[0];
    input.value = "";
    if (!f || !S.sheet) return;
    try {
      const j = JSON.parse(await f.text());
      const data = (j && j.data) || j;
      if (!data || typeof data !== "object" || !data.days) throw new Error("bad");
      S.sheet.importData = data;
      S.sheet.importPhotos = (j && j.photos) || {};
      const count = (o, one, many) => { const n = Object.keys(o || {}).length; return `${n} ${n === 1 ? one : many}`; };
      S.sheet.importInfo = `${count(data.days, "day", "days")}, ${count(data.workouts, "workout", "workouts")} and ${count(data.measures, "check-in", "check-ins")}`;
      renderSheet();
    } catch (e) { toast("That file isn't a Beach Body backup."); }
  }
  async function restoreBackup() {
    const sh = S.sheet, data = sh.importData, photos = sh.importPhotos || {}, okId = /^[A-Za-z0-9_.~:@+-]{1,120}$/;
    sh.importBusy = true; renderSheet();
    let n = 0;
    for (const c of Object.keys(S.col)) {
      for (const id of Object.keys(data[c] || {})) {
        let doc = data[c][id];
        if (!okId.test(id) || !isObj(doc)) continue;
        if (c === "measures" && isObj(doc.photos)) {
          const ph = {};
          for (const pose of POSES) {
            const v = doc.photos[pose], src = v && (String(v).startsWith("data:") ? v : photos[v]);
            if (src) { try { ph[pose] = await Photos.save(await (await fetch(src)).blob()); } catch (e) { /* skip unreadable photo */ } }
          }
          doc = Object.assign({}, doc, { photos: ph });
        }
        await Store.put(c, id, doc);
        n++;
      }
    }
    closeSheet();
    toast(`Restored ${n} records`);
  }

  // ---------- review ----------
  function reviewPrompt() {
    const t = targets(), p = prof(), end = today(), st = exerciseStats();
    const rows = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(end, -i), tot = totalsOf(d), dd = day(d);
      rows.push({
        date: d, weekday: DOW_SHORT[dow(d)], gymDone: gymDone(d),
        gymLogged: workoutsOn(d).map((w) => w.title), liftPRs: workoutsOn(d).flatMap((w) => Object.keys(st.prs[w.id] || {}).map((k) => st.byKey.get(k).name)), cardio: cardioOf(d).map((c) => `${c.type} ${c.min || "?"} min${c.km ? " " + c.km + " km" : ""}`),
        foodLogged: foodsOf(d).length > 0, kcal: r0(tot.kcal), protein: r0(tot.p), carbs: r0(tot.c), fat: r0(tot.f), fiber: r0(tot.fib), sodiumMg: r0(tot.na),
        weightKg: dd.weight == null ? null : dd.weight, steps: dd.steps == null ? null : dd.steps, sleepH: dd.sleep == null ? null : dd.sleep, skincareDone: !!(dd.checks && dd.checks.skin),
      });
    }
    // Everything about the person comes from their own Settings on this phone; nothing personal is in the code.
    const said = (label, s) => (s ? `${label}, in their words: """${s}"""` : "");
    const about = [
      `${p.age ? p.age + "-year-old " : ""}${p.sex === "female" ? "woman" : "man"}. Lifting comes from Hevy and cardio is logged separately. Weeks start on Sunday.`,
      said("Their goal", p.goalText), said("Training", p.trainNotes), said("Food", p.foodNotes),
      `They can manage about ${p.proteinMax || 120} g protein a day at most.`,
    ].filter(Boolean).join("\n");
    const goals = [p.goalKg ? `weight ${p.goalKg} kg` : "", p.goalBf ? `body fat ${p.goalBf}%` : "", p.goalBelly ? `belly ${p.goalBelly} in` : ""].filter(Boolean).join(", ");
    return `You are a direct, encouraging strength and nutrition coach. Write a weekly check-in addressed to the person as "you".
About them:
${about}
Daily targets: ${t.kcal} kcal, ${t.p} g protein, ${t.c} g carbs, ${t.f} g fat, 35 g fiber. Step goal ${stepGoal()}. Height ${p.heightCm || "unknown"} cm. Goals: ${goals || "none set"}.
Weight trend: ${rateCheck().short}.
Last 7 days as JSON: ${JSON.stringify(rows)}
Days with foodLogged false were not tracked, so don't count them as zero intake.
Write plain text with no markdown, headings or bold. Exactly five lines, each starting with "• ": what went well, the biggest gap, one food fix naming specific Indian foods, one training or running note, and one concrete change for next week with a number. Under 140 words.`;
  }
  async function runReview() {
    if (!aiOn()) { openSheet({ type: "settings" }); return; }
    const r = (S.ui.review = { busy: true, text: "", err: null, ctl: new AbortController() });
    render();
    try { r.text = await AI.write(reviewPrompt(), { signal: r.ctl.signal, effort: "low" }); }
    catch (e) { r.err = aiError(e) || null; }
    r.busy = false; r.ctl = null;
    render();
  }

  // ---------- toast & confirm ----------
  let toastTimer = null;
  function toast(msg, ms = 2600) {
    const t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function armed(el) {
    if (el.dataset.armed) return true;
    el.dataset.armed = "1";
    const html = el.innerHTML;
    el.textContent = "Tap again to confirm";
    setTimeout(() => { if (el.isConnected && el.dataset.armed) { delete el.dataset.armed; el.innerHTML = html; } }, 3500);
    return false;
  }

  // ---------- actions ----------
  function remember() { try { localStorage.setItem("beachbody.ui", JSON.stringify({ tab: S.ui.tab, trainSub: S.ui.trainSub })); } catch (e) { /* ignore */ } }
  const val = (id) => { const el = $("#" + id); return el ? el.value : ""; };

  const ACT = {
    tab(el) { S.ui.tab = el.dataset.tab; if (el.dataset.sub) S.ui.trainSub = el.dataset.sub; remember(); render(); window.scrollTo(0, 0); },
    day(el) { const n = +el.dataset.n; S.ui.date = n === 0 ? today() : addDays(S.ui.date, n); render(); },
    settings() { openSheet({ type: "settings" }); },
    close() { closeSheet(); },
    addfood(el) {
      openSheet({ type: "food", meal: el.dataset.meal || guessMeal(), mode: el.dataset.mode || "search", date: S.ui.date });
      if (!el.dataset.mode) setTimeout(() => { const q = $("#f-q"); if (q && window.matchMedia("(hover: hover)").matches) q.focus(); }, 30);
      if (el.dataset.mode === "voice") voiceListen(S.sheet); // still inside the tap, which the browser needs for the mic
    },
    "voice-mic"() { const sh = S.sheet; if (sh.listening) voiceStop(sh); else { grabFoodInputs(sh); voiceListen(sh); } },
    "v-del"(el) { const sh = S.sheet; sh.vitems.splice(+el.dataset.i, 1); $("#v-items").innerHTML = voiceList(sh); },
    "voice-add"() {
      const sh = S.sheet, byMeal = {};
      (sh.vitems || []).forEach((it) => {
        const f = it.cands[it.fi], g = voiceGrams(it);
        if (f && g > 0) (byMeal[it.meal] = byMeal[it.meal] || []).push({ name: f.name, g, n: scaleN(f.per100, g / 100), src: f.mine ? "mine" : "db" });
      });
      const meals = Object.keys(byMeal), n = meals.reduce((a, k) => a + byMeal[k].length, 0);
      if (!n) { toast("Nothing to add yet"); return; }
      meals.forEach((k) => addEntries(sh.date, k, byMeal[k]));
      closeSheet();
      if (meals.length > 1) toast(`Added ${n} items to ${meals.map(mealLabel).join(" and ")}`);
    },
    "savemeal-open"(el) { openSheet({ type: "savemeal", meal: el.dataset.meal, date: S.ui.date }); },
    savemeal() {
      const sh = S.sheet, items = foodsOf(sh.date).filter((e) => (e.meal || "other") === sh.meal);
      if (!items.length) { closeSheet(); return; }
      saveMeal(val("sm-name"), sh.meal, items);
      closeSheet();
      toast("Meal saved. Find it at the top of food search.");
    },
    addsaved(el) {
      const m = savedMeals()[el.dataset.id], sh = S.sheet;
      if (!m || !sh) return;
      addEntries(sh.date, sh.meal, m.items.map((e) => ({ name: e.name, g: e.g, n: e.n, src: e.src })));
      closeSheet();
    },
    delsaved(el) { if (!armed(el)) return; Store.patch("config", "meals", { items: { [el.dataset.id]: null } }).then(() => renderSheet()); },
    async syncsave() {
      const sh = S.sheet, repo = val("s-syncrepo").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, ""), tok = val("s-synctok").trim();
      const cur = S.meta.sync || {};
      const token = tok || cur.token;
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { sh.syncMsg = "Enter the repo as owner/repo, for example manivannan-sudha/beach-body-data."; sh.syncOk = false; renderSheet(); return; }
      if (!token || !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) { sh.syncMsg = "That doesn't look like a GitHub token. Fine-grained ones start with github_pat_."; sh.syncOk = false; renderSheet(); return; }
      await Store.setMeta("sync", { repo, token, photos: true });
      await Store.setMeta("syncErr", null);
      sh.syncMsg = "Saved. Sending your first copy…"; sh.syncOk = true; renderSheet();
      await syncNow(true);
      if (S.sheet) { S.sheet.syncMsg = S.meta.syncErr ? null : "Sent. Your coach can read it now."; S.sheet.syncOk = true; if (S.sheet.type === "settings") renderSheet(); }
    },
    syncnow() { syncNow(true); },
    async syncoff(el) {
      if (!armed(el)) return;
      await Store.setMeta("sync", null); await Store.setMeta("syncErr", null); await Store.setMeta("syncLast", null); await Store.setMeta("syncedPhotos", null);
      S.sheet.syncMsg = "Coach sync is off. The token was removed from this phone."; S.sheet.syncOk = true;
      renderSheet();
    },
    async savekey() {
      const k = val("s-key").trim(), sh = S.sheet;
      if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) { sh.keyMsg = "That doesn't look like an Anthropic API key. It starts with sk-ant-."; sh.keyOk = false; renderSheet(); return; }
      await Store.setMeta("apiKey", k);
      sh.keyMsg = "Key saved on this phone. Tap Test the key to check it."; sh.keyOk = true;
      renderSheet(); scheduleRender();
    },
    async removekey(el) {
      if (!armed(el)) return;
      await Store.setMeta("apiKey", null);
      AI.client = null;
      S.sheet.keyMsg = "Key removed from this phone."; S.sheet.keyOk = true;
      renderSheet(); scheduleRender();
    },
    async checkkey() {
      const sh = S.sheet;
      sh.keyBusy = true; sh.keyMsg = null; renderSheet();
      try {
        const out = await AI.json("Reply with ok set to true.", { type: "object", additionalProperties: false, required: ["ok"], properties: { ok: { type: "boolean" } } }, { effort: "low" });
        sh.keyOk = !!(out && out.ok); sh.keyMsg = sh.keyOk ? "The key works." : "The key answered, but not as expected. Try again.";
      } catch (e) { sh.keyOk = false; sh.keyMsg = aiError(e) || "Stopped."; }
      sh.keyBusy = false;
      if (S.sheet === sh) renderSheet();
    },
    lockdevice(el) { if (!armed(el)) return; lsSet(ACCESS_KEY, null); location.reload(); },
    supaon() { const sh = S.sheet; supaAction(sh, () => Supa.enable(), null); },
    supalink() {
      const sh = S.sheet, k = val("s-supakey").trim();
      if (!/^bbs_[0-9a-f]{64}$/.test(k)) { sh.supaOk = false; sh.supaMsg = "That isn't a sync key. It starts with bbs_. Copy it again from your other phone."; renderSheet(); return; }
      supaAction(sh, () => Supa.enable(k), "Linked. Your log from the cloud is on this phone now.");
    },
    supanow() { const sh = S.sheet; supaAction(sh, () => Supa.run({ fromSheet: true }), null); },
    supacopy() {
      const k = S.meta.supaKey || "";
      const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(k) : Promise.reject(new Error("no clipboard"));
      p.then(() => toast("Sync key copied"), () => toast("Couldn't copy. Allow clipboard access and try again."));
    },
    async supaoff(el) {
      if (!armed(el)) return;
      await Supa.disable();
      S.sheet.supaOk = true; S.sheet.supaMsg = "Sync is off on this phone. The cloud copy is still there.";
      renderSheet(); scheduleRender();
    },
    "food-meal"(el) {
      const sh = S.sheet;
      sh.meal = el.dataset.meal;
      if (sh.mode === "voice" && sh.vtext) { grabFoodInputs(sh); sh.vitems = voiceItems(sh.vtext, sh.meal); }
      renderSheet();
    },
    "food-mode"(el) { voiceStop(S.sheet); S.sheet.mode = el.dataset.mode; S.sheet.error = null; renderSheet(); if (el.dataset.mode === "search") setTimeout(() => { const q = $("#f-q"); if (q) q.focus(); }, 30); },
    "food-estimate"() { estimateFood(); },
    "food-unphoto"(el) {
      const sh = S.sheet, p = sh.photos && sh.photos.splice(+el.dataset.i, 1)[0];
      if (p) URL.revokeObjectURL(p.url);
      grabFoodInputs(sh); renderSheet();
    },
    copylink() {
      const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(appUrl()) : Promise.reject(new Error("no clipboard"));
      p.then(() => toast("Link copied"), () => { const el = $("#s-link"); if (el) { el.focus(); el.select(); } toast("Link selected. Press Ctrl+C to copy."); });
    },
    "food-stop"() { if (S.sheet && S.sheet.ctl) S.sheet.ctl.abort(); },
    "food-pick"(el) {
      const f = S.sheet.opts && S.sheet.opts[el.dataset.fid];
      if (!f) return;
      const servingIsGrams = /^[\d.,]+ g$/.test(f.serving.label);
      S.sheet.pick = { f, qty: servingIsGrams ? r1(f.serving.g) : 1, unit: servingIsGrams ? "g" : "s" };
      renderSheet();
      setTimeout(() => { const q = $("#p-qty"); if (q) q.select(); }, 30);
    },
    "dish-add"(el) {
      const f = S.sheet.opts && S.sheet.opts[el.dataset.fid], d = S.sheet.dish;
      if (!f || !d) return;
      d.ings.push({ name: f.name, per100: f.per100, amt: 100, unit: "g" }); d.q = "";
      renderSheet();
    },
    "dish-addmeal"(el) {
      const m = savedMeals()[el.dataset.id], d = S.sheet.dish;
      if (!m || !d) return;
      m.items.forEach((e) => { const g = Number(e.g) > 0 ? Number(e.g) : 100; d.ings.push({ name: e.name, per100: scaleN(e.n, 100 / g), amt: r1(g), unit: "g" }); });
      renderSheet();
    },
    editmine(el) { openDishEdit(el.dataset.id); },
    "food-edit"(el) { openDishEdit(el.dataset.id); },
    delmine(el) { if (!armed(el)) return; Store.patch("config", "myfoods", { items: { [el.dataset.id]: null } }).then(() => renderSheet()); },
    editsaved(el) {
      const m = savedMeals()[el.dataset.id];
      if (!m) return;
      openSheet({ type: "editmeal", id: el.dataset.id, meal: { name: m.name, meal: m.meal, items: m.items.map((e) => ({ name: e.name, g: Number(e.g) > 0 ? Number(e.g) : 100, g0: Number(e.g) > 0 ? Number(e.g) : 100, n: e.n, src: e.src })) } });
    },
    "em-add"(el) {
      const f = S.sheet.opts && S.sheet.opts[el.dataset.fid];
      if (!f) return;
      const g = Number(f.serving && f.serving.g) > 0 ? Number(f.serving.g) : 100;
      S.sheet.meal.items.push({ name: f.name, g, g0: g, n: roundN(scaleN(f.per100, g / 100)), src: f.mine ? "mine" : "db" });
      S.sheet.q = "";
      renderSheet();
    },
    "em-del"(el) { S.sheet.meal.items.splice(+el.dataset.i, 1); renderSheet(); },
    "editmeal-save"() {
      const sh = S.sheet, m = sh.meal;
      if (!m.items.length) { toast("A meal needs at least one item"); return; }
      const old = savedMeals()[sh.id] || {};
      Store.patch("config", "meals", { items: { [sh.id]: { name: (m.name || "").trim().slice(0, 60) || old.name || "Meal", meal: m.meal, items: m.items.map((e) => ({ name: e.name, g: r1(e.g), n: roundN(scaleN(e.n, e.g0 > 0 ? e.g / e.g0 : 1)), src: e.src || "db" })), t: old.t || Date.now() } } });
      closeSheet(); toast("Meal updated");
    },
    "editfood-save"() {
      const sh = S.sheet, f = myFoods()[sh.id];
      if (!f) { closeSheet(); return; }
      const name = val("ef-name").trim().slice(0, 80) || f.name, g = num(val("ef-g")) || (f.serving && f.serving.g) || 100;
      const n = Object.assign({}, f.per100, { kcal: num(val("ef-kcal")) || 0, p: num(val("ef-p")) || 0, c: num(val("ef-c")) || 0, f: num(val("ef-f")) || 0, fib: num(val("ef-fib")) || 0 });
      const grams = f.serving && /^[\d.,]+ g$/.test(f.serving.label);
      Store.patch("config", "myfoods", { items: { [sh.id]: Object.assign({}, f, { name, per100: roundN(n), serving: { label: grams ? fmt(g) + " g" : f.serving.label, g: r1(g) } }) } });
      closeSheet(); toast("Food updated");
    },
    "dish-del"(el) { S.sheet.dish.ings.splice(+el.dataset.i, 1); renderSheet(); },
    "dish-save"(el) {
      const d = S.sheet.dish;
      if (!d.name.trim()) { toast("Name the dish"); return; }
      if (!d.ings.some((i) => dishG(i) > 0)) { toast("Add ingredients with amounts"); return; }
      const { c, sg } = saveDish(d);
      if (el.dataset.add) addEntries(S.sheet.date, S.sheet.meal, [{ name: d.name.trim(), g: sg, n: c.per, src: "mine" }]);
      else toast("Saved to My Foods");
      closeSheet();
    },
    "pick-back"() { S.sheet.pick = null; renderSheet(); },
    "pick-add"() {
      const sh = S.sheet, g = pickGrams(sh), f = sh.pick.f;
      if (!(g > 0)) { toast("Enter an amount"); return; }
      addEntries(sh.date, sh.meal, [{ name: f.name, g, n: scaleN(f.per100, g / 100), src: f.mine ? "mine" : f.recent ? "recent" : "db" }]);
      closeSheet();
    },
    "manual-add"() {
      const sh = S.sheet, n = zeroN();
      const name = val("mn-name").trim() || "Food";
      const g = num(val("mn-g")) || 100;
      n.kcal = num(val("mn-kcal")) || 0; n.p = num(val("mn-p")) || 0; n.c = num(val("mn-c")) || 0; n.f = num(val("mn-f")) || 0; n.fib = num(val("mn-fib")) || 0;
      if (!n.kcal && !n.p && !n.c && !n.f) { toast("Enter calories or macros first"); return; }
      if (!n.kcal) n.kcal = n.p * 4 + n.c * 4 + n.f * 9;
      addEntries(sh.date, sh.meal, [{ name, g, n, src: "manual" }]);
      if ($("#mn-save") && $("#mn-save").checked) saveMyFood(name, n, g);
      closeSheet();
    },
    "res-del"(el) { const sh = S.sheet; sh.results.splice(+el.dataset.i, 1); if (!sh.results.length) sh.results = null; renderSheet(); },
    "res-back"() { S.sheet.results = null; renderSheet(); },
    "res-add"() {
      const sh = S.sheet;
      const list = sh.results.filter((r) => r.g > 0).map((r) => ({ name: r.name.trim() || "Food", g: r.g, n: scaleN(r.n0, r.g / r.g0), src: r.db ? "db" : "ai" }));
      if (!list.length) { toast("Every item has 0 g"); return; }
      addEntries(sh.date, sh.meal, list);
      sh.results.filter((r) => r.save && !r.db && r.g > 0).forEach((r) => saveMyFood(r.name.trim() || "Food", scaleN(r.n0, r.g / r.g0), r.g));
      closeSheet();
    },
    entry(el) { openSheet({ type: "entry", id: el.dataset.id, date: S.ui.date }); },
    "entry-save"() {
      const sh = S.sheet, e = foodsOf(sh.date).find((x) => x.id === sh.id);
      if (!e) { closeSheet(); return; }
      const g = num(val("e-g")) || e.g;
      patchDay(sh.date, { foods: { [sh.id]: { meal: val("e-meal") || e.meal, name: val("e-name").trim() || e.name, g: r1(g), n: roundN(scaleN(e.n, g / e.g)), src: e.src || "db", t: e.t || Date.now() } } });
      closeSheet();
    },
    "entry-del"(el) { if (!armed(el)) return; const sh = S.sheet; patchDay(sh.date, { foods: { [sh.id]: null } }); closeSheet(); toast("Removed"); },
    "entry-mine"() {
      const sh = S.sheet, e = foodsOf(sh.date).find((x) => x.id === sh.id);
      if (!e) return;
      const g = num(val("e-g")) || e.g;
      saveMyFood(val("e-name").trim() || e.name, scaleN(e.n, g / e.g), g);
      toast("Saved to My Foods");
    },
    copymeal(el) {
      const d = S.ui.date, k = el.dataset.meal;
      const y = foodsOf(addDays(d, -1)).filter((e) => e.meal === k);
      if (y.length) addEntries(d, k, y.map((e) => ({ name: e.name, g: e.g, n: e.n, src: e.src })));
    },
    water(el) { const d = S.ui.date; patchDay(d, { water: Math.max(0, (day(d).water || 0) + +el.dataset.n) }); },
    check(el) { const d = S.ui.date, k = el.dataset.k; patchDay(d, { checks: { [k]: !(day(d).checks && day(d).checks[k]) } }); },
    cardio(el) { openSheet({ type: "cardio", date: el.dataset.date || S.ui.date, ctype: el.dataset.type || null }); },
    "cardio-save"() {
      const sh = S.sheet, type = val("c-type");
      const min = num(val("c-min")), km = num(val("c-km"));
      if (!min && !km) { toast("Enter the time or distance"); return; }
      patchDay(sh.date, { cardio: { [uid()]: { type, min, km, rpe: num(val("c-rpe")), note: val("c-note").trim().slice(0, 140), t: Date.now() } } });
      closeSheet();
      toast(`${cardioLabel(type)} saved`);
    },
    delcardio(el) { if (!armed(el)) return; patchDay(el.dataset.date, { cardio: { [el.dataset.id]: null } }); },
    guide() { openSheet({ type: "guide" }); },
    trainsub(el) { S.ui.trainSub = el.dataset.sub; remember(); render(); },
    trainweek(el) { const n = +el.dataset.n; S.ui.trainWeek = n === 0 ? 0 : S.ui.trainWeek + n; render(); },
    gotoday(el) { S.ui.date = el.dataset.date; S.ui.tab = "today"; remember(); render(); window.scrollTo(0, 0); },
    bodydate(el) { S.ui.bodyDate = el.dataset.date; render(); },
    hevy() { openSheet({ type: "hevy" }); },
    "hevy-parse"() {
      const sh = S.sheet;
      sh.text = val("h-text");
      const w = parseHevy(sh.text);
      const link = (sh.text.match(/https?:\/\/(?:www\.)?hevy\.com\/(?:workout|user)\/[\w-]+/i) || [])[0];
      if (!w || !w.exercises.length) {
        sh.link = link || null;
        const profile = (link && /\/user\//i.test(link)) || /^\d+\s+sets?\s+\S/im.test(sh.text);
        sh.error = profile ? "That's your Hevy profile. It only lists exercises from your latest workout, without weights or reps. Open the workout itself, then copy that page."
          : link ? "A link on its own can't be read: Hevy only shows the sets on its own page. Open the workout below, select all the text on the page, copy it, and paste it here."
          : "No sets found in that text. Paste the whole workout page, with lines like \"50kg x 12 reps\".";
        renderSheet(); return;
      }
      sh.parsed = w; sh.error = null; sh.link = null; renderSheet();
    },
    async "hevy-ai"() {
      const sh = S.sheet;
      sh.text = val("h-text");
      if (!sh.text.trim()) { sh.error = "Paste the workout first."; renderSheet(); return; }
      if (!aiOn()) { sh.error = aiError({ code: "no_key" }); renderSheet(); return; }
      sh.busy = true; sh.error = null; sh.ctl = new AbortController(); renderSheet();
      try {
        const j = await AI.json(`Extract this gym workout log. Weights in kg (convert lb by multiplying by 0.4536); use 0 kg for bodyweight sets. A timed set has its seconds in sec and 0 reps; a rep set has 0 sec. Date as YYYY-MM-DD, or an empty string if the text has none. durationMin is 0 when unknown. Skip warm-up notes that are not sets.\n\nWorkout text:\n"""${sh.text.slice(0, 20000)}"""`, WORKOUT_SCHEMA, { effort: "low", signal: sh.ctl.signal });
        if (S.sheet !== sh) return;
        const w = normalizeWorkout(j);
        if (!w || !w.exercises.length) sh.error = "Claude couldn't find any sets in that text.";
        else sh.parsed = w;
      } catch (e) {
        if (S.sheet !== sh) return;
        sh.error = aiError(e) || null;
      }
      sh.busy = false; sh.ctl = null; renderSheet();
    },
    "hevy-back"() { S.sheet.parsed = null; renderSheet(); },
    "hevy-save"() {
      const w = S.sheet.parsed;
      const date = val("h-date") || today();
      const hid = w.url && (w.url.match(/workout\/([A-Za-z0-9_-]+)/) || [])[1];
      const doc = { date, title: val("h-title").trim() || w.title || "Workout", durationMin: num(val("h-dur")), exercises: w.exercises, volumeKg: r0(volumeOf(w.exercises)), url: w.url || null, src: "hevy-text", t: Date.now() };
      // Same Hevy link, or same day and same volume: treat it as the same workout and update it.
      const id = hid ? "hevy-" + hid : `w-${date}-${doc.volumeKg}`;
      const existed = !!S.col.workouts[id];
      Store.put("workouts", id, doc);
      const nPr = Object.keys(exerciseStats().prs[id] || {}).length;
      closeSheet();
      toast(`${existed ? "Workout updated" : "Workout saved"}${nPr ? ` · ${nPr} new PR${nPr === 1 ? "" : "s"}` : ""}`);
    },
    delwo(el) { if (!armed(el)) return; Store.del("workouts", el.dataset.id); },
    lift(el) { openSheet({ type: "lift", key: el.dataset.k }); },
    savemeasure() {
      const d = val("m-date") || S.ui.bodyDate || today();
      const patch = { date: d };
      MEAS.forEach((f) => { patch[f.k] = num(val("m-" + f.k)); });
      // No body fat typed: save the tape estimate, marked so the next edit recalculates it.
      const est = patch.bf == null ? navyBodyFat(patch.belly, patch.neck) : null;
      patch.bfEst = est == null ? null : true;
      if (est != null) patch.bf = est;
      Store.patch("measures", d, patch);
      toast("Check-in saved");
    },
    cmppose(el) { S.ui.cmpPose = el.dataset.pose; render(); },
    saveprofile() {
      const p = {
        name: val("s-name").trim().slice(0, 40), age: num(val("s-age")), heightCm: num(val("s-h")), weightKg: num(val("s-w")),
        goalKg: num(val("s-goal")), goalBf: num(val("s-gbf")), goalBelly: num(val("s-gbelly")),
        goalText: val("s-gtext").trim().slice(0, 300), foodNotes: val("s-food").trim().slice(0, 300), trainNotes: val("s-train").trim().slice(0, 300),
        sex: val("s-sex") || "male", activity: num(val("s-act")) || 1.55, deficit: num(val("s-def")) || 20, proteinMax: num(val("s-pmax")) || 120,
        stepGoal: num(val("s-steps")) || 6000,
        override: { kcal: num(val("o-kcal")), p: num(val("o-p")), c: num(val("o-c")), f: num(val("o-f")) },
      };
      Store.put("config", "profile", p);
      closeSheet();
      toast("Profile and goals saved");
    },
    export() { exportBackup(); },
    "import-cancel"() { S.sheet.importData = null; renderSheet(); },
    "import-go"() { if (!S.sheet.importBusy) restoreBackup(); },
    review() { runReview(); },
    "review-stop"() { if (S.ui.review && S.ui.review.ctl) S.ui.review.ctl.abort(); },
  };

  const INP = {
    meas() {
      const est = navyBodyFat(num(val("m-belly")), num(val("m-neck"))), bf = $("#m-bf"), note = $("#m-bf-note");
      if (bf) bf.placeholder = est == null ? "–" : "about " + fmt(est, 1);
      if (note) note.textContent = bfNote(est);
    },
    "em-search"(el) { S.sheet.q = el.value; const b = $("#em-results"); if (b) b.innerHTML = emResults(S.sheet); },
    "em-name"(el) { S.sheet.meal.name = el.value; },
    "em-g"(el) { const e = S.sheet.meal.items[+el.dataset.i]; e.g = num(el.value) || 0; const b = $("#em-sum"); if (b) { const it = S.sheet.meal.items, k = it.reduce((a, x) => a + (Number(x.n && x.n.kcal) || 0) * (x.g0 > 0 ? x.g / x.g0 : 1), 0), pr = it.reduce((a, x) => a + (Number(x.n && x.n.p) || 0) * (x.g0 > 0 ? x.g / x.g0 : 1), 0); b.innerHTML = `<small>${fmt(k)} kcal · ${fmt(pr, 1)} g protein</small>`; } },
    "dish-search"(el) {
      const d = S.sheet.dish; d.q = el.value;
      const res = searchFoods(d.q || ""); S.sheet.opts = res ? Object.fromEntries(res.map((f) => [f.id, f])) : {};
      const box = $("#d-results");
      if (box) box.innerHTML = res ? (res.length ? `<ul class="flist">${res.slice(0, 6).map((f) => `<li class="fopt" data-act="dish-add" data-fid="${esc(f.id)}" role="button" tabindex="0"><div class="nm">${esc(f.name)}</div><div class="k">${fmt(f.per100.kcal)}<small> /100g</small></div></li>`).join("")}</ul>` : `<p class="empty">No match.</p>`) : "";
    },
    "dish-field"(el) { S.sheet.dish[el.dataset.k] = el.value; const b = $("#d-sum"); if (b) b.innerHTML = dishSummary(S.sheet.dish); },
    "dish-ing"(el) { S.sheet.dish.ings[+el.dataset.i].amt = num(el.value) || 0; const b = $("#d-sum"); if (b) b.innerHTML = dishSummary(S.sheet.dish); },
    "dish-unit"(el) { S.sheet.dish.ings[+el.dataset.i].unit = el.value; const b = $("#d-sum"); if (b) b.innerHTML = dishSummary(S.sheet.dish); },
    "food-search"(el) { S.sheet.query = el.value; const box = $("#f-results"); if (box) box.innerHTML = foodOptions(S.sheet); },
    "voice-text"(el) { S.sheet.vtext = el.value; voiceReparse(S.sheet); },
    "v-food"(el) { const it = S.sheet.vitems[+el.dataset.i]; it.fi = +el.value; $("#v-items").innerHTML = voiceList(S.sheet); },
    "v-qty"(el) {
      const sh = S.sheet, i = +el.dataset.i;
      sh.vitems[i].qty = num(el.value) || 0;
      // Only the totals change, so the box being typed in keeps focus.
      const n = $("#v-n" + i), add = $('[data-act="voice-add"]'), tmp = document.createElement("div");
      if (n) n.textContent = voiceRowN(sh.vitems[i]);
      tmp.innerHTML = voiceList(sh);
      const fresh = tmp.querySelector('[data-act="voice-add"]');
      if (add && fresh) { add.innerHTML = fresh.innerHTML; add.disabled = fresh.disabled; }
    },
    "v-unit"(el) {
      const it = S.sheet.vitems[+el.dataset.i], f = it.cands[it.fi];
      if (el.value !== it.unit && f) { it.qty = el.value === "g" ? r0(it.qty * f.serving.g) : r1(it.qty / f.serving.g); it.unit = el.value; }
      $("#v-items").innerHTML = voiceList(S.sheet);
    },
    "v-meal"(el) { S.sheet.vitems[+el.dataset.i].meal = el.value; },
    pick(el) {
      const sh = S.sheet, unitEl = $("#p-unit"), qEl = $("#p-qty");
      if (el === unitEl && unitEl.value !== sh.pick.unit) {
        const q = num(qEl.value) || 0, sg = sh.pick.f.serving.g;
        qEl.value = unitEl.value === "g" ? r0(q * sg) : r1(q / sg);
        qEl.step = unitEl.value === "g" ? 5 : 0.5;
        sh.pick.unit = unitEl.value;
      }
      sh.pick.qty = num(qEl.value) || 0;
      $("#p-prev").innerHTML = previewN(scaleN(sh.pick.f.per100, pickGrams(sh) / 100));
    },
    "res-name"(el) { S.sheet.results[+el.dataset.i].name = el.value; },
    "res-g"(el) {
      const r = S.sheet.results[+el.dataset.i];
      r.g = Math.max(0, num(el.value) || 0);
      $("#res-n-" + el.dataset.i).innerHTML = resNums(r);
      $("#res-total").innerHTML = resTotal(S.sheet.results);
    },
    "entry-g"(el) {
      const sh = S.sheet, e = foodsOf(sh.date).find((x) => x.id === sh.id);
      if (!e) return;
      sh.g = Math.max(0, num(el.value) || 0);
      $("#e-prev").innerHTML = previewN(scaleN(e.n, sh.g / e.g));
    },
  };
  const CHG = {
    "res-save"(el) { S.sheet.results[+el.dataset.i].save = el.checked; },
    mdate(el) { S.ui.bodyDate = /^\d{4}-\d{2}-\d{2}$/.test(el.value) ? el.value : today(); render(); },
    cmpa(el) { S.ui.cmpA = el.value; render(); },
    cmpb(el) { S.ui.cmpB = el.value; render(); },
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const fn = ACT[el.dataset.act];
    if (!fn) return;
    if (el.tagName !== "SUMMARY") e.preventDefault();
    fn(el, e);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.sheet) { closeSheet(); return; }
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.matches("[data-field]")) {
      const d = el.dataset.date || S.ui.date, k = el.dataset.field;
      let v = num(el.value);
      if (v != null && v < 0) return;
      if (v != null && k === "steps") v = r0(v);
      patchDay(d, { [k]: v });
    } else if (el.matches("[data-file]")) {
      const kind = el.dataset.file;
      if (kind === "foodphoto") onFoodPhoto(el);
      else if (kind === "photo") onProgressPhoto(el);
      else if (kind === "import") onImport(el);
    } else if (el.matches("[data-change]")) {
      const fn = CHG[el.dataset.change];
      if (fn) fn(el);
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.matches && el.matches("[data-input]")) { const fn = INP[el.dataset.input]; if (fn) fn(el); }
  });
  // Photos from the clipboard or dragged in from the desktop.
  const foodSheetTakesPhotos = () => S.sheet && S.sheet.type === "food" && !S.sheet.results && !S.sheet.pick && !S.sheet.busy;
  document.addEventListener("paste", (e) => {
    const files = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((f) => /^image\//.test(f.type));
    if (!files.length) return;
    if (foodSheetTakesPhotos()) { e.preventDefault(); addFoodPhotos(files); }
    else if (!S.sheet && S.ui.tab === "today") { e.preventDefault(); openSheet({ type: "food", meal: guessMeal(), mode: "photo", date: S.ui.date }); addFoodPhotos(files); }
  });
  document.addEventListener("dragover", (e) => {
    if (!foodSheetTakesPhotos()) return;
    e.preventDefault();
    const zone = e.target.closest && e.target.closest("[data-drop]");
    $$("[data-drop]").forEach((d) => d.classList.toggle("over", d === zone));
  });
  document.addEventListener("dragleave", (e) => { const z = e.target.closest && e.target.closest("[data-drop]"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("over"); });
  document.addEventListener("drop", (e) => {
    if (!foodSheetTakesPhotos()) return;
    e.preventDefault();
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) addFoodPhotos(files);
  });
  let resizeT = null, lastW = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { const w = ($("#view") && $("#view").clientWidth) || 0; if (Math.abs(w - lastW) > 24 && (S.ui.tab === "body" || S.ui.tab === "trends")) { lastW = w; scheduleRender(); } }, 200);
  });

  // ---------- passcode lock ----------
  // access.json holds a salt and a PBKDF2-SHA256 hash of the passcode, never the passcode itself.
  // It keeps other people out of the app; the log and API key only ever live on each device anyway.
  const ACCESS_KEY = "beachbody.access";
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  const toB64 = (u8) => btoa(String.fromCharCode.apply(null, Array.from(u8)));
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function loadAccess() {
    try {
      const r = await fetch("access.json", { cache: "no-store" });
      if (r.status === 404) return { open: true };
      if (!r.ok) throw new Error("HTTP " + r.status);
      const a = await r.json();
      return a && a.hash && a.salt && a.iter ? a : { open: true };
    } catch (e) { return { offline: true }; }
  }
  async function passHash(pass, a) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.trim()), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromB64(a.salt), iterations: a.iter, hash: "SHA-256" }, key, 256);
    return toB64(new Uint8Array(bits));
  }
  function showLock(a) {
    document.body.classList.add("locked");
    const box = $("#lock");
    box.hidden = false;
    box.innerHTML = `<form class="lock-card" id="lock-form" novalidate>
      <div class="brand"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 12V5.5"/><path d="M12 3v1M21 12h-1M12 21v-1M3 12h1"/></svg>Beach Body</div>
      <div class="rope" aria-hidden="true"></div>
      <p class="muted">${a.offline ? "Connect to the internet once to unlock Beach Body on this device." : "This is a private app. Enter the passcode to open it on this device."}</p>
      ${a.offline ? "" : `<label class="vh" for="lock-pass">Passcode</label>
      <input id="lock-pass" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" placeholder="Passcode">
      <button class="btn primary wide" type="submit" id="lock-go">Unlock</button>`}
      <p class="err" id="lock-err" role="alert" hidden></p>
    </form>`;
    $("#lock-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = $("#lock-pass"), btn = $("#lock-go"), err = $("#lock-err");
      if (!input || !input.value.trim()) return;
      btn.disabled = true; btn.textContent = "Checking…"; err.hidden = true;
      let ok = false;
      try { ok = (await passHash(input.value, a)) === a.hash; } catch (e2) { ok = false; }
      if (ok) {
        lsSet(ACCESS_KEY, a.hash);
        box.hidden = true; box.innerHTML = "";
        document.body.classList.remove("locked");
        start();
      } else {
        btn.disabled = false; btn.textContent = "Unlock";
        err.textContent = "That passcode isn't right."; err.hidden = false;
        input.select();
      }
    });
    const inp = $("#lock-pass");
    if (inp) setTimeout(() => inp.focus(), 50);
  }

  // ---------- boot ----------
  let started = false;
  function start() {
    if (started) return;
    started = true;
    render();
    lastW = ($("#view") && $("#view").clientWidth) || 0;
    Store.init().then(dropCopiedCheckin).then(() => { loadCoach(); autoSync(); Supa.run(); });
    // Pull Claude's changes when the app comes back to the front; push anything unsent when it goes to the back.
    let shownAt = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { if (Supa.pending()) Supa.run({ keepalive: true }); return; }
      loadCoach(); autoSync();
      if (Date.now() - shownAt > 30000) { shownAt = Date.now(); Supa.run(); }
    });
    window.addEventListener("online", () => Supa.run());
  }
  // Earlier versions copied one check-in onto every device that opened the app (marked by the "firstCheckin"
  // meta key). On a device where nothing else was ever logged, that copy isn't anyone's data: remove it, once.
  // A device with its own logs keeps it, since there it's the real first check-in.
  async function dropCopiedCheckin() {
    const d = S.meta.firstCheckin;
    if (Store.mode !== "device" || !d) return;
    const own = Object.values(S.col.days).some((x) => x && Object.keys(x).some((k) => k !== "date"))
      || Object.keys(S.col.workouts).length > 0
      || Object.keys(S.col.measures).some((k) => k !== d)
      || !!S.col.config.profile;
    const m = S.col.measures[d];
    if (!own && m && !(m.photos && Object.keys(m.photos).length)) await Store.del("measures", d);
    await Store.setMeta("firstCheckin", null);
  }
  async function boot() {
    try {
      const u = JSON.parse(localStorage.getItem("beachbody.ui") || "{}");
      if (["today", "train", "body", "trends"].includes(u.tab)) S.ui.tab = u.tab;
      if (u.trainSub) S.ui.trainSub = u.trainSub;
    } catch (e) { /* ignore */ }
    const h = (location.hash || "").slice(1);
    if (["today", "train", "body", "trends"].includes(h)) S.ui.tab = h;
    if (!CL && "serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("sw.js").catch((e) => console.warn("offline support unavailable", e));
      // A new version took over: reload once so the screen runs it, but never in the middle of adding something.
      const hadController = !!navigator.serviceWorker.controller;
      let pending = false;
      const reloadIfIdle = () => {
        const a = document.activeElement;
        if (!pending || S.sheet || document.hidden || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
        location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) { pending = true; reloadIfIdle(); } });
      document.addEventListener("visibilitychange", reloadIfIdle);
      document.addEventListener("focusout", () => setTimeout(reloadIfIdle, 300));
      updateWhenIdle = reloadIfIdle;
    }
    if (CL) { start(); return; }
    const a = await loadAccess();
    const saved = lsGet(ACCESS_KEY);
    S.accessOn = !!a.hash || (!!a.offline && !!saved);
    // Offline with a device that was unlocked before: let it in; the passcode is checked again once online.
    if (a.open || (a.hash && saved === a.hash) || (a.offline && saved)) start();
    else showLock(a);
  }
  boot();
})();
