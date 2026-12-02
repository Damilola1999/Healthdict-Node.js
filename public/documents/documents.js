const API = "/api";
const TOKEN_KEY = "nourishPatientToken";
const NAME_KEY = "nourishPatientName";
const REFRESH_MS = 30000; // picks up new and deleted documents every 30 seconds

const $ = (id) => document.getElementById(id);
let refreshTimer = null;
let docsById = {};

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const formatSize = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

/* ---------- Session ---------- */
function saveSession(data) {
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(NAME_KEY, data.name || "");
}

function logout(message = "") {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(NAME_KEY);
  clearInterval(refreshTimer);
  showAuth();
  if (message) $("loginMsg").textContent = message;
}

function showAuth() {
  $("authView").classList.remove("hidden");
  $("listView").classList.add("hidden");
  $("logoutBtn").classList.add("hidden");
}

function showList() {
  $("authView").classList.add("hidden");
  $("listView").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  const name = localStorage.getItem(NAME_KEY);
  $("welcome").textContent = name ? `Welcome, ${name}.` : "";
  loadDocuments();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => loadDocuments(true), REFRESH_MS);
}

/* ---------- Auth forms ---------- */
function showTab(tab) {
  const login = tab === "login";
  $("loginForm").classList.toggle("hidden", !login);
  $("registerForm").classList.toggle("hidden", login);
  $("tabLogin").classList.toggle("active", login);
  $("tabRegister").classList.toggle("active", !login);
}
$("tabLogin").addEventListener("click", () => showTab("login"));
$("tabRegister").addEventListener("click", () => showTab("register"));

async function postJson(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginMsg").textContent = "";
  try {
    const data = await postJson("/patients/login", {
      email: $("loginEmail").value,
      password: $("loginPassword").value,
    });
    saveSession(data);
    $("loginPassword").value = "";
    showList();
  } catch (err) {
    $("loginMsg").textContent = err.message;
  }
});

$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("regMsg").textContent = "";
  try {
    const data = await postJson("/patients/register", {
      name: $("regName").value,
      email: $("regEmail").value,
      password: $("regPassword").value,
    });
    saveSession(data);
    $("regPassword").value = "";
    showList();
  } catch (err) {
    $("regMsg").textContent = err.message;
  }
});

$("logoutBtn").addEventListener("click", () => logout());

/* ---------- Documents ---------- */
async function authedFetch(path) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    logout("Your session has expired. Please log in again.");
    throw new Error("Session expired");
  }
  return res;
}

async function loadDocuments(silent = false) {
  try {
    const res = await authedFetch("/documents");
    if (!res.ok) throw new Error("Could not load documents.");
    const { documents } = await res.json();

    docsById = Object.fromEntries(documents.map((d) => [d._id, d]));
    $("list").innerHTML = documents.length
      ? documents.map((d) => `
        <div class="card doc">
          <div>
            <div class="title">${esc(d.title)}</div>
            <div class="meta">${esc(d.filename)} · ${formatSize(d.size)} · ${new Date(d.createdAt).toLocaleDateString("en-GB")}</div>
          </div>
          <button data-download="${d._id}">Download</button>
        </div>`).join("")
      : `<p class="empty">No documents are available yet.</p>`;
  } catch (err) {
    if (!silent) $("list").innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

// Downloads need the login token, so fetch the file and save it from memory.
async function download(id) {
  const doc = docsById[id];
  try {
    const res = await authedFetch(`/documents/${id}/download`);
    if (!res.ok) throw new Error("Could not download this file.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = doc ? doc.filename : "document.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    if (err.message !== "Session expired") alert(err.message);
  }
}

// Button clicks are handled here, not with inline onclick, because the server's
// Content Security Policy blocks inline event handlers.
$("list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-download]");
  if (btn) download(btn.dataset.download);
});

/* ---------- Start ---------- */
if (localStorage.getItem(TOKEN_KEY)) {
  showList();
} else {
  showAuth();
}
