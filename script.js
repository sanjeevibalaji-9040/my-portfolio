(function () {
  "use strict";

  /* Photo fallback: show initials if photo.jpeg is missing */
  var photo = document.getElementById("photo");
  if (photo) {
    photo.addEventListener("error", function () {
      var box = document.createElement("div");
      box.className = "initials";
      box.setAttribute("role", "img");
      box.setAttribute("aria-label", "Initials SB");
      box.textContent = "SB";
      photo.replaceWith(box);
    });
  }

  /* Outage demo with simulated latency */
  var POINTS = 60;
  var TICK_MS = 500;
  var BASELINE = 120;
  var THRESHOLD = 500;
  var MAX_MS = 1400;
  var W = 600;
  var H = 200;

  var FAILURES = {
    cpu:  { target: 700,  text: "CPU spike on the web server. Latency is climbing." },
    disk: { target: 950,  text: "Disk is full. Writes are slowing down." },
    pod:  { target: 1250, text: "Pod is crash looping. Requests are timing out." }
  };

  var chart = document.getElementById("chart");
  var line = document.getElementById("line");
  var area = document.getElementById("area");
  var thresholdLine = document.getElementById("threshold");
  var thresholdLabel = document.getElementById("threshold-label");
  var status = document.getElementById("status");
  var statusText = document.getElementById("status-text");
  var fixBtn = document.getElementById("fix");
  var failBtns = document.querySelectorAll("[data-fail]");
  var rNow = document.getElementById("r-now");
  var rDetect = document.getElementById("r-detect");
  var rRecover = document.getElementById("r-recover");

  if (!chart || !line) { return; }

  var data = [];
  for (var i = 0; i < POINTS; i++) { data.push(BASELINE); }

  var target = BASELINE;
  var phase = "healthy"; /* healthy | degrading | alert | fixing */
  var injectedAt = 0;
  var fixedAt = 0;
  var overCount = 0;

  function yFor(v) {
    var clamped = Math.max(0, Math.min(MAX_MS, v));
    return H - 8 - (clamped / MAX_MS) * (H - 16);
  }

  function seconds(ms) { return (ms / 1000).toFixed(1) + " s"; }

  function setStatus(state, text) {
    status.setAttribute("data-state", state);
    if (statusText.textContent !== text) { statusText.textContent = text; }
  }

  function setButtons(locked) {
    for (var i = 0; i < failBtns.length; i++) { failBtns[i].disabled = locked; }
    fixBtn.disabled = !locked || phase === "fixing";
  }

  function draw() {
    var pts = [];
    for (var i = 0; i < POINTS; i++) {
      pts.push((i * W / (POINTS - 1)).toFixed(1) + "," + yFor(data[i]).toFixed(1));
    }
    var joined = pts.join(" ");
    line.setAttribute("points", joined);
    area.setAttribute("points", "0," + H + " " + joined + " " + W + "," + H);

    var ty = yFor(THRESHOLD);
    thresholdLine.setAttribute("y1", ty);
    thresholdLine.setAttribute("y2", ty);
    thresholdLabel.style.top = (ty / H * 100) + "%";

    var now = data[POINTS - 1];
    rNow.textContent = Math.round(now) + " ms";
    chart.classList.toggle("is-bad", now > THRESHOLD);
  }

  function tick() {
    var cur = data[POINTS - 1];
    var noise = (Math.random() - 0.5) * 30;
    var next = cur + (target - cur) * 0.4 + noise;
    next = Math.max(60, Math.min(MAX_MS, next));
    data.push(next);
    data.shift();

    var over = next > THRESHOLD;
    overCount = over ? overCount + 1 : 0;

    if (phase === "degrading" && overCount >= 2) {
      phase = "alert";
      rDetect.textContent = seconds(Date.now() - injectedAt);
      setStatus("alert", "Alert firing: p95 latency above 500 ms for 2 checks in a row.");
      fixBtn.disabled = false;
    }

    if (phase === "fixing" && next < THRESHOLD) {
      phase = "healthy";
      rRecover.textContent = seconds(Date.now() - fixedAt);
      setStatus("healthy", "Recovered. p95 latency is back under 500 ms.");
      setButtons(false);
    }

    draw();
  }

  function inject(kind) {
    if (phase !== "healthy") { return; }
    var cue = document.querySelector(".cue");
    if (cue) { cue.classList.remove("cue"); }
    var f = FAILURES[kind];
    target = f.target;
    phase = "degrading";
    injectedAt = Date.now();
    overCount = 0;
    rDetect.textContent = "waiting for alert";
    rRecover.textContent = "not recovered yet";
    setStatus("degrading", f.text);
    setButtons(true);
    fixBtn.disabled = true; /* the fix unlocks once the alert fires, like a real on-call flow */
  }

  function applyFix() {
    if (phase !== "alert") { return; }
    phase = "fixing";
    fixedAt = Date.now();
    target = BASELINE;
    setStatus("fixing", "Runbook applied. Waiting for latency to recover.");
    fixBtn.disabled = true;
  }

  for (var b = 0; b < failBtns.length; b++) {
    (function (btn) {
      btn.addEventListener("click", function () { inject(btn.getAttribute("data-fail")); });
    })(failBtns[b]);
  }
  fixBtn.addEventListener("click", applyFix);

  draw();
  setInterval(tick, TICK_MS);
})();