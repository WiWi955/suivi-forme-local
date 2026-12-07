/* Suivi Forme (version locale) — interface (vanilla JS + Chart.js). Les données viennent de store.js. */
"use strict";

// ---------- utilitaires ----------
const $ = (sel, root = document) => root.querySelector(sel);
const view = $("#view");

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function fmtDate(iso, opts = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", opts);
}
function num(v, digits = 2) {
  if (v === null || v === undefined) return "–";
  return Number(v).toLocaleString("fr-FR", { maximumFractionDigits: digits });
}
function signed(v, unit, digits = 2) {
  if (v === null || v === undefined) return "–";
  return (v > 0 ? "+" : "") + num(v, digits) + unit;
}
function parseNum(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
// accepte "7.5", "7,5", "7h30", "7h", "7:30"
function parseHours(v) {
  if (v === "" || v == null) return null;
  const m = String(v).trim().match(/^(\d{1,2})\s*[h:]\s*(\d{1,2})?$/i);
  if (m) return +m[1] + (m[2] ? +m[2] / 60 : 0);
  return parseNum(v);
}
function fmtHours(h) {
  if (h == null) return "–";
  const H = Math.floor(h), M = Math.round((h - H) * 60);
  return M ? `${H}h${String(M).padStart(2, "0")}` : `${H}h`;
}
// régularité du coucher (écart-type en minutes) -> texte + classe de couleur
function bedSd(sd) {
  if (sd == null) return { txt: "coucher : 3 nuits min.", cls: "" };
  return { txt: `coucher ±${sd} min`, cls: sd <= 30 ? "good" : sd > 60 ? "bad" : "" };
}
const timeSpan = x => (x.bedtime && x.waketime ? `${x.bedtime} → ${x.waketime}` : x.hours === 0 ? "nuit blanche" : "durée saisie");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer;
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "show" + (err ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ""), 2400);
}


// ---------- icônes (SVG au trait, couleur = currentColor) ----------
const battery = n => `<rect x="2.5" y="7" width="17" height="10" rx="2.5"/><path d="M22 10.5v3"/>` +
  Array.from({ length: n }, (_, i) => `<rect x="${5 + i * 3.5}" y="9.5" width="2" height="5" rx=".6" fill="currentColor" stroke="none"/>`).join("");
const ICONS = {
  home: `<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11h13V9"/><path d="M10 20v-5.5h4V20"/>`,
  dumbbell: `<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>`,
  pencil: `<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>`,
  chart: `<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 3 5-6"/>`,
  bulb: `<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/>`,
  menu: `<path d="M4 6.5h16M4 12h16M4 17.5h16"/>`,
  check: `<path d="m5 12.5 4.5 4.5L19 7.5"/>`,
  x: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,
  correct: `<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9"/>`,
  moyen: `<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>`,
  burger: `<path d="M4 11c0-3.9 3.6-6 8-6s8 2.1 8 6Z"/><path d="M3 14.5h18"/><path d="M5 18h14v.5A2.5 2.5 0 0 1 16.5 21h-9A2.5 2.5 0 0 1 5 18.5Z"/>`,
  skip: `<path d="M5.5 5.5 14 12l-8.5 6.5Z"/><path d="M18.5 5.5v13"/>`,
  battery1: battery(0), battery2: battery(1), battery3: battery(2), battery4: battery(3), battery5: battery(4),
  school: `<path d="M2 9.5 12 5l10 4.5L12 14Z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5"/><path d="M22 9.5V15"/>`,
  briefcase: `<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M3 13h18"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>`,
  trophy: `<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5.5a3 3 0 0 0 2.8 4M16 6h2.5a3 3 0 0 1-2.8 4"/><path d="M12 13v4M8.5 20.5h7M10 17h4v3.5h-4Z"/>`,
  flame: `<path d="M12 3c.6 3.4 5 5.4 5 10a5 5 0 0 1-10 0c0-2.4 1.4-3.6 2-5 .7 1.1 1.4 1.7 2.4 2C11.4 7.6 11 5.2 12 3Z"/>`,
  steps: `<path d="M8 3C6.3 3 5.3 4.9 5.3 7.4 5.3 9.6 6.2 11.5 7.7 11.5S10.2 9.6 10.2 7.4C10.2 4.9 9.5 3 8 3Z"/><path d="M5.8 14.2c0 1.7.8 2.6 1.9 2.6s1.9-.9 1.9-2.6"/><path d="M16 7c1.7 0 2.7 1.9 2.7 4.4 0 2.2-.9 4.1-2.4 4.1s-2.5-1.9-2.5-4.1C13.8 8.9 14.5 7 16 7Z"/><path d="M14.4 18.2c0 1.7.8 2.6 1.9 2.6s1.9-.9 1.9-2.6"/>`,
  bed: `<path d="M3 18.5V6M3 14h18v4.5M21 14v-1.5a3 3 0 0 0-3-3h-7V14"/><circle cx="7" cy="11" r="1.8"/>`,
  moon: `<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10Z"/>`,
  calendar: `<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`,
  scale: `<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 10a5 5 0 0 1 8 0"/><path d="m12 10.5 1.6-2.2"/>`,
  pulse: `<path d="M3 12h4l2.5-6.5 5 13L17 12h4"/>`,
  alert: `<path d="M12 4 2.5 20h19Z"/><path d="M12 10v4.5M12 17.5v.01"/>`,
  cookie: `<path d="M20.5 12.5A8.5 8.5 0 1 1 11.5 3.5a3 3 0 0 0 4 3.5 3 3 0 0 0 5 5.5Z"/><path d="M8.5 9.5v.01M12.5 13v.01M8 15v.01M15.5 16.5v.01"/>`,
  bag: `<path d="M6 7.5 5 21h14L18 7.5"/><path d="M5.5 3.5h13L18 7.5H6Z"/><path d="M9.5 12.5c.8 1 4.2 1 5 0"/>`,
};
function icon(name, cls = "") {
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

const RATING = {
  2: { label: "Correct", ico: "correct", tone: "good", cls: "sel-good" },
  1: { label: "Moyen", ico: "moyen", tone: "mid", cls: "sel-mid" },
  0: { label: "Fast-food", short: "Fast", ico: "burger", tone: "bad", cls: "sel-bad" },
  [-1]: { label: "Sauté", ico: "skip", tone: "skip", cls: "sel-skip" },
};

const FEEL = {
  1: { label: "Nulle", ico: "battery1", tone: "bad" },
  2: { label: "Bof", ico: "battery2", tone: "mid" },
  3: { label: "Moyenne", ico: "battery3", tone: "neutral" },
  4: { label: "Bonne", ico: "battery4", tone: "good" },
  5: { label: "Top", ico: "battery5", tone: "good" },
};
function feelButtons(current, attr) {
  return [1, 2, 3, 4, 5].map(n =>
    `<button class="${current === n ? "sel-accent" : ""}" data-${attr}="${n}" aria-label="Journée ${n} sur 5 : ${FEEL[n].label}"><span class="mi t-${FEEL[n].tone}">${icon(FEEL[n].ico)}</span><span class="ml">${FEEL[n].label}</span></button>`
  ).join("");
}

// grignotage de la veille : 0 = non, 1 = un peu, 2 = beaucoup (jour non noté = inconnu)
const SNACK = {
  0: { label: "Non", ico: "correct", tone: "good", cls: "sel-good" },
  1: { label: "Un peu", ico: "cookie", tone: "mid", cls: "sel-mid" },
  2: { label: "Beaucoup", ico: "bag", tone: "bad", cls: "sel-bad" },
};
const SNACK_HELP = "Un peu : une portion (quelques biscuits, une barre, une canette) · Beaucoup : un paquet entier, plusieurs fois, ou l'équivalent d'un repas · Un fruit ou une compote ne compte pas";
function snackButtons(current, attr) {
  return [0, 1, 2].map(n =>
    `<button class="${current === n ? SNACK[n].cls : ""}" data-${attr}="${n}"><span class="t-${SNACK[n].tone}">${icon(SNACK[n].ico)}</span>${SNACK[n].label}</button>`
  ).join("");
}
const yesterday = () => { const d = new Date(today() + "T12:00:00"); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };


// Interprétation du rythme de perte (kg / semaine)
function rateNote(r) {
  if (r == null) return "Rythme calculé après ~1 semaine de pesées";
  if (r < -1) return "Perte rapide : attention à ne pas trop te restreindre";
  if (r <= -0.25) return "Bon rythme, durable";
  if (r < 0.1) return "Stable pour l'instant";
  return "Tendance en hausse sur 4 semaines";
}

// ---------- navigation ----------
const state = { tab: "home", day: null, charts: [] };   // day : null = aujourd'hui

function destroyCharts() {
  state.charts.forEach(c => c.destroy());
  state.charts = [];
}

function go(tab, opts = {}) {
  state.tab = tab;
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  destroyCharts();
  window.scrollTo(0, 0);
  ({ home: renderHome, graphes: renderGraphes, plus: renderPlus }[tab])();
}
// onglet Aujourd'hui touché : revient toujours au jour même
document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => { if (b.dataset.tab === "home") state.day = null; go(b.dataset.tab); }));
document.querySelectorAll(".tabs [data-icon]").forEach(s => (s.innerHTML = icon(s.dataset.icon)));

const MEAL_ORDER = [2, 1, 0, -1];
const mealBtnInner = r => `<span class="mi t-${RATING[r].tone}">${icon(RATING[r].ico)}</span><span class="ml">${RATING[r].short || RATING[r].label}</span>`;

const kcalTxt = k => (k == null ? "" : `≈ ${num(k, 0)} kcal`);

function mealButtons(slot, current, dataAttr = "meal") {
  return MEAL_ORDER.map(r =>
    `<button class="${current === r ? RATING[r].cls : ""}" data-${dataAttr}="${slot}:${r}">${mealBtnInner(r)}</button>`
  ).join("");
}

// calories estimées du jour (facultatives) : n'apparaît que si au moins un repas est estimé
function kcalBlock(k, target, meals) {
  const est = ["midi", "soir"].filter(s => meals[s] != null && meals[s] !== -1 && k[s] != null);
  if (!est.length && k.avg7 == null) return "";
  const pct = Math.min(100, (k.total / target) * 100);
  const detail = ["midi", "soir"].map(s => `${s} ${meals[s] === -1 ? "sauté" : k[s] != null ? num(k[s], 0) : "?"}`).join(" · ");
  return `
      <div class="spread small" style="margin-top:12px"><span>Calories estimées</span><strong class="${k.total > target ? "t-bad" : ""}">${num(k.total, 0)} / ${num(target, 0)} kcal</strong></div>
      <div class="bar ${k.complete && k.total <= target ? "done" : ""}"><span style="width:${pct}%"></span></div>
      <p class="meal-split small">${detail}${k.avg7 != null ? ` · moy. 7 j ${num(k.avg7, 0)} kcal (${k.n7} j)` : ""}</p>`;
}

// ---------- tractions (slider) et pas ----------
function activityCard(a) {
  const p = a.pullups, st = a.steps;
  const sets = p.today_sets ? `<span class="muted">(${p.today_list.join(" + ")})</span>` : "";
  const start = p.today_list.length ? p.today_list[p.today_list.length - 1] : Math.min(p.best_set || 5, 20);
  return `
    <div class="card">
      <div class="spread"><h2>Tractions</h2><span class="small">ce jour <strong>${p.today}</strong> ${sets}</span></div>
      <div class="pull">
        <input type="range" id="pull-range" min="1" max="30" step="1" value="${start}" aria-label="Nombre de tractions de la série">
        <button class="primary" id="pull-add">+ <span id="pull-val">${start}</span></button>
      </div>
      <div class="spread small" style="margin-top:10px"><span>Semaine</span><strong>${p.week} / ${p.target}</strong></div>
      <div class="bar ${p.week >= p.target ? "done" : ""}"><span style="width:${Math.min(100, (p.week / p.target) * 100)}%"></span></div>
      <p class="meal-split small">${p.best_set ? `meilleure série : ${p.best_set}` : "pas encore de série notée"}${p.today_sets ? ` · <button class="linkish" id="pull-undo">annuler la dernière série</button>` : ""}</p>
      <div class="spread small" style="margin-top:4px"><span class="with-i">${icon("steps")}<strong>Pas</strong></span>
        <span class="muted">objectif ${num(st.target, 0)}</span></div>
      <div class="kcal-in" style="margin-top:6px"><input id="steps-in" inputmode="numeric" placeholder="total de la journée (app Santé)" value="${st.today ?? ""}" aria-label="Nombre de pas"><span>pas</span></div>
    </div>`;
}

function bindActivity(day, rerender) {
  $("#steps-in").addEventListener("change", async e => {
    const n = parseNum(e.target.value.replace(/\s/g, ""));
    if (n == null) { if (!e.target.value.trim()) { await api("/api/steps/" + day, { method: "DELETE" }); toast("Pas effacés"); } return; }
    await api("/api/steps", { method: "PUT", body: { date: day, count: n } });
    toast(`${num(n, 0)} pas notés`);
  });
  const r = $("#pull-range");
  r.oninput = () => ($("#pull-val").textContent = r.value);
  $("#pull-add").onclick = async () => {
    const n = +r.value;
    const res = await api("/api/pullups", { method: "POST", body: { date: day, reps: n } });
    toast(`+${n} tractions · ${res.total_day} ce jour`);
    rerender();
  };
  if ($("#pull-undo")) $("#pull-undo").onclick = async () => {
    const days = await api("/api/pullups?days=" + daysAgo(day));
    const d = days.find(x => x.date === day);
    if (!d) return;
    await api(`/api/pullups/${d.sets[d.sets.length - 1].id}`, { method: "DELETE" });
    toast("Dernière série annulée"); rerender();
  };
}
const daysAgo = iso => Math.max(0, Math.round((new Date(today() + "T12:00:00") - new Date(iso + "T12:00:00")) / 864e5));

// ---------- aujourd'hui (ou n'importe quel jour passé : même écran) ----------
function weightStats(wt) {
  const sinceStart = wt.start && wt.avg7 != null ? Math.round((wt.avg7 - wt.start.kg) * 10) / 10 : null;
  const cls = v => (v == null ? "" : v <= 0 ? "good" : "bad");
  return `
      <div class="stats" style="margin-top:12px">
        <div class="stat"><div class="v">${num(wt.avg7, 1)}</div><div class="l">moy. 7 jours</div></div>
        <div class="stat"><div class="v ${cls(wt.rate_week)}">${signed(wt.rate_week, "", 2)}</div><div class="l">kg / semaine</div></div>
        <div class="stat"><div class="v ${cls(sinceStart)}">${signed(sinceStart, "", 1)}</div><div class="l">kg depuis le début</div></div>
      </div>
      <p class="muted small" style="margin:8px 0 0">${rateNote(wt.rate_week)}</p>`;
}

function mealRow(slot, rating, kcal) {
  const showKcal = rating != null && rating !== -1;
  return `
      <div class="meal-row"><span class="slot">${slot}</span>${mealButtons(slot, rating)}</div>
      <div class="kcal-row" ${showKcal ? "" : "hidden"}>
        <span></span>
        <div class="kcal-in"><input data-kcal="${slot}" inputmode="numeric" placeholder="kcal (ex. 900)" value="${kcal ?? ""}" aria-label="Calories du ${slot}"><span>kcal</span></div>
      </div>`;
}

async function renderHome() {
  const day = state.day || today(), isToday = day === today();
  const d = await api("/api/dashboard?today=" + day);
  const t = d.targets, wt = d.weight, sl = d.sleep, k = d.kcal;
  const rerender = () => renderHome();

  view.innerHTML = `
    <div class="day-nav">
      <button class="ghost" id="day-prev" aria-label="Jour précédent">‹</button>
      <div class="day-title">
        <h1>${isToday ? "Aujourd'hui" : fmtDate(day, { weekday: "long", day: "numeric", month: "long" })}</h1>
        <p class="sub">${isToday ? fmtDate(day, { weekday: "long", day: "numeric", month: "long" }) : `<button class="linkish" id="day-today">revenir à aujourd'hui</button>`}</p>
      </div>
      <button class="ghost" id="day-next" aria-label="Jour suivant" ${isToday ? "disabled" : ""}>›</button>
    </div>

    ${backupBanner()}
    <div class="card">
      <div class="spread"><h2>Ce matin</h2><span class="saving" id="m-status"></span></div>
      <div class="morning">
        <div><label class="field">Poids (kg)</label><input id="w-kg" inputmode="decimal" placeholder="ex. 81,5" value="${wt.today ?? ""}"></div>
        <div><label class="field">Couché à</label><input id="s-bed" type="time" value="${sl.bedtime ?? ""}"></div>
        <div><label class="field">Levé à</label><input id="s-wake" type="time" value="${sl.waketime ?? ""}"></div>
      </div>
      <p class="muted small" id="s-info" style="margin:6px 0 0">${sl.today != null ? `Nuit : <strong>${fmtHours(sl.today)}</strong>${sl.bedtime ? "" : " (durée saisie directement)"}` : "Enregistré tout seul dès que c'est rempli."}</p>
      <div id="w-stats">${weightStats(wt)}</div>
    </div>

    <div class="card">
      <h2>Repas</h2>
      ${mealRow("midi", d.meals_today.midi, k.midi)}
      ${mealRow("soir", d.meals_today.soir, k.soir)}
      ${kcalBlock(k, t.kcal, d.meals_today)}
      <label class="field" style="margin-top:14px">Grignotage</label>
      <div class="snack-row">${snackButtons(d.snack_today, "snack")}</div>
      <p class="snack-help">${SNACK_HELP}</p>
    </div>

    <div class="card">
      <div class="spread"><h2>Ma journée</h2><span class="muted small">à noter le soir</span></div>
      <p class="muted small" style="margin:-6px 0 10px">Comment s'est passée la journée dans l'ensemble ?</p>
      <div class="feel-row">${feelButtons(d.feel_today, "feel")}</div>
    </div>

    ${activityCard(d.activity)}
  `;

  if ($("#bk-now")) $("#bk-now").onclick = () => { exportJson(); toast("Sauvegarde téléchargée"); renderHome(); };

  // navigation entre les jours
  const goDay = iso => { state.day = iso >= today() ? null : iso; window.scrollTo(0, 0); renderHome(); };
  $("#day-prev").onclick = () => goDay(addDays(day, -1));
  $("#day-next").onclick = () => goDay(addDays(day, 1));
  if ($("#day-today")) $("#day-today").onclick = () => goDay(today());

  // poids + sommeil : enregistrement automatique (plus de bouton)
  const status = (txt, err = false) => { const s = $("#m-status"); s.textContent = txt; s.className = "saving" + (err ? " t-bad" : " t-good"); };
  const refreshStats = async () => {
    const fresh = await api("/api/dashboard?today=" + day);
    $("#w-stats").innerHTML = weightStats(fresh.weight);
  };
  let lastKg = wt.today, wTimer;
  const saveWeight = async () => {
    clearTimeout(wTimer);
    const kg = parseNum($("#w-kg").value);
    if (kg == null || kg === lastKg) return;
    if (kg < 30 || kg > 250) return status("poids à vérifier", true);
    await api("/api/weights", { method: "PUT", body: { date: day, kg } });
    lastKg = kg; status("✓ poids enregistré"); refreshStats();
  };
  $("#w-kg").addEventListener("input", () => { clearTimeout(wTimer); wTimer = setTimeout(saveWeight, 1200); });
  $("#w-kg").addEventListener("change", saveWeight);
  $("#w-kg").addEventListener("blur", saveWeight);

  let lastSleep = `${sl.bedtime ?? ""}-${sl.waketime ?? ""}`;
  const saveSleep = async () => {
    const bedtime = $("#s-bed").value, waketime = $("#s-wake").value;
    if (!bedtime || !waketime || `${bedtime}-${waketime}` === lastSleep) return;
    const r = await api("/api/sleep", { method: "PUT", body: { date: day, bedtime, waketime } });
    lastSleep = `${bedtime}-${waketime}`;
    $("#s-info").innerHTML = `Nuit : <strong>${fmtHours(r.hours)}</strong>`;
    status("✓ nuit enregistrée");
  };
  ["change", "blur"].forEach(ev => { $("#s-bed").addEventListener(ev, saveSleep); $("#s-wake").addEventListener(ev, saveSleep); });

  // repas : la note, puis les kcal juste en dessous
  view.querySelectorAll("[data-meal]").forEach(b => (b.onclick = async () => {
    const [slot, r] = b.dataset.meal.split(":");
    const body = { date: day, slot, rating: +r };
    const kc = parseNum($(`[data-kcal="${slot}"]`).value.replace(/\s/g, ""));
    if (kc != null && +r !== -1) body.kcal = Math.round(kc);
    await api("/api/meals", { method: "PUT", body });
    toast(+r === 2 ? "Bien joué" : +r === 1 ? "Noté, pas mal quand même" : +r === 0 ? "Noté, on se rattrape au prochain" : "Repas sauté noté");
    await rerender();
    const inp = $(`[data-kcal="${slot}"]`);
    if (inp && +r !== -1 && !inp.value) inp.focus();   // enchaîne directement sur les kcal
  }));
  view.querySelectorAll("[data-kcal]").forEach(inp => inp.addEventListener("change", async () => {
    const slot = inp.dataset.kcal, rating = d.meals_today[slot];
    const raw = inp.value.trim(), kcal = parseNum(raw.replace(/\s/g, ""));
    if (raw && (kcal == null || kcal < 0 || kcal > 5000)) return toast("kcal : un nombre entre 0 et 5000", true);
    await api("/api/meals", { method: "PUT", body: { date: day, slot, rating, kcal: kcal == null ? null : Math.round(kcal) } });
    toast(kcal == null ? "kcal effacées" : `${slot} : ${kcalTxt(Math.round(kcal))}`);
    rerender();
  }));
  view.querySelectorAll("[data-snack]").forEach(b => (b.onclick = async () => {
    await api("/api/snack", { method: "PUT", body: { date: day, level: +b.dataset.snack } });
    toast(`Grignotage : ${SNACK[b.dataset.snack].label.toLowerCase()}`);
    rerender();
  }));
  view.querySelectorAll("[data-feel]").forEach(b => (b.onclick = async () => {
    await api("/api/feel", { method: "PUT", body: { date: day, score: +b.dataset.feel } });
    toast(`Journée : ${b.dataset.feel}/5 (${FEEL[b.dataset.feel].label.toLowerCase()})`);
    rerender();
  }));
  bindActivity(day, rerender);
}

// ---------- heatmap des repas (façon contributions GitHub) ----------
const HEAT_WEEKS = 26;
const MEAL_POINTS = { 2: 2, 1: 1, 0: 0, [-1]: 1 };   // sauté = neutre
const MEAL_WORD = { 2: "correct", 1: "moyen", 0: "fast-food", [-1]: "sauté" };
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// niveau 0-4 du jour : midi + soir ; un seul repas noté -> points x 2, affiché en petit carré (half) ; rien de noté -> null
function dayLevel(m) {
  const r = Object.values(m || {});
  if (!r.length) return null;
  if (r.length === 1) return { level: MEAL_POINTS[r[0]] * 2, half: true };
  return { level: r.reduce((a, x) => a + MEAL_POINTS[x], 0), half: false };
}

// repas corrects depuis `start`, et série en cours de jours sans fast-food :
// un jour avec un fast-food l'arrête, un jour sans rien de noté ne la casse pas mais ne la prolonge pas
function mealStats(byDay, start, t) {
  let correct = 0, streak = 0;
  for (const [d, m] of Object.entries(byDay)) if (d >= start && d <= t) correct += Object.values(m).filter(r => r === 2).length;
  const first = Object.keys(byDay).sort()[0];
  for (let d = t; first && d >= first; d = addDays(d, -1)) {
    const m = byDay[d];
    if (!m) continue;
    if (Object.values(m).includes(0)) break;
    streak++;
  }
  return { correct, streak };
}

function heatTipText(iso, m = {}) {
  const day = fmtDate(iso, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  const word = s => (m[s] === undefined ? "non noté" : MEAL_WORD[m[s]]);
  return `${day.charAt(0).toUpperCase() + day.slice(1)} · midi ${word("midi")} · soir ${word("soir")}`;
}

function mealHeatmap(meals) {
  const byDay = {};
  meals.forEach(x => ((byDay[x.date] ||= {})[x.slot] = x.rating));
  const t = today();
  const dow = iso => (new Date(iso + "T12:00:00").getDay() + 6) % 7;   // 0 = lundi
  const start = addDays(t, -dow(t) - 7 * (HEAT_WEEKS - 1));           // lundi de la 1re colonne
  const { correct, streak } = mealStats(byDay, start, t);
  let cells = "", months = "", prevMonth = null;
  for (let w = 0; w < HEAT_WEEKS; w++) {
    const monday = addDays(start, 7 * w), month = monday.slice(0, 7);
    // libellé du mois sur la 1re colonne de chaque mois (pas sur la 1re colonne si un autre mois suit de près)
    if (month !== prevMonth && !(w === 0 && addDays(monday, 14).slice(0, 7) !== month)) {
      const label = fmtDate(monday, { month: "short" }).replace(/\./g, "");
      months += `<span class="hm-month" style="grid-column:${w + 2}">${label}</span>`;
    }
    prevMonth = month;
    for (let i = 0; i < 7; i++) {
      const d = addDays(monday, i);
      if (d > t) break;
      const lv = dayLevel(byDay[d]);
      const cls = lv ? `l${lv.level}${lv.half ? " half" : ""}` : "empty";
      cells += `<span class="hc ${cls}" data-d="${d}" style="grid-column:${w + 2};grid-row:${i + 2}"></span>`;
    }
  }
  const dayLabels = [["lun", 2], ["mer", 4], ["ven", 6]].map(([l, r]) => `<span class="hm-day" style="grid-row:${r}">${l}</span>`).join("");
  return {
    byDay,
    html: `<div class="card heat-card">
      <h2>Repas · 6 mois</h2>
      <p class="heat-stats"><span><strong>${correct}</strong> repas corrects sur les 6 derniers mois</span>
        <span class="with-i"><span class="t-accent">${icon("flame")}</span>Série : <strong>${streak} jour${streak > 1 ? "s" : ""}</strong> sans fast-food</span></p>
      <div class="heat-scroll"><div class="heat" style="grid-template-columns:auto repeat(${HEAT_WEEKS}, var(--hc))">${months}${dayLabels}${cells}</div></div>
      <div class="heat-legend"><span>Fast-food</span>${[0, 1, 2, 3, 4].map(l => `<span class="hc l${l}"></span>`).join("")}<span>Équilibré</span></div>
      <p class="muted small" style="margin:6px 0 0">Petit carré : un seul repas noté · pointillés : rien de noté · touche une case pour l'ouvrir</p>
      <div class="heat-tip" hidden></div>
    </div>`,
  };
}

function bindHeatmap(card, byDay, onOpen) {
  const tip = $(".heat-tip", card), scroll = $(".heat-scroll", card);
  scroll.scrollLeft = scroll.scrollWidth;   // s'ouvre sur la semaine en cours
  const show = cell => {
    tip.innerHTML = esc(heatTipText(cell.dataset.d, byDay[cell.dataset.d])) +
      (onOpen ? ` <button class="linkish tip-open">ouvrir ›</button>` : "");
    if (onOpen) $(".tip-open", tip).onclick = () => onOpen(cell.dataset.d);
    tip.hidden = false;
    const c = card.getBoundingClientRect(), r = cell.getBoundingClientRect();
    const x = Math.max(8, Math.min(c.width - tip.offsetWidth - 8, r.left - c.left + r.width / 2 - tip.offsetWidth / 2));
    tip.style.left = x + "px";
    tip.style.top = (r.top - c.top - tip.offsetHeight - 6) + "px";
    card.querySelectorAll(".hc.sel").forEach(x => x.classList.remove("sel"));
    cell.classList.add("sel");
  };
  const hide = () => { tip.hidden = true; card.querySelectorAll(".hc.sel").forEach(x => x.classList.remove("sel")); };
  scroll.addEventListener("pointerover", e => { const c = e.target.closest(".hc"); if (c && e.pointerType === "mouse") show(c); });
  scroll.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !tip.contains(e.relatedTarget)) hide(); });
  tip.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !scroll.contains(e.relatedTarget)) hide(); });
  scroll.addEventListener("click", e => { const c = e.target.closest(".hc"); if (c) show(c); });   // toucher (iPhone)
  scroll.addEventListener("scroll", hide, { passive: true });
}
// toucher en dehors d'une case : ferme l'infobulle
document.addEventListener("pointerdown", e => {
  if (!e.target.closest(".hc, .heat-tip")) document.querySelectorAll(".heat-tip").forEach(t => (t.hidden = true));
});

// ---------- graphiques ----------
function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

function makeChart(canvas, config) {
  Chart.defaults.color = css("--muted");
  Chart.defaults.font.family = "Hanken Grotesk, system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  const base = {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: "index", intersect: false },
    plugins: { legend: { labels: { boxWidth: 12 } } },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } },
      y: { grid: { color: css("--line") } },
    },
  };
  const o = config.options || {};
  config.options = { ...base, ...o, scales: { x: { ...base.scales.x, ...(o.scales?.x || {}) }, y: { ...base.scales.y, ...(o.scales?.y || {}) } } };
  const c = new Chart(canvas, config);
  state.charts.push(c);
  return c;
}

const short = iso => fmtDate(iso, { day: "numeric", month: "short" });
const box = (id, empty, msg) => empty ? `<p class="muted">${msg}</p>` : `<div class="chart-box"><canvas id="${id}"></canvas></div>`;

// ---------- progrès : la grille des repas d'abord, puis l'essentiel ----------
async function renderGraphes() {
  const [meals, weights, sleep, weeks, dash] = await Promise.all([
    api("/api/meals"), api("/api/weights?days=365"), api("/api/sleep?days=60"),
    api("/api/stats/weeks?n=12&today=" + today()), api("/api/dashboard?today=" + today()),
  ]);
  const accent = css("--accent"), good = css("--good"), muted = css("--muted"), bad = css("--bad"), mid = css("--mid");
  const t = dash.targets, w = dash.week, A = dash.activity, k = dash.kcal, sl = dash.sleep;
  const heat = mealHeatmap(meals);

  view.innerHTML = `
    <h1>Progrès</h1>
    <p class="sub">Touche une case pour voir ou corriger ce jour-là.</p>

    ${heat.html}

    <div class="card">
      <h2>Cette semaine</h2>
      <div class="stats two">
        <div class="stat"><div class="v ${w.meals.correct >= t.meals ? "good" : ""}">${w.meals.correct}<span class="of"> / ${t.meals}</span></div><div class="l">repas corrects</div></div>
        <div class="stat"><div class="v ${A.pullups.week >= A.pullups.target ? "good" : ""}">${A.pullups.week}<span class="of"> / ${A.pullups.target}</span></div><div class="l">tractions</div></div>
        <div class="stat"><div class="v ${k.avg7 == null ? "" : k.avg7 > t.kcal ? "bad" : "good"}">${num(k.avg7, 0)}</div><div class="l">kcal / jour (7 j)</div></div>
        <div class="stat"><div class="v ${sl.avg7 == null ? "" : sl.avg7 >= t.sleep ? "good" : "bad"}">${fmtHours(sl.avg7)}</div><div class="l">sommeil (7 j)</div></div>
      </div>
    </div>

    <div class="card"><h2>Poids</h2>${box("c-w", !weights.length, "Pas encore de pesée.")}</div>
    <div class="card"><h2>Calories estimées <span class="muted small">(moy. / jour)</span></h2>${box("c-kcal", !weeks.some(x => x.avg_kcal != null), "Pas encore de journée complète estimée (midi + soir).")}</div>
    <div class="card"><h2>Tractions par semaine</h2>${box("c-pull", false)}</div>
    <div class="card"><h2>Sommeil (60 jours)</h2>${box("c-sleep", !sleep.length, "Pas encore de nuit notée.")}</div>
  `;

  bindHeatmap($(".heat-card"), heat.byDay, iso => { state.day = iso === today() ? null : iso; go("home"); });

  if (weights.length) {
    makeChart($("#c-w"), {
      type: "line",
      data: {
        labels: weights.map(x => short(x.date)),
        datasets: [
          { label: "Pesée", data: weights.map(x => x.kg), borderColor: muted, backgroundColor: muted, showLine: false, pointRadius: 3 },
          { label: "Moyenne 7 j", data: weights.map(x => x.avg7), borderColor: accent, backgroundColor: accent, pointRadius: 0, borderWidth: 2.5, tension: .3 },
        ],
      },
    });
  }
  const wl = weeks.map(x => short(x.week));
  if (weeks.some(x => x.avg_kcal != null)) {
    makeChart($("#c-kcal"), {
      type: "bar",
      data: {
        labels: wl,
        datasets: [
          { label: "kcal / jour", data: weeks.map(x => x.avg_kcal), backgroundColor: weeks.map(x => (x.avg_kcal > t.kcal ? bad : good)), borderRadius: 4 },
          { type: "line", label: "Objectif", data: weeks.map(() => t.kcal), borderColor: muted, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 },
        ],
      },
      options: { scales: { y: { beginAtZero: true } } },
    });
  }
  makeChart($("#c-pull"), {
    type: "bar",
    data: {
      labels: wl,
      datasets: [
        { label: "Tractions", data: weeks.map(x => x.pullups), backgroundColor: weeks.map(x => (x.pullups >= t.pullups ? good : accent)), borderRadius: 4 },
        { type: "line", label: "Objectif", data: weeks.map(() => t.pullups), borderColor: muted, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 },
      ],
    },
    options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
  });
  if (sleep.length) {
    makeChart($("#c-sleep"), {
      type: "bar",
      data: {
        labels: sleep.map(x => short(x.date)),
        datasets: [
          { label: "Nuit", data: sleep.map(x => x.hours), backgroundColor: sleep.map(x => x.hours >= t.sleep ? good : mid), borderRadius: 3 },
          { type: "line", label: "Moyenne 7 j", data: sleep.map(x => x.avg7), borderColor: accent, pointRadius: 0, borderWidth: 2, tension: .3 },
        ],
      },
      options: { scales: { y: { beginAtZero: true, suggestedMax: 9 } } },
    });
  }
}

// ---------- rappel de sauvegarde (les données ne sont que sur ce téléphone) ----------
function backupBanner() {
  if (!hasData()) return "";
  const n = daysSinceExport();
  if (n !== null && n < 7) return "";
  return `<div class="card backup"><div class="spread"><span class="small">${n === null ? "Aucune sauvegarde pour l'instant." : `Dernière sauvegarde il y a ${n} jours.`} Tes données ne sont que sur ce téléphone.</span>
    <button class="primary" id="bk-now">Sauvegarder</button></div></div>`;
}

// ---------- réglages : objectifs, tour de taille, sauvegarde ----------
async function renderPlus() {
  const [settings, waist] = await Promise.all([api("/api/settings"), api("/api/waist")]);
  const T = settings.targets, n = daysSinceExport();
  const field = (k, label, unit, step = 1) => `<div><label class="field">${label}</label>
    <div class="kcal-in"><input data-target="${k}" inputmode="decimal" value="${String(T[k]).replace(".", ",")}" step="${step}"><span>${unit}</span></div></div>`;
  view.innerHTML = `
    <h1>Réglages</h1>

    <div class="card">
      <h2>Mes objectifs</h2>
      <div class="targets">
        ${field("kcal", "Kcal / jour", "kcal")}
        ${field("meals", "Repas corrects", "/ sem.")}
        ${field("pullups", "Tractions", "/ sem.")}
        ${field("steps", "Pas / jour", "pas")}
        ${field("sleep", "Sommeil", "h / nuit")}
      </div>
      <p class="muted small" style="margin:8px 0 0">Enregistré dès que tu quittes le champ.</p>
    </div>

    <div class="card">
      <h2>Sauvegarde</h2>
      <p class="muted small">Tes données sont <strong>uniquement sur ce téléphone</strong>. Exporte-les régulièrement (Fichiers ou iCloud Drive) : c'est ce fichier qui te permet de tout récupérer si tu changes de téléphone ou si le navigateur efface ses données.</p>
      <p class="small" style="margin:0 0 10px">${n === null ? "Jamais sauvegardé." : n === 0 ? "Dernière sauvegarde : aujourd'hui." : `Dernière sauvegarde : il y a ${n} jour${n > 1 ? "s" : ""}.`}</p>
      <button class="primary block" id="exp">Exporter mes données (.json)</button>
      <label class="btn block" style="margin-top:8px">Importer une sauvegarde<input type="file" id="imp" accept="application/json,.json" hidden></label>
      <p class="muted small" style="margin:8px 0 0">L'import remplace toutes les données actuelles par celles du fichier.</p>
    </div>

    <div class="card">
      <h2>Tour de taille <span class="muted small">(1 fois / mois, au nombril, le matin)</span></h2>
      <div class="row">
        <input id="t-date" type="date" value="${today()}" style="flex:1.3">
        <input id="t-val" inputmode="decimal" placeholder="cm" style="flex:1">
        <button class="primary" id="t-add">OK</button>
      </div>
      <ul class="list" style="margin-top:8px">
        ${waist.slice().reverse().map(x => `<li><span>${fmtDate(x.date, { day: "numeric", month: "long", year: "numeric" })}</span><strong>${num(x.cm)} cm</strong><button class="ghost danger" data-delt="${x.date}" aria-label="Supprimer">${icon("x")}</button></li>`).join("") || `<li class="muted">Aucune mesure</li>`}
      </ul>
    </div>

    <div class="card">
      <h2>Installer sur le téléphone</h2>
      <p class="muted small" style="margin:0">iPhone : dans Safari, bouton <strong>Partager</strong> puis <strong>Sur l'écran d'accueil</strong>. Android : menu ⋮ de Chrome puis <strong>Installer l'application</strong>. Une fois installée, l'appli marche sans connexion et le téléphone garde mieux ses données.</p>
    </div>
  `;

  view.querySelectorAll("[data-target]").forEach(inp => inp.addEventListener("change", async () => {
    const v = parseNum(inp.value);
    if (v == null || v <= 0) return toast("Entre un nombre positif", true);
    await api("/api/settings", { method: "PUT", body: { targets: { [inp.dataset.target]: v } } });
    toast("Objectif enregistré");
  }));
  $("#exp").onclick = () => { exportJson(); toast("Sauvegarde téléchargée"); renderPlus(); };
  $("#imp").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (hasData() && !confirm("Remplacer toutes les données actuelles par celles de ce fichier ?")) return;
    try { await importJson(f); toast("Sauvegarde importée"); renderPlus(); }
    catch (err) { toast(err.message, true); }
  };
  $("#t-add").onclick = async () => {
    const cm = parseNum($("#t-val").value);
    if (cm == null) return toast("Entre une mesure", true);
    await api("/api/waist", { method: "PUT", body: { date: $("#t-date").value, cm } });
    toast("Mesure enregistrée"); renderPlus();
  };
  view.querySelectorAll("[data-delt]").forEach(b => (b.onclick = async () => {
    await api("/api/waist/" + b.dataset.delt, { method: "DELETE" });
    renderPlus();
  }));
}

// mode hors connexion (service worker) : seulement en https ou localhost
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

go("home");
