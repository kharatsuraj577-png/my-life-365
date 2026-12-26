import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, query, orderBy, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDDOGY4wn2YhtEkcH8jzbwlQADTp1NlVps",
  authDomain: "my-life-365-b29ae.firebaseapp.com",
  databaseURL: "https://my-life-365-b29ae-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "my-life-365-b29ae",
  storageBucket: "my-life-365-b29ae.firebasestorage.app",
  messagingSenderId: "260360286057",
  appId: "1:260360286057:web:a3511a1e6f4dbc0eb957f8",
  measurementId: "G-E76H2XHPSB"
};

/* An older service worker may still serve the previous index.html from its cache.
   If this script finds itself on that old page, clear the stale cache once and reload. */
if (!document.getElementById("appShell")) {
  (async () => {
    if (sessionStorage.getItem("ml365-upgraded")) return;
    sessionStorage.setItem("ml365-upgraded", "1");
    try {
      if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
      if ("serviceWorker" in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    } catch (e) {}
    location.reload();
  })();
  throw new Error("MY LIFE 365: refreshing to the new version");
}

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const $$ = sel => [...document.querySelectorAll(sel)];

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, "0");
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local date, not UTC
const today = isoDate(new Date());
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthName = (y, m, opts = { month: "long", year: "numeric" }) => new Date(y, m, 1).toLocaleDateString("en-IN", opts);
const prettyDate = s => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
const money = n => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n || 0);
const compact = n => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function message(id, text, kind = "") { const el = $(id); el.textContent = text; el.dataset.kind = kind; }
let toastTimer;
function toast(text) { const t = $("toast"); t.textContent = text; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400); }

function animateMoney(el, value) {
  const from = Number(el.dataset.v || 0); el.dataset.v = value; el.classList.remove("skeleton-text");
  if (reduceMotion || from === value) { el.textContent = money(value); return; }
  const start = performance.now(), dur = 700;
  const step = t => { const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = money(from + (value - from) * e); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- state ---------- */
let currentUser = null, records = [], staffRecs = [], loaded = false;
const now = new Date();
let repY = now.getFullYear(), repM = now.getMonth();
let calY = now.getFullYear(), calM = now.getMonth();
let historyFilter = "all";

["attDate", "moneyDate", "workDate", "outingDate"].forEach(id => $(id).value = today);
$("todayText").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
const hr = now.getHours();
$("greeting").textContent = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";

/* ---------- auth ---------- */
const authErrors = {
  "auth/invalid-email": "कृपया योग्य email टाका.",
  "auth/missing-password": "कृपया password टाका.",
  "auth/weak-password": "Password किमान 6 अक्षरांचा असावा.",
  "auth/email-already-in-use": "हा email आधीच वापरला आहे. Login करा.",
  "auth/invalid-credential": "Email किंवा password चुकीचा आहे.",
  "auth/wrong-password": "Email किंवा password चुकीचा आहे.",
  "auth/user-not-found": "या email साठी account नाही.",
  "auth/too-many-requests": "खूप प्रयत्न झाले. थोड्या वेळाने पुन्हा प्रयत्न करा.",
  "auth/network-request-failed": "Network error. Internet तपासा."
};
const authError = e => authErrors[e.code] || e.message;
function busy(btn, on) { btn.disabled = on; btn.classList.toggle("loading", on); }

$("authForm").onsubmit = async ev => {
  ev.preventDefault(); const btn = $("loginBtn"); busy(btn, true);
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); message("authMsg", "Logged in ✓", "ok"); }
  catch (e) { message("authMsg", authError(e), "err"); }
  finally { busy(btn, false); }
};
$("signupBtn").onclick = async () => {
  const btn = $("signupBtn"); busy(btn, true);
  try { await createUserWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); message("authMsg", "Account created ✓", "ok"); }
  catch (e) { message("authMsg", authError(e), "err"); }
  finally { busy(btn, false); }
};
$("resetBtn").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) return message("authMsg", "Password reset साठी आधी email टाका.", "err");
  try { await sendPasswordResetEmail(auth, email); message("authMsg", "Password reset link email वर पाठवली ✓", "ok"); }
  catch (e) { message("authMsg", authError(e), "err"); }
};
$("togglePw").onclick = () => { const p = $("password"), show = p.type === "password"; p.type = show ? "text" : "password"; $("togglePw").setAttribute("aria-label", show ? "Hide password" : "Show password"); };
$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  currentUser = user;
  $("boot").classList.add("gone");
  $("authView").hidden = !!user;
  $("appShell").hidden = !user;
  $("userLabel").textContent = user ? user.email : "";
  if (user) { message("authMsg", ""); $("password").value = ""; showTab("home"); renderAll(); await loadRecords(); }
  else { records = []; staffRecs = []; loaded = false; closeEmp(); }
});

/* ---------- save / load (Firestore: users/{uid}/records) ---------- */
async function saveRecord(data, msgId, btn) {
  if (!currentUser) return false;
  if (btn) busy(btn, true);
  try {
    await addDoc(collection(db, "users", currentUser.uid, "records"), { ...data, createdAt: serverTimestamp() });
    message(msgId, "Saved successfully ✓", "ok"); toast("Saved successfully");
    await loadRecords();
    return true;
  } catch (e) { message(msgId, "Save failed: " + e.message, "err"); return false; }
  finally { if (btn) busy(btn, false); }
}

async function loadRecords() {
  if (!currentUser) return;
  const btn = $("refreshBtn"); btn.classList.add("spin");
  try {
    const q = query(collection(db, "users", currentUser.uid, "records"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const isStaff = r => String(r.type).startsWith("staff");
    records = all.filter(r => !isStaff(r)); staffRecs = all.filter(isStaff);
    loaded = true;
    renderAll();
  } catch (e) {
    $("historyList").innerHTML = `<p class="msg" data-kind="err">Could not load records: ${escapeHtml(e.message)}</p>`;
    toast("Could not load records. Tap Refresh in History.");
  } finally { btn.classList.remove("spin"); }
}
$("refreshBtn").onclick = loadRecords;

/* ---------- forms ---------- */
function requireDate(id, msgId) { if (!$(id).value) { message(msgId, "कृपया तारीख निवडा.", "err"); return false; } return true; }

const alreadyMarked = status => { const r = attendanceMap()[$("attDate").value]; if (r?.status !== status) return false; message("attMsg", `या तारखेला ${status} आधीच नोंदवले आहे.`, "err"); return true; };

$("presentBtn").onclick = () => { if (requireDate("attDate", "attMsg") && !alreadyMarked("Present")) saveRecord({ type: "attendance", status: "Present", date: $("attDate").value, checkIn: new Date().toISOString() }, "attMsg", $("presentBtn")); };
$("absentBtn").onclick = () => { if (requireDate("attDate", "attMsg") && !alreadyMarked("Absent")) saveRecord({ type: "attendance", status: "Absent", date: $("attDate").value }, "attMsg", $("absentBtn")); };
$("attDate").onchange = () => { const v = $("attDate").value; if (v) { const [y, m] = v.split("-").map(Number); calY = y; calM = m - 1; } renderCalendar(); };

const moneyType = () => document.querySelector('input[name="moneyType"]:checked').value;
$("saveMoney").onclick = async () => {
  const amount = Number($("moneyAmount").value);
  if (!(amount > 0)) return message("moneyMsg", "कृपया योग्य रक्कम टाका.", "err");
  if (!requireDate("moneyDate", "moneyMsg")) return;
  const ok = await saveRecord({ type: moneyType(), amount, note: $("moneyNote").value.trim(), date: $("moneyDate").value }, "moneyMsg", $("saveMoney"));
  if (ok) { $("moneyAmount").value = ""; $("moneyNote").value = ""; }
};
$$('input[name="moneyType"]').forEach(r => r.onchange = () => $("saveMoney").textContent = moneyType() === "income" ? "Save income" : "Save expense");

$("saveWork").onclick = async () => {
  if (!$("workText").value.trim()) return message("workMsg", "कामाची माहिती लिहा.", "err");
  if (!requireDate("workDate", "workMsg")) return;
  const ok = await saveRecord({ type: "work", details: $("workText").value.trim(), date: $("workDate").value }, "workMsg", $("saveWork"));
  if (ok) $("workText").value = "";
};
$("saveOuting").onclick = async () => {
  if (!$("outingPlace").value.trim()) return message("outingMsg", "ठिकाण लिहा.", "err");
  if (!requireDate("outingDate", "outingMsg")) return;
  const ok = await saveRecord({ type: "outing", place: $("outingPlace").value.trim(), details: $("outingText").value.trim(), date: $("outingDate").value }, "outingMsg", $("saveOuting"));
  if (ok) { $("outingPlace").value = ""; $("outingText").value = ""; }
};

function setNoteKind(kind) {
  const r = document.querySelector(`input[name="noteKind"][value="${kind}"]`); if (r) r.checked = true;
  $("work").hidden = kind !== "work"; $("outing").hidden = kind !== "outing";
}
$$('input[name="noteKind"]').forEach(r => r.onchange = () => setNoteKind(r.value));

/* ---------- navigation ---------- */
function showTab(name) {
  $$("#tabs button").forEach(b => { const on = b.dataset.tab === name; b.classList.toggle("active", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  $$(".tab").forEach(t => { const on = t.id === name; t.hidden = !on; if (on) { t.classList.remove("enter"); void t.offsetWidth; t.classList.add("enter"); } });
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  if (name === "history") renderHistory();
}
$$("#tabs button").forEach(btn => btn.onclick = () => showTab(btn.dataset.tab));
document.addEventListener("click", e => {
  const b = e.target.closest("[data-go]"); if (!b) return;
  if (b.dataset.money) { document.querySelector(`input[name="moneyType"][value="${b.dataset.money}"]`).checked = true; $("saveMoney").textContent = b.dataset.money === "income" ? "Save income" : "Save expense"; }
  if (b.dataset.note) setNoteKind(b.dataset.note);
  showTab(b.dataset.go);
});

/* ---------- derived data ---------- */
const sum = (list, type) => list.filter(r => r.type === type).reduce((s, r) => s + (Number(r.amount) || 0), 0);
const inMonth = (r, y, m) => typeof r.date === "string" && r.date.startsWith(`${y}-${pad(m + 1)}`);
// Latest attendance record per date wins (records are sorted newest first).
function attendanceMap() { const map = {}; for (const r of records) if (r.type === "attendance" && r.date && !map[r.date]) map[r.date] = r; return map; }

/* ---------- rendering ---------- */
function renderAll() { renderSummary(); renderReport(); renderCalendar(); renderMoneyList(); renderNoteLists(); renderRecent(); renderHistory(); renderStaff(); }

function renderSummary() {
  const income = sum(records, "income"), expense = sum(records, "expense");
  animateMoney($("incomeTotal"), income); animateMoney($("expenseTotal"), expense); animateMoney($("balanceTotal"), income - expense);
  const mine = records.filter(r => inMonth(r, now.getFullYear(), now.getMonth()));
  const mi = sum(mine, "income"), me = sum(mine, "expense");
  $("monthIncomeMini").textContent = money(mi); $("monthExpenseMini").textContent = money(me); $("monthNetHero").textContent = money(mi - me);
  const t = attendanceMap()[today];
  const pill = $("todayStatus");
  pill.textContent = t ? `Today · ${t.status}` : "Today · not marked";
  pill.dataset.state = t ? t.status.toLowerCase() : "";
}

function renderReport() {
  $("reportMonthLabel").textContent = monthName(repY, repM);
  const list = records.filter(r => inMonth(r, repY, repM));
  const inc = sum(list, "income"), exp = sum(list, "expense");
  $("repIncome").textContent = money(inc); $("repExpense").textContent = money(exp);
  const net = $("repNet"); net.textContent = money(inc - exp); net.dataset.sign = inc - exp < 0 ? "neg" : "pos";
  const att = attendanceMap();
  const prefix = `${repY}-${pad(repM + 1)}`;
  const days = Object.values(att).filter(r => r.date.startsWith(prefix));
  const present = days.filter(r => r.status === "Present").length, absent = days.filter(r => r.status === "Absent").length;
  $("repPresent").textContent = present; $("repAbsent").textContent = absent;
  $("repNotes").textContent = `${list.filter(r => r.type === "work").length} · ${list.filter(r => r.type === "outing").length}`;

  // attendance meter: present / absent / not marked across days elapsed in the month
  const dim = new Date(repY, repM + 1, 0).getDate();
  const isCur = repY === now.getFullYear() && repM === now.getMonth();
  const isFuture = new Date(repY, repM, 1) > now;
  const span = isFuture ? 0 : isCur ? now.getDate() : dim;
  const unmarked = Math.max(0, span - present - absent);
  const total = present + absent + unmarked;
  $("repRate").textContent = present + absent ? `${Math.round(present / (present + absent) * 100)}% present` : "No attendance yet";
  const seg = (n, cls, label) => n ? `<span class="seg ${cls}" style="flex:${n}" title="${label}: ${n} day${n > 1 ? "s" : ""}"></span>` : "";
  $("attMeter").innerHTML = total ? seg(present, "present", "Present") + seg(absent, "absent", "Absent") + seg(unmarked, "unmarked", "Not marked") : `<span class="seg unmarked" style="flex:1"></span>`;
  $("attMeter").setAttribute("aria-label", `Present ${present}, Absent ${absent}, Not marked ${unmarked}`);
  $("attMeterLegend").innerHTML = `<li class="present"><svg><use href="#i-check"/></svg>Present <b>${present}</b></li><li class="absent"><svg><use href="#i-x"/></svg>Absent <b>${absent}</b></li><li class="unmarked"><i></i>Not marked <b>${unmarked}</b></li>`;

  renderMoneyChart();

  // top expenses by detail text
  const groups = {};
  list.filter(r => r.type === "expense").forEach(r => { const k = (r.note || "Other").trim() || "Other"; groups[k] = (groups[k] || 0) + (Number(r.amount) || 0); });
  const top = Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top.length ? top[0][1] : 1;
  $("topExpenses").innerHTML = top.length ? top.map(([k, v]) => `<li><div class="top-row"><span>${escapeHtml(k)}</span><b>${money(v)}</b></div><div class="top-bar"><i style="transform:scaleX(${(v / max).toFixed(3)})"></i></div></li>`).join("")
    : `<li class="empty-line">या महिन्यात अजून खर्च नोंदवलेला नाही.</li>`;
}

function renderMoneyChart() {
  const months = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(repY, repM - i, 1); months.push({ y: d.getFullYear(), m: d.getMonth() }); }
  const data = months.map(({ y, m }) => { const l = records.filter(r => inMonth(r, y, m)); return { y, m, inc: sum(l, "income"), exp: sum(l, "expense") }; });
  const rawMax = Math.max(0, ...data.map(d => Math.max(d.inc, d.exp)));
  const niceMax = (() => { if (!rawMax) return 1000; const p = Math.pow(10, Math.floor(Math.log10(rawMax))); const f = rawMax / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; })();
  const W = 340, H = 190, L = 40, R = 6, T = 14, B = 26, pw = W - L - R, ph = H - T - B, band = pw / 6, bw = Math.min(14, band / 2 - 4);
  const yv = v => T + ph - (v / niceMax) * ph;
  let g = "";
  for (let i = 0; i <= 4; i++) { const v = niceMax * i / 4, y = yv(v); g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text class="tick" x="${L - 6}" y="${y + 3.5}" text-anchor="end">${v >= 10000 ? compact(v) : Math.round(v).toLocaleString("en-IN")}</text>`; }
  const colBar = (x, v, cls, i) => { if (!v) return ""; const h = Math.max(2, (v / niceMax) * ph), y = T + ph - h, r = Math.min(4, h); return `<path class="bar ${cls}" style="animation-delay:${i * 50}ms" d="M${x},${T + ph} V${y + r} q0,-${r} ${r},-${r} h${bw - 2 * r} q${r},0 ${r},${r} V${T + ph} Z"/>`; };
  let bars = "", hits = "";
  data.forEach((d, i) => {
    const cx = L + band * i + band / 2;
    bars += colBar(cx - bw - 1, d.inc, "inc", i) + colBar(cx + 1, d.exp, "exp", i);
    const sel = i === 5 ? " sel" : "";
    bars += `<text class="xlab${sel}" x="${cx}" y="${H - 8}" text-anchor="middle">${monthName(d.y, d.m, { month: "short" })}</text>`;
    hits += `<rect class="hit" data-i="${i}" x="${L + band * i}" y="${T}" width="${band}" height="${ph}" tabindex="0" aria-label="${monthName(d.y, d.m)}: income ${money(d.inc)}, expense ${money(d.exp)}"/>`;
  });
  const sel = data[5];
  const label = sel.inc || sel.exp ? `<text class="dlabel" x="${L + band * 5 + band / 2}" y="${Math.max(10, yv(Math.max(sel.inc, sel.exp)) - 6)}" text-anchor="middle">${compact(sel.inc - sel.exp)} net</text>` : "";
  const empty = !rawMax ? `<text class="tick" x="${L + pw / 2}" y="${T + ph / 2}" text-anchor="middle">No income or expense in these months</text>` : "";
  const host = $("moneyChart");
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Income and expense, last six months">${g}<line class="base" x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}"/>${bars}${label}${empty}${hits}</svg><div class="tip" hidden></div>`;
  const tip = host.querySelector(".tip");
  const show = el => { const d = data[+el.dataset.i]; tip.innerHTML = `<b>${monthName(d.y, d.m)}</b><span><i class="sw sw-income"></i>Income <em>${money(d.inc)}</em></span><span><i class="sw sw-expense"></i>Expense <em>${money(d.exp)}</em></span><span class="net">Net <em>${money(d.inc - d.exp)}</em></span>`; tip.hidden = false; const box = host.getBoundingClientRect(), r = el.getBoundingClientRect(); const x = r.left - box.left + r.width / 2; tip.style.left = Math.min(Math.max(x, 80), box.width - 80) + "px"; host.querySelectorAll(".hit").forEach(h => h.classList.toggle("on", h === el)); };
  const hide = () => { tip.hidden = true; host.querySelectorAll(".hit").forEach(h => h.classList.remove("on")); };
  host.querySelectorAll(".hit").forEach(h => { h.addEventListener("pointerenter", () => show(h)); h.addEventListener("click", () => show(h)); h.addEventListener("focus", () => show(h)); h.addEventListener("blur", hide); });
  host.querySelector("svg").addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hide(); });
  $("moneyTable").innerHTML = `<table><thead><tr><th>Month</th><th>Income</th><th>Expense</th><th>Net</th></tr></thead><tbody>${data.map(d => `<tr><td>${monthName(d.y, d.m, { month: "short", year: "2-digit" })}</td><td>${money(d.inc)}</td><td>${money(d.exp)}</td><td>${money(d.inc - d.exp)}</td></tr>`).join("")}</tbody></table>`;
}
$("repPrev").onclick = () => { repM--; if (repM < 0) { repM = 11; repY--; } renderReport(); };
$("repNext").onclick = () => { repM++; if (repM > 11) { repM = 0; repY++; } renderReport(); };

function renderCalendar() {
  $("calLabel").textContent = monthName(calY, calM);
  const att = attendanceMap();
  const first = new Date(calY, calM, 1), dim = new Date(calY, calM + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const sel = $("attDate").value;
  let html = "", p = 0, a = 0;
  for (let i = 0; i < lead; i++) html += `<span class="cal-day blank"></span>`;
  for (let d = 1; d <= dim; d++) {
    const key = `${calY}-${pad(calM + 1)}-${pad(d)}`, r = att[key];
    const st = r ? r.status.toLowerCase() : "";
    if (st === "present") p++; if (st === "absent") a++;
    const cls = ["cal-day", st, key === today ? "today" : "", key === sel ? "selected" : "", key > today ? "future" : ""].join(" ");
    html += `<button class="${cls}" data-date="${key}" style="--i:${d}" aria-label="${prettyDate(key)}${r ? ": " + r.status : ""}">${d}${st ? `<i class="dot"></i>` : ""}</button>`;
  }
  $("calGrid").innerHTML = html;
  $("calPresent").textContent = p; $("calAbsent").textContent = a;
  const cur = att[sel];
  $("attCurrent").innerHTML = sel ? (cur ? `<span class="status-chip ${cur.status.toLowerCase()}"><svg><use href="#${cur.status === "Present" ? "i-check" : "i-x"}"/></svg>${cur.status}</span> ${escapeHtml(prettyDate(sel))}${cur.checkIn ? ` · check-in ${new Date(cur.checkIn).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}` : `<span class="status-chip none">Not marked</span> ${escapeHtml(prettyDate(sel))}`) : "";
}
$("calGrid").onclick = e => { const b = e.target.closest("[data-date]"); if (!b) return; $("attDate").value = b.dataset.date; message("attMsg", ""); renderCalendar(); };
$("calPrev").onclick = () => { calM--; if (calM < 0) { calM = 11; calY--; } renderCalendar(); };
$("calNext").onclick = () => { calM++; if (calM > 11) { calM = 0; calY++; } renderCalendar(); };

/* ---------- record lists ---------- */
const typeMeta = {
  attendance: { icon: "i-cal", label: "Attendance" },
  income: { icon: "i-up", label: "Income" },
  expense: { icon: "i-down", label: "Expense" },
  work: { icon: "i-brief", label: "Work" },
  outing: { icon: "i-pin", label: "Outing" }
};
function recordTitle(r) {
  return r.type === "attendance" ? r.status : r.type === "income" ? "Income " + money(r.amount) : r.type === "expense" ? "Expense " + money(r.amount) : r.type === "work" ? "Work note" : "Outing: " + (r.place || "");
}
function recordItem(r) {
  const meta = typeMeta[r.type] || { icon: "i-note", label: r.type || "record" };
  const variant = r.type === "attendance" ? (r.status || "").toLowerCase() : r.type;
  const detail = r.note || r.details || "";
  const amount = r.type === "income" || r.type === "expense" ? `<b class="amt ${r.type}">${r.type === "income" ? "+" : "−"}${money(r.amount)}</b>` : "";
  const title = r.type === "income" || r.type === "expense" ? (r.note || meta.label) : recordTitle(r);
  const sub = [prettyDate(r.date), r.type === "income" || r.type === "expense" ? meta.label : detail].filter(Boolean).join(" · ");
  return `<article class="record"><span class="rec-icon ${escapeHtml(variant)}"><svg><use href="#${meta.icon}"/></svg></span><div class="rec-body"><strong>${escapeHtml(title)}</strong><span class="muted">${escapeHtml(sub)}</span></div>${amount}</article>`;
}
const skeleton = n => `<div class="skel-list">${'<div class="skel-row"><i></i><span><b></b><b></b></span></div>'.repeat(n)}</div>`;
const emptyState = (text, go, cta) => !loaded ? skeleton(3) : `<div class="empty"><svg><use href="#i-note"/></svg><p>${text}</p>${go ? `<button class="btn btn-soft btn-sm" data-go="${go}">${cta}</button>` : ""}</div>`;

function renderRecent() {
  const list = records.slice(0, 5);
  $("recentList").innerHTML = list.length ? list.map(recordItem).join("") : emptyState("अजून कोणतीही नोंद नाही. आजची attendance नोंदवून सुरुवात करा.", "attendance", "Mark attendance");
}
function renderMoneyList() {
  const list = records.filter(r => (r.type === "income" || r.type === "expense") && inMonth(r, now.getFullYear(), now.getMonth()));
  const net = sum(list, "income") - sum(list, "expense");
  $("moneyMonthNet").textContent = list.length ? `Net ${money(net)}` : "";
  $("moneyList").innerHTML = list.length ? list.map(recordItem).join("") : emptyState("या महिन्यात अजून व्यवहार नाही.");
}
function renderNoteLists() {
  const w = records.filter(r => r.type === "work").slice(0, 6), o = records.filter(r => r.type === "outing").slice(0, 6);
  $("workList").innerHTML = w.length ? w.map(r => `<article class="note"><time>${escapeHtml(prettyDate(r.date))}</time><p>${escapeHtml(r.details)}</p></article>`).join("") : emptyState("अजून work note नाही.");
  $("outingList").innerHTML = o.length ? o.map(r => `<article class="note"><time>${escapeHtml(prettyDate(r.date))}</time><h4><svg><use href="#i-pin"/></svg>${escapeHtml(r.place)}</h4>${r.details ? `<p>${escapeHtml(r.details)}</p>` : ""}</article>`).join("") : emptyState("अजून outing नोंदवलेले नाही.");
}
function renderHistory() {
  const host = $("historyList");
  if (!records.length) { host.innerHTML = emptyState("अजून कोणतीही नोंद नाही."); return; }
  const q = $("historySearch").value.trim().toLowerCase();
  const list = records.filter(r => (historyFilter === "all" || r.type === historyFilter) && (!q || [r.type, r.status, r.note, r.details, r.place, r.date, r.amount].join(" ").toLowerCase().includes(q)));
  list.sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))); // newest date first; same-day keeps newest-saved first
  if (!list.length) { host.innerHTML = emptyState("या filter साठी नोंद सापडली नाही."); return; }
  const groups = new Map();
  list.forEach(r => { const k = (r.date || "").slice(0, 7) || "—"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  host.innerHTML = [...groups].map(([k, items]) => { const [y, m] = k.split("-").map(Number); const head = y && m ? monthName(y, m - 1) : "Undated"; return `<section class="hist-group"><h3>${head}<span>${items.length}</span></h3><div class="rec-list card flat">${items.map(recordItem).join("")}</div></section>`; }).join("");
}
$("historySearch").oninput = renderHistory;
$("historyFilters").onclick = e => { const c = e.target.closest("[data-filter]"); if (!c) return; historyFilter = c.dataset.filter; $$("#historyFilters .chip").forEach(x => x.classList.toggle("active", x === c)); renderHistory(); };

/* ---------- staff ----------
   Append-only, in the same users/{uid}/records collection, so existing data is never changed.
   The newest record wins (lists are sorted newest first). */
const FREE_LIMIT = 2;
let stY = now.getFullYear(), stM = now.getMonth(), selEmp = null, editEmp = null;
$("saDate").value = today; $("spDate").value = today;

function employees() {
  const map = new Map();
  for (const r of staffRecs) if (r.type === "staffEmp" && !map.has(r.empId)) map.set(r.empId, r);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function empAttendance(id) {
  const map = {};
  for (const r of staffRecs) if (r.type === "staffAtt" && r.empId === id && !map[r.date]) map[r.date] = r.status;
  return map;
}
function empPayments(id, prefix) {
  const gone = new Set(staffRecs.filter(r => r.type === "staffVoid").map(r => r.ref));
  return staffRecs.filter(r => r.type === "staffPay" && r.empId === id && !gone.has(r.id) && r.date.startsWith(prefix)).sort((a, b) => b.date.localeCompare(a.date));
}
const total = list => list.reduce((s, r) => s + Number(r.amount), 0);
const empData = (e, changes) => ({ type: "staffEmp", empId: e.empId, name: e.name, mobile: e.mobile, joinDate: e.joinDate, salary: e.salary, active: e.active, date: today, ...changes });
const limitHit = () => employees().filter(e => e.active).length >= FREE_LIMIT;
const limitText = `Free plan मध्ये फक्त ${FREE_LIMIT} active कामगार.`;

function renderStaff() {
  const prefix = `${stY}-${pad(stM + 1)}`, end = `${prefix}-31`;
  $("stMonth").textContent = monthName(stY, stM);
  const all = employees();
  let salary = 0, paid = 0;
  for (const e of all) {
    const p = total(empPayments(e.empId, prefix));
    if (e.active && e.joinDate <= end) { salary += e.salary; paid += p; }
  }
  $("stSalary").textContent = money(salary); $("stPaid").textContent = money(paid); $("stDue").textContent = money(salary - paid);
  const q = $("empSearch").value.trim().toLowerCase();
  const list = all.filter(e => !q || `${e.name} ${e.mobile}`.toLowerCase().includes(q));
  $("empList").innerHTML = list.length ? list.map(e => `<button class="record emp-row" data-emp="${escapeHtml(e.empId)}"><span class="rec-icon"><svg><use href="#i-users"/></svg></span><span class="rec-body"><strong>${escapeHtml(e.name)}</strong><span class="muted">${e.active ? "Active" : "Inactive"} · ${money(e.salary)} / month</span></span></button>`).join("")
    : emptyState(all.length ? "कामगार सापडला नाही." : "अजून कामगार नाही. पहिला कामगार जोडा.");
  renderEmp();
}

function renderEmp() {
  const e = employees().find(x => x.empId === selEmp);
  $("empDetail").hidden = !e;
  if (!e) return;
  const prefix = `${stY}-${pad(stM + 1)}`;
  $("detName").textContent = e.name;
  $("detInfo").textContent = `${e.mobile || "No mobile"} · Joined ${prettyDate(e.joinDate)} · ${money(e.salary)} / month`;
  $("detToggle").textContent = e.active ? "Deactivate" : "Reactivate";
  const att = empAttendance(e.empId);
  $$("#saButtons button").forEach(b => b.classList.toggle("on", att[$("saDate").value] === b.dataset.st));
  const days = Object.entries(att).filter(([d]) => d.startsWith(prefix)).sort().reverse();
  const count = s => days.filter(([, v]) => v === s).length;
  $("saTotals").textContent = `${monthName(stY, stM)}: Present ${count("Present")} · Absent ${count("Absent")} · Half-day ${count("Half-day")} · Leave ${count("Leave")}`;
  $("saList").innerHTML = days.map(([d, s]) => `<div class="record"><div class="rec-body"><strong>${escapeHtml(s)}</strong><span class="muted">${escapeHtml(prettyDate(d))}</span></div></div>`).join("");
  const pays = empPayments(e.empId, prefix);
  const adv = total(pays.filter(r => r.kind === "advance")), sal = total(pays.filter(r => r.kind === "salary"));
  $("spSummary").textContent = `Salary ${money(e.salary)} − Advance ${money(adv)} − Paid ${money(sal)} = Remaining ${money(e.salary - adv - sal)}`;
  $("spList").innerHTML = pays.map(r => `<div class="record"><div class="rec-body"><strong>${r.kind === "advance" ? "Advance" : "Salary paid"} ${money(r.amount)}</strong><span class="muted">${escapeHtml([prettyDate(r.date), r.note].filter(Boolean).join(" · "))}</span></div><button class="link-btn" data-void="${escapeHtml(r.id)}">Cancel</button></div>`).join("");
}

function openForm(e) {
  editEmp = e ? e.empId : null;
  $("empFormCard").hidden = false; $("empFormTitle").textContent = e ? "Edit employee" : "Add employee";
  $("empName").value = e ? e.name : ""; $("empMobile").value = e ? e.mobile : ""; $("empJoin").value = e ? e.joinDate : today; $("empSalary").value = e ? e.salary : "";
  message("empMsg", ""); $("empFormCard").scrollIntoView({ block: "start" });
}
function closeEmp() { selEmp = null; editEmp = null; $("empFormCard").hidden = true; $("empDetail").hidden = true; }
$("empNew").onclick = () => {
  if (!loaded) return message("empListMsg", "नोंदी लोड होत आहेत, थोडं थांबा.", "err");
  if (limitHit()) return message("empListMsg", limitText, "err");
  message("empListMsg", ""); openForm(null);
};
$("empCancel").onclick = () => $("empFormCard").hidden = true;
$("empSave").onclick = async () => {
  const name = $("empName").value.trim(), mobile = $("empMobile").value.trim(), joinDate = $("empJoin").value, raw = $("empSalary").value, salary = Number(raw);
  if (!name) return message("empMsg", "नाव लिहा.", "err");
  if (mobile && !/^\d{10}$/.test(mobile)) return message("empMsg", "10 अंकी mobile number टाका.", "err");
  if (!requireDate("empJoin", "empMsg")) return;
  if (raw === "" || !(salary >= 0)) return message("empMsg", "पगार टाका.", "err");
  const old = employees().find(x => x.empId === editEmp);
  if (!old && limitHit()) return message("empMsg", limitText, "err");
  const e = { empId: old ? old.empId : crypto.randomUUID(), active: old ? old.active : true };
  if (await saveRecord(empData(e, { name, mobile, joinDate, salary }), "empMsg", $("empSave"))) $("empFormCard").hidden = true;
};
$("empList").onclick = ev => { const b = ev.target.closest("[data-emp]"); if (!b) return; selEmp = b.dataset.emp; $("empFormCard").hidden = true; message("saMsg", ""); message("spMsg", ""); renderEmp(); $("empDetail").scrollIntoView({ block: "start" }); };
$("empSearch").oninput = renderStaff;
$("detClose").onclick = () => { closeEmp(); };
$("detEdit").onclick = () => openForm(employees().find(x => x.empId === selEmp));
$("detToggle").onclick = () => {
  const e = employees().find(x => x.empId === selEmp);
  if (!e.active && limitHit()) return message("saMsg", limitText, "err");
  if (confirm(`${e.name}: ${e.active ? "Deactivate" : "Reactivate"}?`)) saveRecord(empData(e, { active: !e.active }), "saMsg", $("detToggle"));
};
$("saDate").onchange = renderEmp;
$("saButtons").onclick = ev => {
  const b = ev.target.closest("[data-st]"); if (!b || !requireDate("saDate", "saMsg")) return;
  const date = $("saDate").value, status = b.dataset.st;
  if (empAttendance(selEmp)[date] === status) return message("saMsg", "हीच नोंद आधीच आहे.", "err");
  saveRecord({ type: "staffAtt", empId: selEmp, status, date }, "saMsg", b);
};
$("spSave").onclick = async () => {
  const amount = Number($("spAmount").value);
  if (!(amount > 0)) return message("spMsg", "कृपया योग्य रक्कम टाका.", "err");
  if (!requireDate("spDate", "spMsg")) return;
  if (await saveRecord({ type: "staffPay", empId: selEmp, kind: $("spKind").value, amount, note: $("spNote").value.trim(), date: $("spDate").value }, "spMsg", $("spSave"))) { $("spAmount").value = ""; $("spNote").value = ""; }
};
$("spList").onclick = ev => { const b = ev.target.closest("[data-void]"); if (b && confirm("ही नोंद रद्द करायची?")) saveRecord({ type: "staffVoid", ref: b.dataset.void, date: today }, "spMsg", b); };
$("stPrev").onclick = () => { stM--; if (stM < 0) { stM = 11; stY--; } renderStaff(); };
$("stNext").onclick = () => { stM++; if (stM > 11) { stM = 0; stY++; } renderStaff(); };

if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));