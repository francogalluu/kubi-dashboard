const SUPABASE_URL = "https://edexcofhkiimbbricsys.supabase.co";
const SUPABASE_KEY = "sb_publishable_0Wqh4k_zDeQoUiLsCAR4NQ_fcoBrEmo";

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const loginScreen = document.getElementById("login-screen");
const recoveryScreen = document.getElementById("recovery-screen");
const appScreen = document.getElementById("app");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginButton = document.getElementById("login-button");
const forgotButton = document.getElementById("forgot-button");
const recoveryForm = document.getElementById("recovery-form");
const recoveryError = document.getElementById("recovery-error");
const recoveryButton = document.getElementById("recovery-button");
const logoutButton = document.getElementById("logout-button");
const tabs = document.querySelectorAll("nav.tabs button");
const panels = {
  notes: document.getElementById("panel-notes"),
  tasks: document.getElementById("panel-tasks"),
  expenses: document.getElementById("panel-expenses"),
  checkins: document.getElementById("panel-checkins"),
  routines: document.getElementById("panel-routines"),
};

const NOT_LOADED = { notes: false, tasks: false, expenses: false, checkins: false, routines: false };
let loaded = { ...NOT_LOADED };

const EXPENSE_LABELS = {
  food: "Comida", transport: "Transporte", entertainment: "Entretenimiento",
  health: "Salud", home: "Hogar", clothing: "Ropa", utilities: "Servicios",
  education: "Educación", groceries: "Almacén", other: "Otro",
};


function fmtMoney(amount, currency) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: currency || "ARS", maximumFractionDigits: 0 }).format(amount);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" });
}

function fmtDue(iso, precision) {
  if (!iso) return "";
  const d = new Date(iso);
  const date = d.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" });
  if (precision !== "time") return date;
  return `${date} ${d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}`;
}

function esc(s) {
  return (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function showApp() {
  loginScreen.classList.add("hidden");
  recoveryScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");
  await loadTab("notes");
}

function showLogin(message) {
  appScreen.classList.add("hidden");
  recoveryScreen.classList.add("hidden");
  loginScreen.classList.remove("hidden");
  loginError.textContent = message || "";
}

function showRecovery() {
  loginScreen.classList.add("hidden");
  appScreen.classList.add("hidden");
  recoveryScreen.classList.remove("hidden");
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginButton.disabled = true;
  loginError.textContent = "";
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  loginButton.disabled = false;
  if (error) {
    loginError.textContent = "No pudimos iniciar sesión. Revisá el email y la contraseña.";
    return;
  }
  loaded = { ...NOT_LOADED };
  showApp();
});

forgotButton.addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  if (!email) {
    loginError.textContent = "Escribí tu email arriba primero.";
    return;
  }
  loginError.textContent = "";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
  });
  loginError.textContent = error
    ? "No pudimos enviar el mail. Probá de nuevo en un rato."
    : "Listo, revisá tu mail para elegir una contraseña nueva.";
});

recoveryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  recoveryButton.disabled = true;
  recoveryError.textContent = "";
  const password = document.getElementById("new-password").value;
  const { error } = await supabase.auth.updateUser({ password });
  recoveryButton.disabled = false;
  if (error) {
    recoveryError.textContent = "No se pudo guardar. Probá con otra contraseña.";
    return;
  }
  showApp();
});

logoutButton.addEventListener("click", async () => {
  await supabase.auth.signOut();
  showLogin();
});

tabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabs.forEach((b) => b.classList.toggle("active", b === btn));
    Object.entries(panels).forEach(([name, el]) => el.classList.toggle("hidden", name !== btn.dataset.tab));
    loadTab(btn.dataset.tab);
  });
});

async function loadTab(name) {
  if (loaded[name]) return;
  loaded[name] = true;
  if (name === "notes") return renderNotes();
  if (name === "tasks") return renderTasks();
  if (name === "expenses") return renderExpenses();
  if (name === "checkins") return renderCheckins();
  if (name === "routines") return renderRoutines();
}

async function renderExpenses() {
  ensureExpenseShell();
  const list = document.getElementById("expense-list");
  list.innerHTML = '<div class="loading">Cargando gastos...</div>';
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) return (list.innerHTML = `<div class="empty">Error: ${esc(error.message)}</div>`);
  if (!data.length) return (list.innerHTML = '<div class="empty">Todavía no hay gastos guardados.</div>');

  const now = new Date();
  // Pesos only in the total and the breakdown: KUBI now saves "10 dólares"
  // as USD 10, and adding that to a peso total is wrong. Those still show
  // in the day-by-day list below, with their own currency.
  const thisMonth = data.filter((e) => {
    const d = new Date(e.created_at);
    return (e.currency || "ARS") === "ARS" && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const monthTotal = thisMonth.reduce((sum, e) => sum + Number(e.amount), 0);

  const summary = `
    <div class="card">
      <div class="row">
        <h3>Este mes</h3>
        <span class="date">${thisMonth.length} gasto${thisMonth.length === 1 ? "" : "s"}</span>
      </div>
      <p class="summary" style="font-size:22px;font-weight:700;color:var(--text);margin-top:8px">
        ${fmtMoney(monthTotal, "ARS")}
      </p>
    </div>`;

  // Scoped to this month, same as the total above -- "where did it go"
  // only makes sense against the total it's a slice of.
  list.innerHTML = summary + categoryBreakdown(thisMonth, monthTotal) + dayGroups(data);
}

function categoryBreakdown(expenses, total) {
  if (!total) return "";
  const byCategory = new Map();
  for (const e of expenses) {
    const key = e.category || "other";
    byCategory.set(key, (byCategory.get(key) || 0) + Number(e.amount));
  }
  const rows = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amount]) => {
      const pct = Math.round((amount / total) * 100);
      return `
        <div class="cat-row">
          <div class="cat-row-top">
            <span class="cat-name">${esc(EXPENSE_LABELS[cat] || cat)}</span>
            <span class="cat-amount">${fmtMoney(amount, "ARS")} · ${pct}%</span>
          </div>
          <div class="cat-bar"><div class="cat-bar-fill" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join("");
  return `<div class="card"><h3 class="card-title">Por categoría</h3>${rows}</div>`;
}

// Local calendar day, not a UTC one -- "hoy"/"ayer" has to match the day the
// person actually experienced, same reasoning as the firmware's own
// day-boundary math for reminders.
function dayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(iso) {
  const d = new Date(iso);
  const startOf = (dt) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOf(new Date()) - startOf(d)) / 86400000);
  if (diffDays === 0) return "Hoy";
  if (diffDays === 1) return "Ayer";
  return d.toLocaleDateString("es-AR", { weekday: "long", day: "2-digit", month: "short" });
}

function dayGroups(expenses) {
  // `expenses` is already newest-first, so grouping sequentially (a Map,
  // not a sort) keeps that same order across groups for free.
  const groups = new Map();
  for (const e of expenses) {
    const key = dayKey(e.created_at);
    if (!groups.has(key)) groups.set(key, { label: dayLabel(e.created_at), items: [], total: 0 });
    const g = groups.get(key);
    g.items.push(e);
    g.total += Number(e.amount);
  }
  return [...groups.values()]
    .map(
      (g) => `
        <div class="day-group">
          <div class="day-head">
            <span class="day-label">${esc(g.label)}</span>
            <span class="day-total">${fmtMoney(g.total, "ARS")}</span>
          </div>
          <div class="card day-card">
            ${g.items
              .map(
                (e) => `
                  <div class="expense-row">
                    <div class="expense-row-text">
                      <span class="expense-desc">${esc(e.description || EXPENSE_LABELS[e.category] || "Gasto")}</span>
                      <span class="badge">${esc(EXPENSE_LABELS[e.category] || e.category)}</span>
                    </div>
                    <span class="expense-amount">${fmtMoney(e.amount, e.currency)}</span>
                  </div>`
              )
              .join("")}
          </div>
        </div>`
    )
    .join("");
}

// ---------- cargar un gasto desde el celu ----------
//
// The web may INSERT into `expenses` (owner-only RLS policy + column grant,
// see server/sql/expenses_web_insert.sql in the kubi repo). It's the same
// table the server reads, so KUBI's totals, Gastos screen and answers pick
// the new row up with no server change. The form lives in its own node
// above the list, so reloading the list never wipes what's being typed.

function ensureExpenseShell() {
  if (document.getElementById("expense-list")) return;
  panels.expenses.innerHTML = `
    <div id="expense-add">
      <button type="button" class="add-expense-open" id="add-expense-open">
        <span aria-hidden="true">+</span> Cargar gasto
      </button>
    </div>
    <div class="visually-hidden" aria-live="polite" id="expense-status"></div>
    <div id="expense-list"></div>`;
  document.getElementById("add-expense-open").addEventListener("click", openExpenseForm);
}

function localISODate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "15.000" and "15000" are fifteen thousand pesos, "15,50" is fifteen and
// a half, "15k" / "15 lucas" is fifteen thousand -- how amounts get typed
// in Argentina. Returns NaN when it can't tell.
function parseAmount(raw) {
  let s = (raw || "").toLowerCase().replace(/[$\s]/g, "");
  let mult = 1;
  const k = s.match(/^(.*?)(k|lucas?|mil)$/);
  if (k) { s = k[1]; mult = 1000; }
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Math.round(Number(s) * mult * 100) / 100;
}

function openExpenseForm() {
  const box = document.getElementById("expense-add");
  const cats = Object.entries(EXPENSE_LABELS)
    .map(([key, label]) => `<option value="${esc(key)}"${key === "food" ? " selected" : ""}>${esc(label)}</option>`)
    .join("");
  box.innerHTML = `
    <form class="card expense-form" id="expense-form" novalidate>
      <div class="row">
        <h3>Nuevo gasto</h3>
        <button type="button" class="link-button" id="expense-cancel">Cancelar</button>
      </div>
      <label class="field">
        <span>Monto</span>
        <div class="amount-input">
          <select id="exp-currency" aria-label="Moneda">
            <option value="ARS" selected>$</option>
            <option value="USD">US$</option>
          </select>
          <input id="exp-amount" type="text" inputmode="decimal" placeholder="15.000" autocomplete="off" required />
        </div>
      </label>
      <label class="field">
        <span>Qué fue</span>
        <input id="exp-desc" type="text" placeholder="Almuerzo, nafta, Uber..." maxlength="80" autocomplete="off" />
      </label>
      <div class="field-row">
        <label class="field">
          <span>Categoría</span>
          <select id="exp-category">${cats}</select>
        </label>
        <label class="field">
          <span>Día</span>
          <input id="exp-date" type="date" value="${localISODate()}" max="${localISODate()}" required />
        </label>
      </div>
      <p class="form-error" id="expense-error" role="alert"></p>
      <button type="submit" class="primary" id="expense-save">Guardar gasto</button>
    </form>`;
  document.getElementById("expense-cancel").addEventListener("click", closeExpenseForm);
  document.getElementById("expense-form").addEventListener("submit", saveExpense);
  document.getElementById("exp-amount").focus();
}

function closeExpenseForm() {
  document.getElementById("expense-add").innerHTML = `
    <button type="button" class="add-expense-open" id="add-expense-open">
      <span aria-hidden="true">+</span> Cargar gasto
    </button>`;
  document.getElementById("add-expense-open").addEventListener("click", openExpenseForm);
}

async function saveExpense(e) {
  e.preventDefault();
  const errorEl = document.getElementById("expense-error");
  const saveBtn = document.getElementById("expense-save");
  const amount = parseAmount(document.getElementById("exp-amount").value);
  const day = document.getElementById("exp-date").value;
  errorEl.textContent = "";

  if (!(amount > 0)) {
    errorEl.textContent = "Poné un monto, por ejemplo 15.000";
    document.getElementById("exp-amount").focus();
    return;
  }
  if (!day || day > localISODate()) {
    errorEl.textContent = "Elegí un día de hoy para atrás";
    return;
  }

  const row = {
    amount,
    currency: document.getElementById("exp-currency").value,
    category: document.getElementById("exp-category").value,
    description: document.getElementById("exp-desc").value.trim() || null,
  };
  // Same rule as the server for "el viernes gasté...": a past day is saved
  // at noon local that day (safe from timezone edges); today is just now.
  if (day !== localISODate()) {
    const [y, m, d] = day.split("-").map(Number);
    row.created_at = new Date(y, m - 1, d, 12).toISOString();
  }

  saveBtn.disabled = true;
  saveBtn.textContent = "Guardando...";
  const { data, error } = await supabase.from("expenses").insert(row).select();
  if (error || !data?.length) {
    saveBtn.disabled = false;
    saveBtn.textContent = "Guardar gasto";
    errorEl.textContent = "No se pudo guardar, probá de nuevo";
    return;
  }
  closeExpenseForm();
  const label = row.description || EXPENSE_LABELS[row.category];
  const status = document.getElementById("expense-status");
  if (status) status.textContent = `Guardado: ${label} ${fmtMoney(amount, row.currency)}`;
  showToast(`Guardado: ${label} ${fmtMoney(amount, row.currency)}`);
  await renderExpenses();
}

let toastTimer;
function showToast(msg) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

const NOTE_KIND_LABELS = {
  thought: "Pensamientos", idea: "Ideas", task: "Tareas", event: "Eventos",
  decision: "Decisiones", question: "Preguntas", reference: "Referencias", expense: "Gastos",
};

function noteCard(n) {
  const tags = [...(n.topics || []), ...(n.people || []), ...(n.projects || [])]
    .map((t) => `<span class="tag">${esc(t)}</span>`)
    .join("");
  return `
    <div class="card">
      <div class="row">
        <h3>${esc(n.title || "(sin título)")}</h3>
        <span class="date">${fmtDate(n.created_at)}</span>
      </div>
      <p class="summary">${esc(n.summary || n.transcript || "")}</p>
      <span class="badge">${esc(n.kind || "nota")}</span>
      ${n.mood ? `<span class="badge">${esc(n.mood)}</span>` : ""}
      ${tags ? `<div class="tags">${tags}</div>` : ""}
    </div>`;
}

async function renderNotes() {
  panels.notes.innerHTML = '<div class="loading">Cargando notas...</div>';
  const { data, error } = await supabase
    .from("notes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return (panels.notes.innerHTML = `<div class="empty">Error: ${esc(error.message)}</div>`);
  if (!data.length) return (panels.notes.innerHTML = '<div class="empty">Todavía no hay notas guardadas.</div>');

  const kinds = [...new Set(data.map((n) => n.kind).filter(Boolean))];
  const chips = ["all", ...kinds]
    .map(
      (k) =>
        `<button class="chip${k === "all" ? " active" : ""}" data-kind="${esc(k)}">${
          k === "all" ? "Todas" : esc(NOTE_KIND_LABELS[k] || k)
        }</button>`
    )
    .join("");

  panels.notes.innerHTML = `<div class="chip-row">${chips}</div><div id="notes-list"></div>`;
  const list = document.getElementById("notes-list");
  list.innerHTML = data.map(noteCard).join("");

  panels.notes.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      panels.notes.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === chip));
      const kind = chip.dataset.kind;
      const filtered = kind === "all" ? data : data.filter((n) => n.kind === kind);
      list.innerHTML = filtered.length
        ? filtered.map(noteCard).join("")
        : '<div class="empty">No hay notas en esta categoría.</div>';
    });
  });
}

async function renderTasks() {
  panels.tasks.innerHTML = '<div class="loading">Cargando tareas...</div>';
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .order("done", { ascending: true })
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(400);
  if (error) return (panels.tasks.innerHTML = `<div class="empty">Error: ${esc(error.message)}</div>`);
  if (!data.length) return (panels.tasks.innerHTML = '<div class="empty">No hay tareas guardadas.</div>');

  taskState.items = data;
  drawTasks();
}

// ---------- marcar tareas como hechas ----------
//
// The web may UPDATE only `tasks.done` (RLS policy + column grant), so this
// is the one write the dashboard does. State lives here and the list is
// redrawn from it, no refetch: `busy` = request in flight (control
// disabled), `recent` = just marked, still shown in place with "Deshacer"
// until its timer moves it to the Hechas section, `errors` = inline message.
const UNDO_MS = 5000;
const taskState = { items: [], busy: new Set(), recent: new Map(), errors: new Map() };

function taskMeta(t) {
  return `${esc(t.type || "todo")}${t.due_at ? " · " + esc(fmtDue(t.due_at, t.due_precision)) : ""}`;
}

function taskRow(t) {
  const id = esc(String(t.id));
  const key = String(t.id);
  const busy = taskState.busy.has(key);
  const recent = taskState.recent.has(key);
  const err = taskState.errors.get(key);
  const errHtml = err ? `<p class="task-error" role="alert">${esc(err)}</p>` : "";
  const text = `
    <div class="task-text">
      <h3>${esc(t.title)}</h3>
      <span class="date">${taskMeta(t)}</span>
      ${errHtml}
    </div>`;

  if (!t.done) {
    return `
      <div class="card task-row">
        <button type="button" class="task-check" data-action="done" data-id="${id}"
          aria-label="Marcar como hecha: ${esc(t.title)}" title="Marcar como hecha"
          ${busy ? 'disabled aria-busy="true"' : ""}>
          <span class="dot" aria-hidden="true"></span>
        </button>
        ${text}
      </div>`;
  }
  if (recent) {
    return `
      <div class="card task-row done">
        <span class="task-check static"><span class="dot" aria-hidden="true"></span></span>
        ${text}
        <button type="button" class="task-undo" data-action="undo" data-id="${id}"
          aria-label="Deshacer: ${esc(t.title)}" ${busy ? 'disabled aria-busy="true"' : ""}>Deshacer</button>
      </div>`;
  }
  return `
    <div class="card task-row done">
      <span class="task-check static"><span class="dot" aria-hidden="true"></span></span>
      ${text}
    </div>`;
}

function drawTasks() {
  // Keep focus on the same control across redraws (keyboard / screen reader).
  const active = document.activeElement;
  const focusKey = active && panels.tasks.contains(active) && active.dataset.id ? active.dataset.id : null;

  const items = taskState.items;
  const open = items.filter((t) => !t.done || taskState.recent.has(String(t.id)));
  const done = items.filter((t) => t.done && !taskState.recent.has(String(t.id)));

  const openHtml = open.length
    ? open.map(taskRow).join("")
    : '<div class="empty task-empty">No tenés tareas pendientes.</div>';
  const doneHtml = done.length
    ? `<div class="task-section-head"><span>Hechas</span><span>${done.length}</span></div>${done.map(taskRow).join("")}`
    : "";
  panels.tasks.innerHTML = `<div class="visually-hidden" aria-live="polite" id="task-status"></div>${openHtml}${doneHtml}`;

  if (focusKey) {
    const sel = `[data-id="${CSS.escape(focusKey)}"]`;
    const target = panels.tasks.querySelector(`.task-undo${sel}`) || panels.tasks.querySelector(`.task-check${sel}`);
    if (target) target.focus();
  }
}

function announceTask(msg) {
  const el = document.getElementById("task-status");
  if (el) el.textContent = msg;
}

async function setTaskDone(key, done) {
  const task = taskState.items.find((t) => String(t.id) === key);
  if (!task || taskState.busy.has(key)) return;

  // Disabling the button drops focus to <body>, so remember it here and
  // put it back on this task's control once the request settles.
  const hadFocus = document.activeElement?.dataset?.id === key;
  clearTimeout(taskState.recent.get(key));
  taskState.busy.add(key);
  taskState.errors.delete(key);
  drawTasks();

  const { data, error } = await supabase.from("tasks").update({ done }).eq("id", task.id).select();
  taskState.busy.delete(key);
  // RLS can reject an update silently (0 rows, no error), so an empty
  // result counts as a failure too.
  const ok = !error && Array.isArray(data) && data.length > 0;

  if (ok) {
    task.done = Boolean(data[0].done);
    if (done) {
      taskState.recent.set(key, setTimeout(() => expireUndo(key), UNDO_MS));
    } else {
      taskState.recent.delete(key);
    }
  } else {
    taskState.errors.set(key, done ? "No se pudo marcar, probá de nuevo" : "No se pudo deshacer, probá de nuevo");
    // A failed undo keeps the "Deshacer" button around for another try.
    if (!done) taskState.recent.set(key, setTimeout(() => expireUndo(key), UNDO_MS));
  }
  drawTasks();
  if (hadFocus) {
    const sel = `[data-id="${CSS.escape(key)}"]`;
    (panels.tasks.querySelector(`.task-undo${sel}`) || panels.tasks.querySelector(`.task-check${sel}`))?.focus();
  }
  if (ok) announceTask(done ? `Hecha: ${task.title}` : `Pendiente de nuevo: ${task.title}`);
}

function expireUndo(key) {
  if (!taskState.recent.has(key) || taskState.busy.has(key)) return;
  taskState.recent.delete(key);
  taskState.errors.delete(key);
  drawTasks();
}

panels.tasks.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || btn.disabled) return;
  if (btn.dataset.action === "done") setTaskDone(btn.dataset.id, true);
  else if (btn.dataset.action === "undo") setTaskDone(btn.dataset.id, false);
});

async function renderCheckins() {
  panels.checkins.innerHTML = '<div class="loading">Cargando check-ins...</div>';
  const { data, error } = await supabase
    .from("checkins")
    .select("*")
    .order("local_date", { ascending: false })
    .limit(200);
  if (error) return (panels.checkins.innerHTML = `<div class="empty">Error: ${esc(error.message)}</div>`);
  if (!data.length) return (panels.checkins.innerHTML = '<div class="empty">Todavía no hay check-ins.</div>');

  panels.checkins.innerHTML = data
    .map((c) => {
      const emotions = (c.emotions || []).map((e) => `<span class="tag">${esc(e)}</span>`).join("");
      return `
        <div class="card">
          <div class="row">
            <h3>${fmtDate(c.local_date)}</h3>
          </div>
          <div class="scores">
            <span class="score">Ánimo<br><b>${c.mood_score ?? "-"}/10</b></span>
            <span class="score">Energía<br><b>${c.energy_score ?? "-"}/10</b></span>
          </div>
          ${c.summary ? `<p class="analysis">${esc(c.summary)}</p>` : ""}
          ${c.highlight ? `<p class="summary"><b>Lo mejor:</b> ${esc(c.highlight)}</p>` : ""}
          ${c.concern ? `<p class="summary"><b>Preocupación:</b> ${esc(c.concern)}</p>` : ""}
          ${c.gratitude ? `<p class="summary"><b>Gratitud:</b> ${esc(c.gratitude)}</p>` : ""}
          ${emotions ? `<div class="tags">${emotions}</div>` : ""}
        </div>`;
    })
    .join("");
}

// ---------- rutinas ("hace cuánto que no...") ----------
// Days are counted on LOCAL calendar dates (the server stores last_done_on /
// done_on as plain YYYY-MM-DD in Buenos Aires time), so "hace 53 días" here
// matches what KUBI's own screen says.

function parseLocalDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function daysBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function todayLocal() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

function fmtShortDate(ymd) {
  return parseLocalDate(ymd).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
}

function fmtLongDate(ymd) {
  return parseLocalDate(ymd).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

// Same order as the device's HACE CUANTO screen (server/app/main.py,
// _format_routines): furthest past its goal first, then most days; never
// logged at the bottom. "Overdue" only exists when the user said a goal --
// nothing here guesses one.
function routineState(r, today) {
  const days = r.last_done_on ? daysBetween(parseLocalDate(r.last_done_on), today) : null;
  const goal = r.every_days || null;
  const overdue = days !== null && goal !== null && days >= goal;
  return { days, goal, overdue, ratio: days === null ? -1 : goal ? days / goal : 0 };
}

let routinesCache = null;

async function renderRoutines() {
  panels.routines.innerHTML = '<div class="loading">Cargando rutinas...</div>';
  const [routinesRes, logsRes] = await Promise.all([
    supabase.from("routines").select("*"),
    supabase.from("routine_logs").select("routine_id, done_on").order("done_on", { ascending: false }).limit(2000),
  ]);
  const error = routinesRes.error || logsRes.error;
  if (error) return (panels.routines.innerHTML = `<div class="empty">Error: ${esc(error.message)}</div>`);
  routinesCache = { routines: routinesRes.data, logs: logsRes.data };
  showRoutineList();
}

function showRoutineList() {
  const { routines } = routinesCache;
  if (!routines.length) {
    panels.routines.innerHTML = `
      <div class="empty">Todavía no estás contando nada.</div>
      <div class="routine-hint">Decile a KUBI algo que hiciste y que repetís cada tanto: “me corté el pelo” o “le hice el service al auto, cada 6 meses”.</div>`;
    return;
  }
  const today = todayLocal();
  const items = routines
    .map((r) => ({ r, s: routineState(r, today) }))
    .sort((a, b) => b.s.ratio - a.s.ratio || (b.s.days ?? -1) - (a.s.days ?? -1));
  const dueCount = items.filter((i) => i.s.overdue).length;

  const stats = `
    <div class="routine-stats">
      <div class="routine-stat">
        <div class="routine-stat-num${dueCount ? " is-due" : ""}">${dueCount}</div>
        <div class="routine-stat-label">ya te ${dueCount === 1 ? "toca" : "tocan"}</div>
      </div>
      <div class="routine-stat">
        <div class="routine-stat-num">${items.length}</div>
        <div class="routine-stat-label">contando</div>
      </div>
    </div>`;

  const cards = items
    .map(({ r, s }) => {
      const number = s.days === null ? "–" : s.days === 0 ? "Hoy" : String(s.days);
      const unit = s.days === null || s.days === 0 ? "" : s.days === 1 ? "día" : "días";
      const last = r.last_done_on ? `Última vez: ${fmtShortDate(r.last_done_on)}` : "Sin registrar todavía";
      const goalText = s.goal ? ` · cada ${plural(s.goal, "día", "días")}` : " · sin meta";
      const pct = s.goal && s.days !== null ? Math.min(100, Math.round((s.days / s.goal) * 100)) : 0;
      return `
        <button class="card routine-card" data-id="${esc(r.id)}">
          <div class="row">
            <h3>${esc(r.name)}</h3>
            <span class="routine-days${s.overdue ? " is-due" : ""}">${number}${unit ? ` <small>${unit}</small>` : ""}</span>
          </div>
          <div class="routine-sub">${last}${goalText}</div>
          ${s.goal ? `<div class="routine-bar"><div class="routine-bar-fill${s.overdue ? " is-due" : ""}" style="width:${pct}%"></div></div>` : ""}
          ${s.overdue ? `<span class="routine-badge">Ya te toca · ${plural(s.days - s.goal, "día", "días")} pasado</span>` : ""}
        </button>`;
    })
    .join("");

  panels.routines.innerHTML = `${stats}<h3 class="card-title">Hace cuánto</h3>${cards}
    <div class="routine-hint">Para sumar una, decile a KUBI: “me corté el pelo”. Para ponerle meta: “cortarme el pelo, cada 45 días”.</div>`;
  panels.routines.querySelectorAll(".routine-card").forEach((btn) =>
    btn.addEventListener("click", () => showRoutineDetail(btn.dataset.id))
  );
}

function showRoutineDetail(id) {
  const r = routinesCache.routines.find((x) => x.id === id);
  if (!r) return showRoutineList();
  const s = routineState(r, todayLocal());
  // Distinct dates, newest first -- logging the same day twice is one time.
  const dates = [...new Set(routinesCache.logs.filter((l) => l.routine_id === id).map((l) => l.done_on))]
    .sort()
    .reverse();
  const gaps = dates.slice(0, -1).map((d, i) => daysBetween(parseLocalDate(dates[i + 1]), parseLocalDate(d)));
  const avg = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;

  const hero =
    s.days === null
      ? `<div class="routine-hero"><div class="routine-hero-sub">Todavía no hay ninguna vez registrada.</div></div>`
      : `
      <div class="routine-hero">
        <div class="routine-hero-num${s.overdue ? " is-due" : ""}">${s.days === 0 ? "Hoy" : s.days}${
          s.days === 0 ? "" : ` <small>${s.days === 1 ? "día" : "días"}</small>`
        }</div>
        <div class="routine-hero-sub">${s.days === 0 ? "lo hiciste hoy" : `desde la última vez, el ${fmtLongDate(r.last_done_on)}`}</div>
        ${
          s.goal
            ? `<div class="routine-bar routine-bar-lg"><div class="routine-bar-fill${s.overdue ? " is-due" : ""}" style="width:${Math.min(
                100,
                Math.round((s.days / s.goal) * 100)
              )}%"></div></div>
               <div class="routine-goal-row"><span>Meta: cada ${plural(s.goal, "día", "días")}</span>${
                 s.overdue
                   ? `<span class="is-due">${plural(s.days - s.goal, "día", "días")} pasado</span>`
                   : `<span>faltan ${plural(s.goal - s.days, "día", "días")}</span>`
               }</div>`
            : ""
        }
      </div>`;

  const history = dates
    .map(
      (d, i) => `
      <div class="routine-log${i === 0 ? " is-latest" : ""}">
        <span class="routine-log-dot"></span>
        <span class="routine-log-date">${fmtShortDate(d)} ${d.slice(0, 4)}</span>
        <span class="routine-log-gap">${
          i === 0
            ? s.days === 0 ? "hoy" : `hace ${plural(s.days, "día", "días")}`
            : i < dates.length ? `${plural(gaps[i - 1], "día", "días")} antes` : ""
        }</span>
      </div>`
    )
    .join("");

  panels.routines.innerHTML = `
    <div class="routine-detail-head">
      <button class="icon-button" id="routine-back" aria-label="Volver a Rutinas">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <div>
        <p class="routine-eyebrow">Rutina</p>
        <h2>${esc(r.name)}</h2>
      </div>
    </div>
    ${hero}
    <div class="routine-stats">
      <div class="routine-stat routine-stat-outline">
        <div class="routine-stat-label">En la práctica</div>
        <div class="routine-stat-value">${avg === null ? "–" : `cada ${plural(avg, "día", "días")}`}</div>
      </div>
      <div class="routine-stat routine-stat-outline">
        <div class="routine-stat-label">Registradas</div>
        <div class="routine-stat-value">${plural(dates.length, "vez", "veces")}</div>
      </div>
    </div>
    ${dates.length ? `<h3 class="card-title">Historial</h3><div class="card routine-history">${history}</div>` : ""}
    <div class="routine-hint">Se registra por voz en KUBI. Para dejar de contarla: “dejá de contar ${esc(r.name.toLowerCase())}”.</div>`;
  document.getElementById("routine-back").addEventListener("click", showRoutineList);
  window.scrollTo(0, 0);
}

(async function init() {
  let inRecovery = false;

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      inRecovery = true;
      showRecovery();
    } else if (!session && !inRecovery) {
      showLogin();
    }
  });

  const { data } = await supabase.auth.getSession();
  if (!inRecovery) {
    if (data.session) showApp();
    else showLogin();
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
