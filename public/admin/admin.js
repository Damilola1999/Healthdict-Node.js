const API = "/api";
const TOKEN_KEY = "nourishAdminToken";
const REFRESH_MS = 30000; // dashboard checks for new appointments every 30 seconds

let refreshTimer = null;

const $ = (id) => document.getElementById(id);

// Escape text before putting it into the page
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const formatDate = (ymd) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

const formatSize = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

/* ---------- API helper ---------- */
async function api(path, options = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && path !== "/admin/login") {
    logout("Your session has expired. Please log in again.");
    throw new Error("Session expired");
  }
  if (!res.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}

/* ---------- Login / logout ---------- */
function showLogin(message = "") {
  $("loginView").classList.remove("hidden");
  $("dashView").classList.add("hidden");
  $("logoutBtn").classList.add("hidden");
  $("loginMsg").textContent = message;
}

function showDashboard() {
  $("loginView").classList.add("hidden");
  $("dashView").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  loadAppointments();
  loadDocuments();
  loadMessages();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    loadAppointments(true);
    loadDocuments(true);
    loadMessages(true);
  }, REFRESH_MS);
}

function logout(message = "") {
  sessionStorage.removeItem(TOKEN_KEY);
  clearInterval(refreshTimer);
  showLogin(message);
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginMsg").textContent = "";
  try {
    const data = await api("/admin/login", {
      method: "POST",
      body: JSON.stringify({ email: $("email").value, password: $("password").value }),
    });
    sessionStorage.setItem(TOKEN_KEY, data.token);
    $("password").value = "";
    showDashboard();
  } catch (err) {
    $("loginMsg").textContent = err.message;
  }
});

$("logoutBtn").addEventListener("click", () => logout());

/* ---------- Tabs ---------- */
function showTab(tab) {
  const sections = { appts: "apptsSection", msgs: "msgsSection", docs: "docsSection" };
  const tabs = { appts: "tabAppts", msgs: "tabMsgs", docs: "tabDocs" };
  for (const key of Object.keys(sections)) {
    $(sections[key]).classList.toggle("hidden", key !== tab);
    $(tabs[key]).classList.toggle("active", key === tab);
  }
  if (tab === "msgs") loadMessages();
}
$("tabAppts").addEventListener("click", () => showTab("appts"));
$("tabMsgs").addEventListener("click", () => showTab("msgs"));
$("tabDocs").addEventListener("click", () => showTab("docs"));

/* ---------- Appointments ---------- */
async function loadAppointments(silent = false) {
  if (!silent) $("apptsMsg").textContent = "";
  const params = new URLSearchParams();
  if ($("statusFilter").value) params.set("status", $("statusFilter").value);
  if ($("dateFilter").value) params.set("date", $("dateFilter").value);

  try {
    const { appointments } = await api(`/admin/appointments?${params}`);
    $("apptsMeta").textContent = `${appointments.length} appointment(s) · updated ${new Date().toLocaleTimeString()}`;

    $("apptsBody").innerHTML = appointments.length
      ? appointments.map((a) => `
        <tr>
          <td>${esc(formatDate(a.date))}<br><b>${esc(a.time)}</b></td>
          <td>${esc(a.name)}</td>
          <td>${esc(a.email)}<br>${esc(a.phone)}</td>
          <td>${esc(a.type)}</td>
          <td>${esc(a.notes) || "—"}</td>
          <td><span class="badge ${esc(a.status)}">${esc(a.status)}</span></td>
          <td class="row-actions">
            ${a.status !== "confirmed" ? `<button data-action="confirm" data-id="${a._id}">Confirm</button>` : ""}
            ${a.status !== "cancelled" ? `<button class="secondary" data-action="cancel" data-id="${a._id}">Cancel</button>` : ""}
            <button class="danger" data-action="delete-appt" data-id="${a._id}">Delete</button>
          </td>
        </tr>`).join("")
      : `<tr><td colspan="7">No appointments found.</td></tr>`;
  } catch (err) {
    if (!silent) $("apptsMsg").textContent = err.message;
  }
}

async function setStatus(id, status) {
  try {
    await api(`/admin/appointments/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadAppointments();
  } catch (err) {
    $("apptsMsg").textContent = err.message;
  }
}

async function deleteAppointment(id) {
  if (!confirm("Delete this appointment? This cannot be undone.")) return;
  try {
    await api(`/admin/appointments/${id}`, { method: "DELETE" });
    loadAppointments();
  } catch (err) {
    $("apptsMsg").textContent = err.message;
  }
}

$("statusFilter").addEventListener("change", () => loadAppointments());
$("dateFilter").addEventListener("change", () => loadAppointments());
$("refreshAppts").addEventListener("click", () => loadAppointments());

$("msgFilter").addEventListener("change", () => loadMessages());
$("refreshMsgs").addEventListener("click", () => loadMessages());

/* ---------- Documents ---------- */
async function loadDocuments(silent = false) {
  try {
    const { documents } = await api("/admin/documents");
    $("docsBody").innerHTML = documents.length
      ? documents.map((d) => `
        <tr>
          <td>${esc(d.title)}</td>
          <td>${esc(d.filename)}</td>
          <td>${formatSize(d.size)}</td>
          <td>${new Date(d.createdAt).toLocaleDateString("en-GB")}</td>
          <td class="row-actions">
            <button class="danger" data-action="delete-doc" data-id="${d._id}">Delete</button>
          </td>
        </tr>`).join("")
      : `<tr><td colspan="5">No documents yet.</td></tr>`;
  } catch (err) {
    if (!silent) $("docsMsg").textContent = err.message;
  }
}

$("uploadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("docFile").files[0];
  if (!file) return;

  const form = new FormData();
  form.append("title", $("docTitle").value);
  form.append("file", file);

  $("uploadBtn").disabled = true;
  $("uploadMsg").className = "msg";
  $("uploadMsg").textContent = "Uploading…";
  try {
    await api("/admin/documents", { method: "POST", body: form });
    $("uploadMsg").className = "msg ok";
    $("uploadMsg").textContent = "Uploaded. Users can now download it.";
    $("uploadForm").reset();
    loadDocuments();
  } catch (err) {
    $("uploadMsg").textContent = err.message;
  } finally {
    $("uploadBtn").disabled = false;
  }
});

async function deleteDocument(id) {
  if (!confirm("Delete this PDF? It will disappear from the users' page too.")) return;
  try {
    await api(`/admin/documents/${id}`, { method: "DELETE" });
    loadDocuments();
  } catch (err) {
    $("docsMsg").textContent = err.message;
  }
}

// Button clicks are handled here, not with inline onclick, because the server's
// Content Security Policy blocks inline event handlers.
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === "confirm") setStatus(id, "confirmed");
  if (action === "cancel") setStatus(id, "cancelled");
  if (action === "delete-appt") deleteAppointment(id);
  if (action === "delete-doc") deleteDocument(id);
  if (action === "toggle-read") setRead(id, btn.dataset.read === "true");
  if (action === "delete-msg") deleteMessage(id);
});

/* ---------- Contact messages ---------- */
async function loadMessages(silent = false) {
  try {
    const query = $("msgFilter").value === "unread" ? "?unread=true" : "";
    const { messages, unread } = await api(`/admin/messages${query}`);

    $("tabMsgs").textContent = unread ? `Messages (${unread} new)` : "Messages";
    $("msgsMeta").textContent = `${messages.length} message(s)`;

    $("msgsList").innerHTML = messages.length
      ? messages.map((m) => `
        <div class="msg-item ${m.read ? "" : "unread"}">
          <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <b>${esc(m.subject) || "(no subject)"}</b>
              ${m.read ? "" : '<span class="badge pending">new</span>'}
              <div style="font-size:13px;color:#6b7280">
                ${esc(m.name)} · ${esc(m.email)}${m.phone ? " · " + esc(m.phone) : ""} · ${new Date(m.createdAt).toLocaleString("en-GB")}
              </div>
            </div>
            <div class="row-actions">
              <button class="secondary" data-action="toggle-read" data-id="${m._id}" data-read="${!m.read}">${m.read ? "Mark unread" : "Mark read"}</button>
              <button class="danger" data-action="delete-msg" data-id="${m._id}">Delete</button>
            </div>
          </div>
          <p style="white-space:pre-wrap;margin:10px 0 0">${esc(m.message)}</p>
        </div>`).join("")
      : `<p>No messages yet.</p>`;
  } catch (err) {
    if (!silent) $("msgsMsg").textContent = err.message;
  }
}

async function setRead(id, read) {
  try {
    await api(`/admin/messages/${id}`, { method: "PATCH", body: JSON.stringify({ read }) });
    loadMessages();
  } catch (err) {
    $("msgsMsg").textContent = err.message;
  }
}

async function deleteMessage(id) {
  if (!confirm("Delete this message? This cannot be undone.")) return;
  try {
    await api(`/admin/messages/${id}`, { method: "DELETE" });
    loadMessages();
  } catch (err) {
    $("msgsMsg").textContent = err.message;
  }
}

/* ---------- Start ---------- */
if (sessionStorage.getItem(TOKEN_KEY)) {
  showDashboard();
} else {
  showLogin();
}
