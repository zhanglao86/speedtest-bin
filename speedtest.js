const nodeSelect = document.getElementById("node-select");
const autoNodeBtn = document.getElementById("auto-node-btn");
const startBtn = document.getElementById("start-btn");
const speedValue = document.getElementById("speed-value");
const downloadValue = document.getElementById("download-value");
const pingValue = document.getElementById("ping-value");
const nodeValue = document.getElementById("node-value");
const nodeLatency = document.getElementById("node-latency");
const testStatus = document.getElementById("test-status");
const meterProgress = document.getElementById("meter-progress");
const ipVersionEl = document.getElementById("ip-version");
const connectionInfoEl = document.getElementById("connection-info");
const graphCanvas = document.getElementById("speed-graph");
const graphCtx = graphCanvas.getContext("2d");
const testProgress = document.getElementById("test-progress");
const statusMini = document.getElementById("status-mini");

const METER_CIRCUMFERENCE = 2 * Math.PI * 124;
const MAX_METER_MBPS = 1000;
const TEST_DURATION_MS = 12000;
const GRAPH_POINTS = 80;
const REQUEST_TIMEOUT_MS = 5000;

let nodes = [];
let graphPoints = [];

function cacheBustedUrl(url) {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}cb=${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function setSpeed(mbps) {
  const safe = Number.isFinite(mbps) ? mbps : 0;
  speedValue.textContent = safe.toFixed(2);
  downloadValue.textContent = safe.toFixed(2);

  const clamped = Math.min(safe, MAX_METER_MBPS);
  const ratio = clamped / MAX_METER_MBPS;
  meterProgress.style.strokeDashoffset = (METER_CIRCUMFERENCE * (1 - ratio)).toString();
}

function setProgress(percent) {
  const safe = Math.max(0, Math.min(100, percent));
  testProgress.style.width = `${safe}%`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function detectIPVersions() {
  let v4 = false;
  let v6 = false;

  try {
    const res4 = await fetchWithTimeout("https://api.ipify.org?format=json", { cache: "no-store" }, 2500);
    v4 = res4.ok;
  } catch (_) {
    v4 = false;
  }

  try {
    const res6 = await fetchWithTimeout("https://api64.ipify.org?format=json", { cache: "no-store" }, 2500);
    v6 = res6.ok;
  } catch (_) {
    v6 = false;
  }

  if (v4 && v6) return "IPv4 / IPv6";
  if (v4) return "IPv4 only";
  if (v6) return "IPv6 only";
  return "Unavailable (blocked or offline)";
}

async function detectNetworkInfo() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn) {
    const downlink = conn.downlink ? `${conn.downlink} Mbps` : "unknown downlink";
    const effective = conn.effectiveType || "unknown";
    connectionInfoEl.textContent = `Client network: ${effective} (${downlink})`;
  } else {
    connectionInfoEl.textContent = "Client network info unavailable";
  }

  ipVersionEl.textContent = "IP capability: detecting...";
  const version = await detectIPVersions();
  ipVersionEl.textContent = `IP capability: ${version}`;
}

function resetGraph() {
  graphPoints = [];
  drawGraph();
}

function pushGraphPoint(speed) {
  graphPoints.push(speed);
  if (graphPoints.length > GRAPH_POINTS) graphPoints.shift();
  drawGraph();
}

function drawGraph() {
  const { width, height } = graphCanvas;
  graphCtx.clearRect(0, 0, width, height);

  graphCtx.fillStyle = "#0a1228";
  graphCtx.fillRect(0, 0, width, height);

  graphCtx.strokeStyle = "rgba(140,160,201,0.3)";
  graphCtx.lineWidth = 1;
  for (let i = 1; i < 5; i += 1) {
    const y = (height / 5) * i;
    graphCtx.beginPath();
    graphCtx.moveTo(0, y);
    graphCtx.lineTo(width, y);
    graphCtx.stroke();
  }

  if (!graphPoints.length) return;

  const maxVal = Math.max(50, ...graphPoints) * 1.15;
  const step = width / Math.max(1, GRAPH_POINTS - 1);

  graphCtx.beginPath();
  graphCtx.lineWidth = 3;
  graphCtx.strokeStyle = "#33c7ff";
  graphPoints.forEach((point, i) => {
    const x = i * step;
    const y = height - (point / maxVal) * (height - 16) - 8;
    if (i === 0) graphCtx.moveTo(x, y);
    else graphCtx.lineTo(x, y);
  });
  graphCtx.stroke();
}

async function measureLatency(url, samples = 3) {
  const runs = [];

  for (let i = 0; i < samples; i += 1) {
    const start = performance.now();
    try {
      const res = await fetchWithTimeout(
        cacheBustedUrl(url),
        { method: "HEAD", mode: "cors", cache: "no-store" },
        REQUEST_TIMEOUT_MS
      );
      if (res.ok) runs.push(performance.now() - start);
    } catch (_) {
      // ignore failed sample
    }
  }

  if (!runs.length) return 9999;
  return runs.reduce((a, b) => a + b, 0) / runs.length;
}

async function populateNodeSelect() {
  nodeSelect.innerHTML = "";
  nodes.forEach((node, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = node.name;
    nodeSelect.appendChild(option);
  });
}

async function loadNodes() {
  try {
    const response = await fetch("nodes.json", { cache: "no-store" });
    const parsed = await response.json();
    nodes = parsed.filter((n) => typeof n?.name === "string" && typeof n?.url === "string");
  } catch (error) {
    console.error("Failed to load nodes:", error);
    testStatus.textContent = "Failed to load nodes.json";
    statusMini.textContent = "Error";
    return;
  }

  await populateNodeSelect();
  if (!nodes.length) {
    testStatus.textContent = "No valid nodes in nodes.json";
    statusMini.textContent = "No Node";
    return;
  }

  nodeValue.textContent = nodes[0].name;
  await autoSelectNode(true);
}

async function autoSelectNode(silent = false) {
  if (!nodes.length) return;
  autoNodeBtn.disabled = true;
  if (!silent) testStatus.textContent = "Testing node latency...";
  if (!silent) statusMini.textContent = "Selecting";

  const results = await Promise.all(
    nodes.map(async (node, index) => ({
      index,
      node,
      latency: await measureLatency(node.url, 2),
    }))
  );

  const best = results.reduce((prev, current) => (current.latency < prev.latency ? current : prev));
  nodeSelect.value = String(best.index);
  pingValue.textContent = best.latency.toFixed(1);
  nodeLatency.textContent = `Node latency: ${best.latency.toFixed(1)} ms`;
  nodeValue.textContent = best.node.name;
  testStatus.textContent = `Auto selected: ${best.node.name}`;
  statusMini.textContent = "Ready";
  autoNodeBtn.disabled = false;
}

function updateSelectedNode() {
  const node = nodes[Number(nodeSelect.value)];
  if (!node) return;
  nodeValue.textContent = node.name;
  measureLatency(node.url, 2).then((latency) => {
    pingValue.textContent = latency.toFixed(1);
    nodeLatency.textContent = `Node latency: ${latency.toFixed(1)} ms`;
  });
}

async function runDownloadTest() {
  const node = nodes[Number(nodeSelect.value)];
  if (!node) return;

  setSpeed(0);
  setProgress(0);
  resetGraph();
  startBtn.disabled = true;
  testStatus.textContent = "Running download test...";
  statusMini.textContent = "Testing";

  const controller = new AbortController();
  const startedAt = performance.now();
  let totalBytes = 0;
  let hadError = false;
  let lastMark = performance.now();
  let lastBytes = 0;

  const progressTimer = setInterval(() => {
    const elapsed = performance.now() - startedAt;
    setProgress((elapsed / TEST_DURATION_MS) * 100);
  }, 100);

  const timeoutId = setTimeout(() => controller.abort(), TEST_DURATION_MS);

  try {
    const response = await fetch(cacheBustedUrl(node.url), {
      method: "GET",
      cache: "no-store",
      mode: "cors",
      signal: controller.signal,
    });

    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;

      const now = performance.now();
      const elapsedChunkSec = Math.max((now - lastMark) / 1000, 0.001);
      if (elapsedChunkSec >= 0.2) {
        const chunkBytes = totalBytes - lastBytes;
        const instantMbps = (chunkBytes * 8) / elapsedChunkSec / 1_000_000;
        const current = Number(speedValue.textContent) || 0;
        const smoothed = current * 0.6 + instantMbps * 0.4;
        setSpeed(smoothed);
        pushGraphPoint(smoothed);
        lastMark = now;
        lastBytes = totalBytes;
      }
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      hadError = true;
      console.error(error);
      testStatus.textContent = "Test failed (check CORS/URL availability).";
      statusMini.textContent = "Failed";
    }
  } finally {
    clearInterval(progressTimer);
    clearTimeout(timeoutId);
    setProgress(100);

    const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.001);
    const finalMbps = (totalBytes * 8) / elapsedSec / 1_000_000;
    setSpeed(finalMbps);
    pushGraphPoint(finalMbps);
    if (!hadError) {
      testStatus.textContent = `Completed on ${node.name}`;
      statusMini.textContent = "Done";
    }
    startBtn.disabled = false;
  }
}

startBtn.addEventListener("click", runDownloadTest);
autoNodeBtn.addEventListener("click", () => autoSelectNode(false));
nodeSelect.addEventListener("change", updateSelectedNode);

(async function init() {
  meterProgress.style.strokeDasharray = METER_CIRCUMFERENCE.toString();
  meterProgress.style.strokeDashoffset = METER_CIRCUMFERENCE.toString();
  drawGraph();
  await detectNetworkInfo();
  await loadNodes();
  if (statusMini.textContent === "Idle") statusMini.textContent = "Ready";
})();
