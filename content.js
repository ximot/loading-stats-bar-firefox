/* Loading Stats Bar — content script
 * Renders a segmented progress bar per resource type via Shadow DOM. */

(function () {
  "use strict";

  if (!document.documentElement || document.documentElement.nodeName !== "HTML") {
    return;
  }

  // Category visual config: color, label, order
  const CATEGORIES = {
    doc:   { color: "#4fc3f7", label: "DOC",   order: 0 },
    css:   { color: "#ce93d8", label: "CSS",   order: 1 },
    js:    { color: "#ffd54f", label: "JS",    order: 2 },
    img:   { color: "#81c784", label: "IMG",   order: 3 },
    font:  { color: "#ff8a65", label: "FONT",  order: 4 },
    xhr:   { color: "#7986cb", label: "XHR",   order: 5 },
    media: { color: "#f06292", label: "MEDIA", order: 6 },
    other: { color: "#90a4ae", label: "OTHER", order: 7 },
  };

  const STYLES = `
    :host {
      all: initial;
      display: block;
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 28px;
      z-index: 2147483647;
      pointer-events: auto;
      cursor: pointer;
      font-family: "SF Mono", "Fira Code", "Cascadia Code", Consolas, monospace;
    }

    .lsb-container {
      position: relative;
      width: 100%;
      height: 100%;
      background: rgba(14, 14, 18, 0.94);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      opacity: 0;
      transform: translateY(-100%);
      transition: opacity 0.25s ease, transform 0.25s ease;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }

    .lsb-container.lsb-visible {
      opacity: 1;
      transform: translateY(0);
    }

    .lsb-container.lsb-fade-out {
      opacity: 0;
      transform: translateY(-100%);
      transition: opacity 0.6s ease 0.5s, transform 0.6s ease 0.5s;
    }

    /* Bottom position: flip slide direction */
    .lsb-container[data-pos="bottom"] {
      transform: translateY(100%);
    }
    .lsb-container[data-pos="bottom"].lsb-visible {
      transform: translateY(0);
    }
    .lsb-container[data-pos="bottom"].lsb-fade-out {
      transform: translateY(100%);
    }
    .lsb-container[data-pos="bottom"] .lsb-bar-track {
      order: 1;
    }

    /* --- Segmented bar --- */
    .lsb-bar-track {
      display: flex;
      width: 100%;
      height: 4px;
      background: rgba(255,255,255,0.04);
      flex-shrink: 0;
    }

    .lsb-segment {
      height: 100%;
      min-width: 0;
      transition: flex-basis 0.4s cubic-bezier(0.4, 0, 0.2, 1);
      position: relative;
      overflow: hidden;
    }

    .lsb-segment-fill {
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      width: 0%;
      transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .lsb-segment::after {
      content: "";
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
      width: 1px;
      background: rgba(0,0,0,0.3);
    }

    .lsb-segment:last-child::after {
      display: none;
    }

    /* --- Stats row --- */
    .lsb-stats {
      display: flex;
      align-items: center;
      height: 24px;
      padding: 0 10px;
      gap: 4px;
      font-size: 10px;
      color: rgba(200, 200, 200, 0.8);
      white-space: nowrap;
      overflow: hidden;
    }

    .lsb-cat-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 1px 5px;
      border-radius: 3px;
      background: rgba(255,255,255,0.06);
      margin-right: 2px;
      transition: opacity 0.3s, transform 0.3s;
    }

    .lsb-cat-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .lsb-cat-count {
      font-variant-numeric: tabular-nums;
    }

    .lsb-cat-bytes {
      opacity: 0.6;
      font-variant-numeric: tabular-nums;
    }

    .lsb-spacer {
      flex: 1;
    }

    .lsb-total {
      font-size: 10px;
      color: rgba(200, 200, 200, 0.5);
      font-variant-numeric: tabular-nums;
      display: flex;
      gap: 8px;
    }

    .lsb-total-bytes {
      color: #4fc3f7;
    }

    .lsb-total-time {
      color: rgba(200, 200, 200, 0.4);
    }

    .lsb-total-cached {
      color: #a5d6a7;
      opacity: 0.8;
    }

    .lsb-cat-cached {
      color: #a5d6a7;
      opacity: 0.7;
      font-size: 9px;
    }

    .lsb-total-blocked {
      color: #ef9a9a;
      opacity: 0.8;
    }

    /* --- Status icon --- */
    .lsb-status-icon {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
      position: relative;
    }

    .lsb-spinner {
      width: 12px;
      height: 12px;
      border: 2px solid rgba(79, 195, 247, 0.2);
      border-top-color: #4fc3f7;
      border-radius: 50%;
      animation: lsb-spin 0.8s linear infinite;
    }

    @keyframes lsb-spin {
      to { transform: rotate(360deg); }
    }

    .lsb-checkmark {
      display: none;
      color: #66bb6a;
      font-size: 14px;
      line-height: 14px;
      animation: lsb-pop 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }

    @keyframes lsb-pop {
      0%   { transform: scale(0); opacity: 0; }
      60%  { transform: scale(1.3); }
      100% { transform: scale(1); opacity: 1; }
    }

    .lsb-status-icon.lsb-done .lsb-spinner {
      display: none;
    }

    .lsb-status-icon.lsb-done .lsb-checkmark {
      display: block;
    }

    /* --- Live activity indicator --- */
    .lsb-live-dot {
      display: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ef5350;
      animation: lsb-pulse 1.2s ease-in-out infinite;
    }

    .lsb-status-icon.lsb-live .lsb-spinner {
      display: none;
    }

    .lsb-status-icon.lsb-live .lsb-checkmark {
      display: none;
    }

    .lsb-status-icon.lsb-live .lsb-live-dot {
      display: block;
    }

    @keyframes lsb-pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%      { opacity: 0.4; transform: scale(0.75); }
    }

    .lsb-live-label {
      display: none;
      color: #ef5350;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .lsb-total.lsb-is-live .lsb-live-label {
      display: inline;
    }
  `;

  const SIZE_MAP = { compact: 20, normal: 28, large: 36 };
  const STATS_HEIGHT_MAP = { compact: 16, normal: 24, large: 32 };
  const FONT_MAP = { compact: "9px", normal: "10px", large: "12px" };

  let host, shadow, container, barTrack, statsRow, totalBytesEl, totalTimeEl, totalCachedEl, totalBlockedEl, statusIconEl, totalEl, liveLabelEl;
  let segmentEls = {};   // cat -> { wrapper, fill }
  let badgeEls = {};     // cat -> { root, count, bytes }
  let elapsedTimer = null;
  let currentElapsed = 0;
  let isActive = false;
  let fadeOutTimer = null;
  let hideTimer = null;
  let currentDisplayTime = 15;

  function applySettings(s) {
    if (!s || !host) return;
    const size = SIZE_MAP[s.barSize] || 28;
    const statsH = STATS_HEIGHT_MAP[s.barSize] || 24;
    const fontSize = FONT_MAP[s.barSize] || "10px";
    host.style.height = size + "px";
    if (statsRow) {
      statsRow.style.height = statsH + "px";
      statsRow.style.fontSize = fontSize;
    }

    const pos = s.position || "top";
    host.style.top = pos === "top" ? "0" : "auto";
    // 26px offset to clear Firefox status bar ("Loading...")
    host.style.bottom = pos === "bottom" ? "26px" : "auto";

    // Flip animation direction for bottom position
    if (container) {
      container.dataset.pos = pos;
    }

    if (s.displayTime) currentDisplayTime = s.displayTime;
  }

  function createUI() {
    host = document.createElement("lsb-host");
    try {
      shadow = host.attachShadow({ mode: "closed" });
    } catch (e) {
      return false;
    }

    const styleEl = document.createElement("style");
    styleEl.textContent = STYLES;
    shadow.appendChild(styleEl);

    container = document.createElement("div");
    container.className = "lsb-container";

    // Bar track with segments
    barTrack = document.createElement("div");
    barTrack.className = "lsb-bar-track";

    const sortedCats = Object.entries(CATEGORIES).sort((a, b) => a[1].order - b[1].order);

    for (const [name, cfg] of sortedCats) {
      const seg = document.createElement("div");
      seg.className = "lsb-segment";
      seg.style.flexBasis = "0%";

      const fill = document.createElement("div");
      fill.className = "lsb-segment-fill";
      fill.style.background = cfg.color;
      seg.appendChild(fill);

      barTrack.appendChild(seg);
      segmentEls[name] = { wrapper: seg, fill };
    }

    container.appendChild(barTrack);

    // Stats row
    statsRow = document.createElement("div");
    statsRow.className = "lsb-stats";

    for (const [name, cfg] of sortedCats) {
      const badge = document.createElement("span");
      badge.className = "lsb-cat-badge";
      badge.style.display = "none";

      const dot = document.createElement("span");
      dot.className = "lsb-cat-dot";
      dot.style.background = cfg.color;

      const label = document.createElement("span");
      label.textContent = cfg.label;
      label.style.color = cfg.color;
      label.style.opacity = "0.8";

      const count = document.createElement("span");
      count.className = "lsb-cat-count";

      const bytes = document.createElement("span");
      bytes.className = "lsb-cat-bytes";

      const cached = document.createElement("span");
      cached.className = "lsb-cat-cached";

      badge.appendChild(dot);
      badge.appendChild(label);
      badge.appendChild(count);
      badge.appendChild(cached);
      badge.appendChild(bytes);
      statsRow.appendChild(badge);

      badgeEls[name] = { root: badge, count, bytes, cached };
    }

    const spacer = document.createElement("span");
    spacer.className = "lsb-spacer";
    statsRow.appendChild(spacer);

    const total = document.createElement("span");
    total.className = "lsb-total";
    totalBytesEl = document.createElement("span");
    totalBytesEl.className = "lsb-total-bytes";
    totalCachedEl = document.createElement("span");
    totalCachedEl.className = "lsb-total-cached";
    totalBlockedEl = document.createElement("span");
    totalBlockedEl.className = "lsb-total-blocked";
    totalTimeEl = document.createElement("span");
    totalTimeEl.className = "lsb-total-time";
    total.appendChild(totalBytesEl);
    total.appendChild(totalCachedEl);
    total.appendChild(totalBlockedEl);
    total.appendChild(totalTimeEl);

    liveLabelEl = document.createElement("span");
    liveLabelEl.className = "lsb-live-label";
    liveLabelEl.textContent = "LIVE";
    total.appendChild(liveLabelEl);

    statusIconEl = document.createElement("span");
    statusIconEl.className = "lsb-status-icon";
    const spinner = document.createElement("span");
    spinner.className = "lsb-spinner";
    const checkmark = document.createElement("span");
    checkmark.className = "lsb-checkmark";
    checkmark.textContent = "\u2714";
    const liveDot = document.createElement("span");
    liveDot.className = "lsb-live-dot";
    statusIconEl.appendChild(spinner);
    statusIconEl.appendChild(checkmark);
    statusIconEl.appendChild(liveDot);
    total.appendChild(statusIconEl);

    totalEl = total;
    statsRow.appendChild(total);

    container.appendChild(statsRow);
    shadow.appendChild(container);
    document.documentElement.appendChild(host);
    return true;
  }

  function formatBytes(b) {
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    return (b / 1048576).toFixed(1) + " MB";
  }

  function showBar() {
    if (!container) return;
    isActive = true;
    if (fadeOutTimer) { clearTimeout(fadeOutTimer); fadeOutTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    container.classList.remove("lsb-fade-out");
    container.classList.add("lsb-visible");

    // Reset all segments
    for (const name of Object.keys(CATEGORIES)) {
      segmentEls[name].wrapper.style.flexBasis = "0%";
      segmentEls[name].fill.style.width = "0%";
      badgeEls[name].root.style.display = "none";
      badgeEls[name].count.textContent = "";
      badgeEls[name].bytes.textContent = "";
      badgeEls[name].cached.textContent = "";
    }

    totalBytesEl.textContent = "0 B";
    totalCachedEl.textContent = "";
    totalBlockedEl.textContent = "";
    totalTimeEl.textContent = "0.0s";
    statusIconEl.classList.remove("lsb-done");
    statusIconEl.classList.remove("lsb-live");
    totalEl.classList.remove("lsb-is-live");

    currentElapsed = 0;
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = setInterval(() => {
      currentElapsed += 100;
      if (totalTimeEl) totalTimeEl.textContent = (currentElapsed / 1000).toFixed(1) + "s";
    }, 100);
  }

  function updateStats(msg) {
    if (!container) return;
    if (msg.settings) applySettings(msg.settings);
    const cats = msg.categories || {};
    const totalStarted = msg.totalStarted || 0;
    const totalBytes = msg.totalBytes || 0;

    // Calculate proportions for bar segments based on started requests
    for (const [name] of Object.entries(CATEGORIES)) {
      const cat = cats[name];
      if (cat && cat.started > 0) {
        // Segment width proportional to request count
        const proportion = (cat.started / totalStarted) * 100;
        segmentEls[name].wrapper.style.flexBasis = proportion + "%";

        // Fill within segment = completion ratio
        const fillPct = Math.min(Math.round((cat.completed / cat.started) * 100), 100);
        segmentEls[name].fill.style.width = fillPct + "%";

        // Badge
        badgeEls[name].root.style.display = "inline-flex";
        badgeEls[name].count.textContent = cat.completed + "/" + cat.started;
        badgeEls[name].cached.textContent = cat.cached > 0 ? " \u29C9" + cat.cached : "";
        badgeEls[name].bytes.textContent = cat.bytes > 0 ? " " + formatBytes(cat.bytes) : "";
      } else {
        segmentEls[name].wrapper.style.flexBasis = "0%";
        segmentEls[name].fill.style.width = "0%";
        badgeEls[name].root.style.display = "none";
      }
    }

    totalBytesEl.textContent = formatBytes(totalBytes);
    const cached = msg.totalCached || 0;
    totalCachedEl.textContent = cached > 0 ? "\u29C9" + cached + " cached" : "";
    const blocked = msg.totalBlocked || 0;
    totalBlockedEl.textContent = blocked > 0 ? "\u26D4" + blocked + " blocked" : "";
    currentElapsed = msg.elapsed || 0;
    totalTimeEl.textContent = (currentElapsed / 1000).toFixed(1) + "s";
  }

  function completeBar(msg) {
    if (!container) return;
    if (msg.settings) applySettings(msg.settings);
    isActive = false;
    statusIconEl.classList.add("lsb-done");

    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }

    // Fill all active segments to 100% and show final stats
    const cats = msg.categories || {};
    for (const name of Object.keys(CATEGORIES)) {
      if (cats[name] && cats[name].started > 0) {
        segmentEls[name].fill.style.width = "100%";
        badgeEls[name].root.style.display = "inline-flex";
        badgeEls[name].count.textContent = cats[name].completed + "/" + cats[name].started;
        badgeEls[name].cached.textContent = cats[name].cached > 0 ? " \u29C9" + cats[name].cached : "";
        badgeEls[name].bytes.textContent = cats[name].bytes > 0 ? " " + formatBytes(cats[name].bytes) : "";

        const proportion = (cats[name].started / (msg.totalStarted || 1)) * 100;
        segmentEls[name].wrapper.style.flexBasis = proportion + "%";
      }
    }

    totalBytesEl.textContent = formatBytes(msg.totalBytes || 0);
    const cached = msg.totalCached || 0;
    totalCachedEl.textContent = cached > 0 ? "\u29C9" + cached + " cached" : "";
    const blocked = msg.totalBlocked || 0;
    totalBlockedEl.textContent = blocked > 0 ? "\u26D4" + blocked + " blocked" : "";
    totalTimeEl.textContent = ((msg.elapsed || 0) / 1000).toFixed(1) + "s";

    if (fadeOutTimer) clearTimeout(fadeOutTimer);
    if (hideTimer) clearTimeout(hideTimer);

    const delay = currentDisplayTime * 1000;
    fadeOutTimer = setTimeout(() => {
      if (!isActive) container.classList.add("lsb-fade-out");
    }, delay);

    hideTimer = setTimeout(() => {
      if (!isActive) {
        container.classList.remove("lsb-visible");
        container.classList.remove("lsb-fade-out");
      }
    }, delay + 1200);
  }

  // --- Init ---

  if (!createUI()) return;

  function postUpdate(msg) {
    if (!container) return;
    // Update stats in-place without resetting fade-out timers
    const cats = msg.categories || {};
    const totalStarted = msg.totalStarted || 0;

    for (const [name] of Object.entries(CATEGORIES)) {
      const cat = cats[name];
      if (cat && cat.started > 0) {
        const proportion = (cat.started / totalStarted) * 100;
        segmentEls[name].wrapper.style.flexBasis = proportion + "%";
        segmentEls[name].fill.style.width = "100%";
        badgeEls[name].root.style.display = "inline-flex";
        badgeEls[name].count.textContent = cat.completed + "/" + cat.started;
        badgeEls[name].cached.textContent = cat.cached > 0 ? " \u29C9" + cat.cached : "";
        badgeEls[name].bytes.textContent = cat.bytes > 0 ? " " + formatBytes(cat.bytes) : "";
      }
    }

    totalBytesEl.textContent = formatBytes(msg.totalBytes || 0);
    const cached = msg.totalCached || 0;
    totalCachedEl.textContent = cached > 0 ? "\u29C9" + cached + " cached" : "";
    const blocked = msg.totalBlocked || 0;
    totalBlockedEl.textContent = blocked > 0 ? "\u26D4" + blocked + " blocked" : "";
  }

  function liveStart() {
    if (!container) return;
    // Cancel pending fade-out — keep bar visible
    if (fadeOutTimer) { clearTimeout(fadeOutTimer); fadeOutTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    container.classList.remove("lsb-fade-out");
    container.classList.add("lsb-visible");
    statusIconEl.classList.remove("lsb-done");
    statusIconEl.classList.add("lsb-live");
    totalEl.classList.add("lsb-is-live");
  }

  function liveStop() {
    if (!container) return;
    statusIconEl.classList.remove("lsb-live");
    statusIconEl.classList.add("lsb-done");
    totalEl.classList.remove("lsb-is-live");

    // Start fade-out timer from now
    const delay = currentDisplayTime * 1000;
    if (fadeOutTimer) clearTimeout(fadeOutTimer);
    if (hideTimer) clearTimeout(hideTimer);
    fadeOutTimer = setTimeout(() => {
      if (!isActive) container.classList.add("lsb-fade-out");
    }, delay);
    hideTimer = setTimeout(() => {
      if (!isActive) {
        container.classList.remove("lsb-visible");
        container.classList.remove("lsb-fade-out");
      }
    }, delay + 1200);
  }

  browser.runtime.onMessage.addListener((msg) => {
    switch (msg.type) {
      case "init":
        showBar();
        break;
      case "progress-update":
        updateStats(msg);
        break;
      case "complete":
        completeBar(msg);
        break;
      case "post-update":
        postUpdate(msg);
        break;
      case "live-start":
        liveStart();
        break;
      case "live-stop":
        liveStop();
        break;
    }
  });

  // Click to dismiss
  host.addEventListener("click", () => {
    isActive = false;
    if (fadeOutTimer) { clearTimeout(fadeOutTimer); fadeOutTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
    container.classList.add("lsb-fade-out");
    setTimeout(() => {
      container.classList.remove("lsb-visible");
      container.classList.remove("lsb-fade-out");
    }, 800);
  });

  browser.runtime.sendMessage({ type: "content-ready" }).catch(() => {});
})();
