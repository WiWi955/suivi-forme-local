/* Suivi Forme (version locale) — « serveur » dans le navigateur.
 *
 * Même rôle que app/main.py dans la version NAS, mais sans serveur : toutes les données sont dans le
 * localStorage du téléphone (une seule clé JSON). api(path, opts) répond comme l'API FastAPI, donc
 * l'interface (app.js) n'a presque pas changé.
 *
 * Pourquoi localStorage et pas un fichier JSON : une page web n'a pas le droit d'écrire où elle veut
 * dans les fichiers du téléphone. Le fichier JSON sert de sauvegarde (Réglages → Exporter / Importer).
 */
"use strict";

const STORE_KEY = "suivi-forme-v1";
const DEFAULT_TARGETS = { meals: 6, sleep: 7, kcal: 1800, pullups: 50, steps: 6000 };
const SLOTS = ["midi", "soir"];

// ---------- stockage ----------
function emptyDb() {
  return {
    version: 1,
    weights: {},   // date -> kg
    sleep: {},     // date -> {hours, bedtime, waketime}
    waist: {},     // date -> cm
    meals: {},     // date -> {midi: {rating, kcal}, soir: {...}}
    feel: {},      // date -> 1..5 (bilan de la journée)
    snack: {},     // date -> 0..2
    steps: {},     // date -> nombre
    pullups: [],   // [{id, date, reps}]
    nextId: 1,
    settings: { name: "", targets: { ...DEFAULT_TARGETS }, lastExport: null },
  };
}
let DB = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyDb();
    const d = JSON.parse(raw), base = emptyDb();
    return { ...base, ...d, settings: { ...base.settings, ...d.settings, targets: { ...DEFAULT_TARGETS, ...(d.settings?.targets || {}) } } };
  } catch (_) {
    return emptyDb();
  }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); }
  catch (e) { throw new Error("Impossible d'enregistrer sur ce téléphone (stockage plein ou navigation privée)"); }
}
// Demande au navigateur de ne pas effacer les données (pris en compte surtout quand l'appli est sur l'écran d'accueil)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- dates (ISO AAAA-MM-JJ, heure locale) ----------
const isoOf = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayIso = () => isoOf(new Date());
const dayAdd = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoOf(d); };
const weekStart = iso => { const d = new Date(iso + "T12:00:00"); return dayAdd(iso, -((d.getDay() + 6) % 7)); };
const dayDiff = (a, b) => Math.round((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 864e5);
const inRange = (iso, a, b) => iso >= a && iso <= b;
const r2 = v => Math.round(v * 100) / 100;
function checkDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) throw new Error("Date invalide");
  return s;
}

// ---------- calculs (portés de main.py) ----------
function avgOf(map, a, b, pick = v => v) {
  const vals = Object.entries(map).filter(([d]) => inRange(d, a, b)).map(([, v]) => pick(v));
  return [vals.length ? r2(vals.reduce((x, y) => x + y, 0) / vals.length) : null, vals.length];
}
function mealsIn(a, b) {
  const out = { correct: 0, moyen: 0, fastfood: 0, saute: 0 };
  const key = { 2: "correct", 1: "moyen", 0: "fastfood", [-1]: "saute" };
  for (const [d, m] of Object.entries(DB.meals)) if (inRange(d, a, b)) for (const s of SLOTS) if (m[s]) out[key[m[s].rating]]++;
  return out;
}
function kcalByDay(a, b) {
  const out = {};
  for (const [d, m] of Object.entries(DB.meals)) {
    if (!inRange(d, a, b) || !SLOTS.some(s => m[s])) continue;
    const k = {};
    for (const s of SLOTS) k[s] = !m[s] ? null : m[s].rating === -1 ? 0 : (m[s].kcal ?? null);
    const known = SLOTS.map(s => k[s]);
    out[d] = { ...k, total: known.reduce((x, y) => x + (y || 0), 0), complete: known.every(x => x !== null) };
  }
  return out;
}
function kcalAvg(a, b) {
  const days = Object.values(kcalByDay(a, b)).filter(m => m.complete).map(m => m.total);
  return [days.length ? Math.round(days.reduce((x, y) => x + y, 0) / days.length) : null, days.length];
}
function snackIn(a, b) {
  const v = Object.entries(DB.snack).filter(([d]) => inRange(d, a, b)).map(([, l]) => l);
  return { noted: v.length, days: v.filter(l => l >= 1).length, beaucoup: v.filter(l => l === 2).length };
}
function pullupsIn(a, b) {
  const s = DB.pullups.filter(p => inRange(p.date, a, b));
  return { total: s.reduce((x, p) => x + p.reps, 0), sets: s.length, best_set: s.length ? Math.max(...s.map(p => p.reps)) : null };
}
// pente (kg / semaine) par régression linéaire sur 28 jours ; null si < 5 pesées ou < 7 jours d'écart
function weightRate(d, days = 28) {
  const pts = Object.entries(DB.weights).filter(([x]) => inRange(x, dayAdd(d, -(days - 1)), d));
  if (pts.length < 5) return null;
  const xs = pts.map(([x]) => dayDiff(x, d)), ys = pts.map(([, kg]) => kg);
  if (Math.max(...xs) - Math.min(...xs) < 7) return null;
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den;
  return r2(slope * 7);
}
function rollingList(map, key, days) {
  const since = dayAdd(todayIso(), -days);
  const data = Object.keys(map).sort().filter(d => d >= dayAdd(since, -6)).map(d => ({ date: d, ...(typeof map[d] === "object" ? map[d] : { [key]: map[d] }) }));
  data.forEach((r, i) => {
    const w = data.slice(0, i + 1).filter(x => dayDiff(r.date, x.date) < 7).map(x => x[key]);
    r.avg7 = r2(w.reduce((a, b) => a + b, 0) / w.length);
  });
  return data.filter(r => r.date >= since);
}
const hhmm = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const sleepHours = (bed, wake) => r2(((hhmm(wake) - hhmm(bed) + 1440) % 1440) / 60);
function bedtimeSd(a, b) {
  const v = Object.entries(DB.sleep).filter(([d, s]) => inRange(d, a, b) && s.bedtime).map(([, s]) => (hhmm(s.bedtime) - 720 + 1440) % 1440);
  if (v.length < 3) return [null, v.length];
  const m = v.reduce((x, y) => x + y) / v.length;
  return [Math.round(Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length)), v.length];
}

function dashboard(d) {
  const T = DB.settings.targets, ws = weekStart(d), we = dayAdd(ws, 6);
  const [avg7, n7] = avgOf(DB.weights, dayAdd(d, -6), d);
  const [avgPrev] = avgOf(DB.weights, dayAdd(d, -13), dayAdd(d, -7));
  const [sleep7] = avgOf(DB.sleep, dayAdd(d, -6), d, s => s.hours);
  const [bedSd, bedN] = bedtimeSd(dayAdd(d, -6), d);
  const firstW = Object.keys(DB.weights).sort()[0];
  const ts = DB.sleep[d];
  const meals = DB.meals[d] || {};
  const [kcal7, kcalN7] = kcalAvg(dayAdd(d, -6), d);
  const [steps7, stepsN7] = avgOf(DB.steps, dayAdd(d, -6), d);
  const pw = pullupsIn(ws, we), pt = pullupsIn(d, d);
  const best = DB.pullups.length ? Math.max(...DB.pullups.map(p => p.reps)) : null;
  return {
    today: d,
    name: DB.settings.name,
    targets: { meals: T.meals, sleep: T.sleep, kcal: T.kcal, pullups: T.pullups, steps: T.steps },
    week: { start: ws, meals: mealsIn(ws, we), snack: snackIn(ws, we) },
    weight: {
      today: DB.weights[d] ?? null, avg7, n7, avg7_prev: avgPrev,
      delta: avg7 != null && avgPrev != null ? r2(avg7 - avgPrev) : null,
      rate_week: weightRate(d),
      start: firstW ? { date: firstW, kg: DB.weights[firstW] } : null,
    },
    sleep: { today: ts?.hours ?? null, bedtime: ts?.bedtime ?? null, waketime: ts?.waketime ?? null, avg7: sleep7, bed_sd7: bedSd, bed_n7: bedN },
    meals_today: Object.fromEntries(SLOTS.filter(s => meals[s]).map(s => [s, meals[s].rating])),
    kcal: { ...(kcalByDay(d, d)[d] || { midi: null, soir: null, total: 0, complete: false }), avg7: kcal7, n7: kcalN7 },
    feel_today: DB.feel[d] ?? null,
    snack_today: DB.snack[d] ?? null,
    steps: { today: DB.steps[d] ?? null, avg7: steps7 != null ? Math.round(steps7) : null, n7: stepsN7 },
    activity: {
      pullups: { week: pw.total, target: T.pullups, today: pt.total, today_sets: pt.sets,
                 today_list: DB.pullups.filter(p => p.date === d).map(p => p.reps), best_set: best },
      steps: { target: T.steps, today: DB.steps[d] ?? null },
    },
  };
}
function weeklyStats(n, d) {
  const ws = weekStart(d), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const a = dayAdd(ws, -7 * i), b = dayAdd(a, 6);
    const [avgK, nK] = kcalAvg(a, b);
    out.push({
      week: a, meals: mealsIn(a, b),
      avg_weight: avgOf(DB.weights, a, b)[0], avg_sleep: avgOf(DB.sleep, a, b, s => s.hours)[0],
      avg_kcal: avgK, kcal_days: nK, pullups: pullupsIn(a, b).total,
    });
  }
  return out;
}

// ---------- routeur : mêmes chemins que l'API du NAS ----------
function route(method, path, body) {
  const [p, qs] = path.split("?"), q = new URLSearchParams(qs || "");
  const seg = p.replace(/^\/api\//, "").split("/");
  const write = fn => { fn(); save(); return { ok: true }; };
  const num = (v, min, max, label) => {
    const n = typeof v === "string" ? parseFloat(v.replace(",", ".")) : v;
    if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) throw new Error(`${label} : entre ${min} et ${max}`);
    return n;
  };
  const key = `${method} ${seg[0]}`;

  switch (key) {
    case "GET dashboard": return dashboard(q.get("today") || todayIso());
    case "GET stats": return weeklyStats(Math.max(1, Math.min(+q.get("n") || 12, 52)), q.get("today") || todayIso());

    case "GET weights": return rollingList(DB.weights, "kg", +(q.get("days") || 3650));
    case "PUT weights": return write(() => (DB.weights[checkDate(body.date)] = r2(num(body.kg, 30, 300, "Poids"))));
    case "DELETE weights": return write(() => delete DB.weights[seg[1]]);

    case "GET sleep": return rollingList(DB.sleep, "hours", +(q.get("days") || 3650));
    case "PUT sleep": {
      checkDate(body.date);
      let hours;
      if (body.bedtime && body.waketime) {
        hours = sleepHours(body.bedtime, body.waketime);
        if (hours === 0) throw new Error("Coucher et lever identiques");
      } else if (body.hours != null) hours = r2(body.hours);
      else throw new Error("Indique l'heure de coucher ET de lever");
      if (hours < 0 || hours > 16) throw new Error("Durée de sommeil hors limites");
      DB.sleep[body.date] = { hours, bedtime: body.bedtime || null, waketime: body.waketime || null };
      save();
      return { ok: true, hours };
    }

    case "GET waist": return Object.keys(DB.waist).sort().map(d => ({ date: d, cm: DB.waist[d] }));
    case "PUT waist": return write(() => (DB.waist[checkDate(body.date)] = num(body.cm, 40, 200, "Tour de taille")));
    case "DELETE waist": return write(() => delete DB.waist[seg[1]]);

    case "GET meals": {
      const out = [];
      for (const d of Object.keys(DB.meals).sort()) for (const s of SLOTS) if (DB.meals[d][s]) out.push({ date: d, slot: s, ...DB.meals[d][s] });
      return out;
    }
    case "PUT meals": {
      checkDate(body.date);
      if (!SLOTS.includes(body.slot) || ![2, 1, 0, -1].includes(body.rating)) throw new Error("Repas invalide");
      const prev = DB.meals[body.date]?.[body.slot];
      let kcal;
      if (body.rating === -1) kcal = null;                                   // sauté = 0 kcal, rien à stocker
      else if ("kcal" in body) kcal = body.kcal == null ? null : Math.round(num(body.kcal, 0, 5000, "Calories"));
      else kcal = prev && prev.rating === body.rating ? prev.kcal : null;   // la note change : l'estimation ne vaut plus
      (DB.meals[body.date] ||= {})[body.slot] = { rating: body.rating, kcal };
      save();
      return { ok: true };
    }

    case "PUT feel": return write(() => (DB.feel[checkDate(body.date)] = num(body.score, 1, 5, "Note")));
    case "PUT snack": return write(() => (DB.snack[checkDate(body.date)] = num(body.level, 0, 2, "Grignotage")));
    case "PUT steps": return write(() => (DB.steps[checkDate(body.date)] = Math.round(num(body.count, 0, 200000, "Pas"))));
    case "DELETE steps": return write(() => delete DB.steps[seg[1]]);

    case "GET pullups": {
      const since = dayAdd(todayIso(), -(+(q.get("days") || 3650))), out = {};
      for (const pu of DB.pullups.filter(x => x.date >= since).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id))) {
        const d = (out[pu.date] ||= { date: pu.date, total: 0, sets: [] });
        d.total += pu.reps;
        d.sets.push({ id: pu.id, reps: pu.reps });
      }
      return Object.values(out);
    }
    case "POST pullups": {
      const d = checkDate(body.date), reps = Math.round(num(body.reps, 1, 100, "Tractions"));
      DB.pullups.push({ id: DB.nextId++, date: d, reps });
      save();
      return { ok: true, date: d, reps, total_day: DB.pullups.filter(x => x.date === d).reduce((s, x) => s + x.reps, 0) };
    }
    case "DELETE pullups": return write(() => (DB.pullups = DB.pullups.filter(x => x.id !== +seg[1])));

    case "GET settings": return DB.settings;
    case "PUT settings": return write(() => {
      if (typeof body.name === "string") DB.settings.name = body.name.trim().slice(0, 40);
      if (body.targets) for (const [k, v] of Object.entries(body.targets)) if (k in DEFAULT_TARGETS && v != null) DB.settings.targets[k] = num(v, 0, 100000, "Objectif");
    });
  }
  throw new Error("Action inconnue : " + method + " " + path);
}

// même signature que l'ancien api() (fetch vers le NAS)
async function api(path, opts = {}) {
  try {
    return structuredClone(route(opts.method || "GET", path, opts.body));
  } catch (e) {
    toast(e.message, true);
    throw e;
  }
}

// ---------- sauvegarde : export / import JSON ----------
function exportJson() {
  DB.settings.lastExport = todayIso();
  save();
  const blob = new Blob([JSON.stringify(DB, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `suivi-forme-${todayIso()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function importJson(file) {
  const d = JSON.parse(await file.text());
  if (!d || typeof d !== "object" || !d.weights || !d.meals || !Array.isArray(d.pullups)) throw new Error("Ce fichier n'est pas une sauvegarde Suivi Forme");
  localStorage.setItem(STORE_KEY, JSON.stringify(d));
  DB = load();
}
const daysSinceExport = () => (DB.settings.lastExport ? dayDiff(todayIso(), DB.settings.lastExport) : null);
const hasData = () => Object.keys(DB.weights).length + Object.keys(DB.meals).length + DB.pullups.length > 0;
