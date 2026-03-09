const goBtn = document.getElementById("go-btn");
const nodeSelect = document.getElementById("node-select");
const randomNodeBtn = document.getElementById("random-node-btn");

const pingEl = document.getElementById("metric-ping");
const jitterEl = document.getElementById("metric-jitter");
const dlEl = document.getElementById("metric-download");
const ulEl = document.getElementById("metric-upload");
const dlPeakEl = document.getElementById("metric-dl-peak");
const ulPeakEl = document.getElementById("metric-ul-peak");
const stateEl = document.getElementById("state-label");
const selectedNodeEl = document.getElementById("selected-node");
const timelineEl = document.getElementById("timeline");

const pulseA = document.getElementById("ring-pulse-a");
const pulseB = document.getElementById("ring-pulse-b");

let demoTimer = null;
let demoStep = 0;
let downloadPeak = 0;
let uploadPeak = 0;

function randomIn(min, max) {
  return Math.random() * (max - min) + min;
}

function setState(text, cls = "") {
  stateEl.textContent = text;
  stateEl.classList.remove("testing", "done", "failed");
  if (cls) stateEl.classList.add(cls);
}

function addTimelineBar(v) {
  const bar = document.createElement("span");
  bar.className = "timeline-bar";
  bar.style.height = `${Math.max(8, Math.min(100, v / 2))}%`;
  timelineEl.appendChild(bar);
  while (timelineEl.children.length > 70) timelineEl.removeChild(timelineEl.firstChild);
}

function updateSelectedNodeText() {
  const option = nodeSelect.options[nodeSelect.selectedIndex];
  selectedNodeEl.textContent = option ? `Node: ${option.text}` : "Node: --";
}

function stopDemo() {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }
  pulseA.classList.remove("active");
  pulseB.classList.remove("active");
  goBtn.disabled = false;
}

function runDemoTest() {
  if (demoTimer) return;

  demoStep = 0;
  downloadPeak = 0;
  uploadPeak = 0;
  timelineEl.innerHTML = "";
  goBtn.disabled = true;
  pulseA.classList.add("active");
  pulseB.classList.add("active");
  setState("Testing...", "testing");

  demoTimer = setInterval(() => {
    demoStep += 1;

    const ramp = Math.min(1, demoStep / 15);
    const ping = randomIn(7, 26) + (1 - ramp) * 5;
    const jitter = randomIn(0.8, 6.5);
    const dl = randomIn(120, 780) * ramp + randomIn(0, 30);
    const ul = randomIn(60, 420) * ramp + randomIn(0, 20);

    downloadPeak = Math.max(downloadPeak, dl);
    uploadPeak = Math.max(uploadPeak, ul);

    pingEl.textContent = ping.toFixed(1);
    jitterEl.textContent = jitter.toFixed(1);
    dlEl.textContent = dl.toFixed(2);
    ulEl.textContent = ul.toFixed(2);
    dlPeakEl.textContent = downloadPeak.toFixed(2);
    ulPeakEl.textContent = uploadPeak.toFixed(2);

    addTimelineBar(dl / 8);

    if (demoStep >= 36) {
      stopDemo();
      setState("Done", "done");
    }
  }, 220);
}

async function loadNodes() {
  try {
    const res = await fetch("nodes.json", { cache: "no-store" });
    const nodes = await res.json();
    nodeSelect.innerHTML = "";

    nodes.forEach((node, idx) => {
      if (!node || typeof node.name !== "string") return;
      const option = document.createElement("option");
      option.value = String(idx);
      option.textContent = node.name;
      nodeSelect.appendChild(option);
    });

    updateSelectedNodeText();
  } catch (error) {
    setState("Failed to load nodes", "failed");
    selectedNodeEl.textContent = "Node: unavailable";
  }
}

function randomPickNode() {
  if (!nodeSelect.options.length) return;
  const index = Math.floor(Math.random() * nodeSelect.options.length);
  nodeSelect.selectedIndex = index;
  updateSelectedNodeText();
}

goBtn.addEventListener("click", runDemoTest);
randomNodeBtn.addEventListener("click", randomPickNode);
nodeSelect.addEventListener("change", updateSelectedNodeText);

loadNodes();
