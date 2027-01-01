const TOTAL = 1_000_000; // must match src/config.js
const CELL = 22; // px per box, including the gap. Must match style.css
const BUFFER_ROWS = 6; // extra rows above and below the screen, so scrolling has no gaps

const $ = (id) => document.getElementById(id);
const grid = $("grid");

// ---------- State: 1 bit per box, bit i = byte i>>3, MSB-first (same layout as Redis SETBIT) ----------

let bits = new Uint8Array(TOTAL / 8);
let checkedCount = 0;
const getBit = (i) => (bits[i >> 3] & (0x80 >> (i & 7))) !== 0;

function showCount() {
  $("checked-count").textContent = checkedCount.toLocaleString();
}

function setBox(i, checked) {
  if (getBit(i) !== checked) {
    bits[i >> 3] ^= 0x80 >> (i & 7);
    checkedCount += checked ? 1 : -1;
    showCount();
  }
  // Only boxes near the screen exist in the DOM
  const box = rows.get(Math.floor(i / cols))?.children[i % cols];
  if (box) box.checked = checked;
}

// ---------- Virtualized grid: only rows near the screen are in the DOM ----------

const rows = new Map(); // row number -> its <div>
let cols = 0;

function createRow(r) {
  const row = document.createElement("div");
  row.className = "row";
  row.style.top = `${r * CELL}px`;
  const end = Math.min((r + 1) * cols, TOTAL);
  for (let i = r * cols; i < end; i++) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.dataset.i = i;
    box.title = `#${i}`;
    box.ariaLabel = `Checkbox ${i}`;
    box.checked = getBit(i);
    row.appendChild(box);
  }
  return row;
}

function render() {
  const newCols = Math.max(1, Math.floor(grid.clientWidth / CELL));
  if (newCols !== cols) {
    // Width changed, so every box moves: start again
    cols = newCols;
    rows.clear();
    grid.replaceChildren();
    grid.style.height = `${Math.ceil(TOTAL / cols) * CELL}px`;
    grid.style.setProperty("--row-width", `${cols * CELL}px`);
  }

  const scrolled = -grid.getBoundingClientRect().top;
  const lastRow = Math.ceil(TOTAL / cols) - 1;
  const from = Math.max(0, Math.floor(scrolled / CELL) - BUFFER_ROWS);
  const to = Math.min(lastRow, Math.ceil((scrolled + innerHeight) / CELL) + BUFFER_ROWS);

  for (const [r, row] of rows) {
    if (r < from || r > to) {
      row.remove();
      rows.delete(r);
    }
  }
  for (let r = from; r <= to; r++) {
    if (rows.has(r)) continue;
    const row = createRow(r);
    rows.set(r, row);
    grid.appendChild(row);
  }
}

// At most one render per frame, however many scroll events fire
let queued = false;
function queueRender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    render();
  });
}
addEventListener("scroll", queueRender, { passive: true });
addEventListener("resize", queueRender);
render();

// ---------- Messages ----------

let noticeTimer;
function flashNotice(text) {
  $("notice").textContent = text;
  $("notice").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").hidden = true), 2000);
}

const REASONS = {
  rate_limited: "Slow down! Toggle rejected.",
  login_required: "Sign in to toggle boxes.",
  server_error: "The server could not save that. Try again.",
};

// ---------- Login ----------

fetch("/me")
  .then((res) => res.json())
  .then(({ authEnabled, user }) => {
    if (!authEnabled) return;
    $("login").hidden = Boolean(user);
    $("logout").hidden = !user;
    if (user) $("user-name").textContent = user.name; // textContent, so a name can never inject HTML
  })
  .catch(() => {});

// ---------- Live updates ----------

const socket = io();
let early = []; // updates that arrive before the snapshot; null once it has arrived

function setStatus(text, on) {
  $("status").textContent = text;
  $("status-dot").classList.toggle("on", on);
}

socket.on("connect", () => {
  setStatus(`connected (${socket.io.engine.transport.name})`, true);
  socket.io.engine.once("upgrade", (t) => setStatus(`connected (${t.name})`, true));
});
socket.on("disconnect", () => {
  early = [];
  setStatus("disconnected, reconnecting…", false);
});
socket.on("connect_error", (err) => setStatus(`connect error: ${err.message}`, false));

// Full state, sent on every connect and reconnect
socket.on("init", (buf) => {
  bits = new Uint8Array(buf).slice();
  checkedCount = 0;
  for (let byte of bits) {
    for (; byte; byte &= byte - 1) checkedCount++; // each step clears one set bit
  }
  showCount();
  for (const row of rows.values()) {
    for (const box of row.children) box.checked = getBit(Number(box.dataset.i));
  }
  // The snapshot may be older than updates that overtook it, so apply those on top
  const missed = early ?? [];
  early = null;
  for (const { index, checked } of missed) setBox(index, checked);
});

socket.on("toggled", (update) => {
  if (early) early.push(update);
  else setBox(update.index, update.checked);
});
socket.on("presence", (n) => ($("online-count").textContent = n));

// One listener for the whole grid
grid.addEventListener("change", (e) => {
  const index = Number(e.target.dataset.i);
  const checked = e.target.checked;

  if (!socket.connected || early) {
    setBox(index, !checked);
    return flashNotice("Not connected yet. Toggle not sent.");
  }

  setBox(index, checked); // optimistic: show it before the server replies
  socket.timeout(5000).emit("toggle", { index, checked }, (err, res) => {
    if (res?.ok) return;
    setBox(index, !checked); // no reply, or the server said no: undo it
    flashNotice(REASONS[res?.reason] ?? "Toggle failed.");
  });
});
