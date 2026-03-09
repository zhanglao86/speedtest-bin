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

const METER_CIRCUMFERENCE = 2 * Math.PI * 88;
const MAX_METER_MBPS = 1000;
const TEST_DURATION_MS = 12000;
const GRAPH_POINTS = 80;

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
  const offset = METER_CIRCUMFERENCE * (1 - ratio);
  meterProgress.style.strokeDashoffset = offset.toString();
}

function detectNetworkInfo() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn) {
    const downlink = conn.downlink ? `${conn.downlink} Mbps` : "unknown downlink";
    const effective = conn.effectiveType || "unknown";
    connectionInfoEl.textContent = `Client network: ${effective} (${downlink})`;
  } else {
    connectionInfoEl.textContent = "Client network info unavailable";
  }

  const supportsV6 = typeof WebSocket === "function";
  ipVersionEl.textContent = `IP capability: IPv4 ${supportsV6 ? "/ IPv6 compatible browser stack" : "only"}`;
}

function resetGraph() {
  graphPoints = [];
  drawGraph();
}

function pushGraphPoint(speed) {
  graphPoints.push(speed);
  if (graphPoints.length > GRAPH_POINTS) {
    graphPoints.shift();
  }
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

  if (!graphPoints.length) {
    return;
  }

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

async function loadNodes() {
  try {
    const response = await fetch("nodes.json", { cache: "no-store" });
    nodes = await response.json();
  } catch (error) {
    console.error("Failed to load nodes:", error);
    testStatus.textContent = "Failed to load nodes.json";
    return;
  }

  nodeSelect.innerHTML = "";
  nodes.forEach((node, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = node.name;
    nodeSelect.appendChild(option);
  });

  if (nodes.length) {
    nodeValue.textContent = nodes[0].name;
    const ping = await measureLatency(nodes[0].url);
    pingValue.textContent = ping.toFixed(1);
    nodeLatency.textContent = `Node latency: ${ping.toFixed(1)} ms`;
  }
}

async function measureLatency(url, samples = 3) {
  const runs = [];
  for (let i = 0; i < samples; i += 1) {
    const start = performance.now();
    try {
      await fetch(cacheBustedUrl(url), {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        headers: { Range: "bytes=0-0" },
      });
      runs.push(performance.now() - start);
    } catch (error) {
      runs.push(9999);
    }
  }
  const valid = runs.filter((v) => Number.isFinite(v) && v < 9999);
  if (!valid.length) return 9999;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

async function autoSelectNode() {
  if (!nodes.length) return;
  autoNodeBtn.disabled = true;
  testStatus.textContent = "Testing node latency...";

  const results = await Promise.all(
    nodes.map(async (node, index) => ({
      index,
      node,
      latency: await measureLatency(node.url, 2),
    }))
  );

  const best = results.reduce((prev, current) =>
    current.latency < prev.latency ? current : prev
  );

  nodeSelect.value = String(best.index);
  pingValue.textContent = best.latency.toFixed(1);
  nodeLatency.textContent = `Node latency: ${best.latency.toFixed(1)} ms`;
  nodeValue.textContent = best.node.name;
  testStatus.textContent = `Auto selected: ${best.node.name}`;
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
  resetGraph();
  startBtn.disabled = true;
  testStatus.textContent = "Running download test...";

  const controller = new AbortController();
  const startedAt = performance.now();
  let totalBytes = 0;

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, TEST_DURATION_MS);

  try {
    const response = await fetch(cacheBustedUrl(node.url), {
      method: "GET",
      cache: "no-store",
      mode: "cors",
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status}`);
    }

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.001);
      const mbps = (totalBytes * 8) / elapsedSec / 1_000_000;

      setSpeed(mbps);
      pushGraphPoint(mbps);
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error(error);
      testStatus.textContent = "Test failed (see console/CORS settings).";
    }
  } finally {
    clearTimeout(timeoutId);
    const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.001);
    const finalMbps = (totalBytes * 8) / elapsedSec / 1_000_000;

    setSpeed(finalMbps);
    pushGraphPoint(finalMbps);
    testStatus.textContent = `Completed on ${node.name}`;
    startBtn.disabled = false;
  }
}

startBtn.addEventListener("click", runDownloadTest);
autoNodeBtn.addEventListener("click", autoSelectNode);
nodeSelect.addEventListener("change", updateSelectedNode);

(async function init() {
  meterProgress.style.strokeDasharray = METER_CIRCUMFERENCE.toString();
  meterProgress.style.strokeDashoffset = METER_CIRCUMFERENCE.toString();
  detectNetworkInfo();
  drawGraph();
  await loadNodes();
})();
