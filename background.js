/* Loading Stats Bar — background script
 * Monitors network traffic per tab, categorized by resource type. */

const tabStats = new Map();

// Settings with defaults
let settings = {
  displayTime: 15,
  position: "top",
  barSize: "normal",
  postLoadUpdates: true,
  showBlocked: true,
  detectLiveActivity: false,
  liveTimeout: 5,
};

browser.storage.sync.get(settings).then((s) => { settings = s; });
browser.storage.onChanged.addListener((changes) => {
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (key in settings) settings[key] = newValue;
  }
});

// Resource type categories
const TYPE_MAP = {
  main_frame: "doc",
  sub_frame: "doc",
  stylesheet: "css",
  script: "js",
  image: "img",
  imageset: "img",
  font: "font",
  xmlhttprequest: "xhr",
  fetch: "xhr",
  media: "media",
  websocket: "other",
  ping: "other",
  beacon: "other",
  csp_report: "other",
  object: "other",
  object_subrequest: "other",
  xslt: "other",
  other: "other",
};

function categorize(type) {
  return TYPE_MAP[type] || "other";
}

function createCategoryState() {
  return { started: 0, completed: 0, cached: 0, blocked: 0, bytes: 0, expectedBytes: 0 };
}

function createTabState() {
  return {
    categories: {
      doc: createCategoryState(),
      css: createCategoryState(),
      js: createCategoryState(),
      img: createCategoryState(),
      font: createCategoryState(),
      xhr: createCategoryState(),
      media: createCategoryState(),
      other: createCategoryState(),
    },
    requestTypes: new Map(), // requestId -> category name
    contentLengths: new Map(), // requestId -> content-length
    totalBytes: 0,
    totalExpected: 0,
    totalStarted: 0,
    totalCompleted: 0,
    totalCached: 0,
    totalBlocked: 0,
    isLoading: false,
    lastXhrTime: 0,       // timestamp of last XHR/fetch activity
    liveActive: false,     // currently in live mode
    liveCheckTimer: null,  // interval for checking live timeout
    pendingXhr: 0,         // in-flight XHR/fetch requests
    startTime: 0,
    throttleTimer: null,
    contentReady: false,
    pendingMessage: null,
  };
}

// --- Progress algorithm ---

function calculateProgress(stats) {
  if (stats.totalStarted === 0) return 0;

  const requestProgress = stats.totalCompleted / stats.totalStarted;

  let byteProgress = requestProgress;
  if (stats.totalExpected > 0) {
    byteProgress = Math.min(stats.totalBytes / stats.totalExpected, 1);
  }

  const byteWeight = stats.totalExpected > 0 ? 0.6 : 0;
  let progress = byteWeight * byteProgress + (1 - byteWeight) * requestProgress;

  // Clamp to [0, 0.95] while loading — 100% only on tab "complete"
  progress = Math.max(0, Math.min(progress, stats.isLoading ? 0.95 : 1));

  return progress;
}

function buildCategorySummary(stats) {
  const cats = {};
  for (const [name, cat] of Object.entries(stats.categories)) {
    if (cat.started > 0) {
      cats[name] = {
        started: cat.started,
        completed: cat.completed,
        cached: cat.cached,
        blocked: cat.blocked,
        bytes: cat.bytes,
      };
    }
  }
  return cats;
}

// --- Throttled messaging ---

function buildMessage(stats) {
  return {
    type: "progress-update",
    progress: calculateProgress(stats),
    totalBytes: stats.totalBytes,
    totalCompleted: stats.totalCompleted,
    totalStarted: stats.totalStarted,
    totalCached: stats.totalCached,
    totalBlocked: settings.showBlocked ? stats.totalBlocked : 0,
    elapsed: Date.now() - stats.startTime,
    categories: buildCategorySummary(stats),
    settings: {
      displayTime: settings.displayTime,
      position: settings.position,
      barSize: settings.barSize,
      detectLiveActivity: settings.detectLiveActivity,
    },
  };
}

function sendStatsToTab(tabId) {
  const stats = tabStats.get(tabId);
  if (!stats) return;

  const msg = buildMessage(stats);

  if (!stats.contentReady) {
    stats.pendingMessage = msg;
    return;
  }

  browser.tabs.sendMessage(tabId, msg).catch(() => {});
}

function scheduleSend(tabId) {
  const stats = tabStats.get(tabId);
  if (!stats || stats.throttleTimer) return;

  stats.throttleTimer = setTimeout(() => {
    stats.throttleTimer = null;
    sendStatsToTab(tabId);
  }, 60);
}

// --- Live activity detection ---

function startLiveCheck(tabId, stats) {
  if (stats.liveCheckTimer) return;
  stats.liveCheckTimer = setInterval(() => {
    const current = tabStats.get(tabId);
    if (!current || current !== stats) {
      clearInterval(stats.liveCheckTimer);
      stats.liveCheckTimer = null;
      return;
    }
    const elapsed = Date.now() - stats.lastXhrTime;
    const timeout = (settings.liveTimeout || 5) * 1000;
    if (stats.pendingXhr === 0 && elapsed > timeout) {
      stats.liveActive = false;
      clearInterval(stats.liveCheckTimer);
      stats.liveCheckTimer = null;
      browser.tabs.sendMessage(tabId, { type: "live-stop" }).catch(() => {});
    } else {
      // Send live update with current stats
      const update = buildMessage(current);
      update.type = "post-update";
      browser.tabs.sendMessage(tabId, update).catch(() => {});
    }
  }, 500);
}

// --- Tab lifecycle ---

browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    const old = tabStats.get(tabId);
    if (old && old.throttleTimer) clearTimeout(old.throttleTimer);

    const state = createTabState();
    state.isLoading = true;
    state.startTime = Date.now();
    tabStats.set(tabId, state);

    browser.tabs.sendMessage(tabId, { type: "init" }).catch(() => {});
  } else if (changeInfo.status === "complete") {
    const stats = tabStats.get(tabId);
    if (stats) {
      stats.isLoading = false;
      const msg = buildMessage(stats);
      msg.type = "complete";
      msg.progress = 1;

      if (!stats.contentReady) {
        stats.pendingMessage = msg;
      } else {
        browser.tabs.sendMessage(tabId, msg).catch(() => {});
      }

      // Keep sending post-load updates (lazy-loaded resources)
      if (settings.postLoadUpdates) {
        let postLoadUpdates = 0;
        const postLoadTimer = setInterval(() => {
          postLoadUpdates++;
          const current = tabStats.get(tabId);
          if (!current || current !== stats || postLoadUpdates > 20) {
            clearInterval(postLoadTimer);
            return;
          }
          const update = buildMessage(current);
          update.type = "post-update";
          browser.tabs.sendMessage(tabId, update).catch(() => {});
        }, 500);
      }
    }
  }
});

browser.tabs.onRemoved.addListener((tabId) => {
  const stats = tabStats.get(tabId);
  if (stats) {
    if (stats.throttleTimer) clearTimeout(stats.throttleTimer);
    if (stats.liveCheckTimer) clearInterval(stats.liveCheckTimer);
  }
  tabStats.delete(tabId);
});

// --- Content script readiness ---

browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "content-ready" && sender.tab) {
    const tabId = sender.tab.id;
    const stats = tabStats.get(tabId);
    if (stats) {
      stats.contentReady = true;

      // Always send init first to set up the bar
      browser.tabs.sendMessage(tabId, { type: "init" }).catch(() => {});

      if (stats.pendingMessage) {
        // Small delay so content script processes "init" first
        const pending = stats.pendingMessage;
        stats.pendingMessage = null;
        setTimeout(() => {
          browser.tabs.sendMessage(tabId, pending).catch(() => {});
        }, 10);
      } else if (!stats.isLoading) {
        // Loading finished before content-ready, no pending — build complete now
        const msg = buildMessage(stats);
        msg.type = "complete";
        msg.progress = 1;
        setTimeout(() => {
          browser.tabs.sendMessage(tabId, msg).catch(() => {});
        }, 10);
      }
    }
  }
});

// --- Network monitoring ---

const requestFilter = { urls: ["<all_urls>"] };

browser.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const stats = tabStats.get(details.tabId);
    if (!stats) return;

    const cat = categorize(details.type);
    stats.requestTypes.set(details.requestId, cat);
    stats.categories[cat].started++;
    stats.totalStarted++;

    // Track XHR/fetch activity for live detection
    if (!stats.isLoading && (cat === "xhr") && settings.detectLiveActivity) {
      stats.pendingXhr++;
      stats.lastXhrTime = Date.now();
      if (!stats.liveActive) {
        stats.liveActive = true;
        browser.tabs.sendMessage(details.tabId, { type: "live-start" }).catch(() => {});
        startLiveCheck(details.tabId, stats);
      }
    }

    // filterResponseData for main_frame only
    if (details.type === "main_frame") {
      try {
        const filter = browser.webRequest.filterResponseData(details.requestId);
        filter.ondata = (event) => {
          const len = event.data.byteLength;
          stats.categories[cat].bytes += len;
          stats.totalBytes += len;
          filter.write(event.data);
          scheduleSend(details.tabId);
        };
        filter.onstop = () => filter.disconnect();
        filter.onerror = () => filter.disconnect();
      } catch (e) {
        // not available
      }
    }

    scheduleSend(details.tabId);
  },
  requestFilter,
  ["blocking"]
);

browser.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const stats = tabStats.get(details.tabId);
    if (!stats) return;

    const clHeader = details.responseHeaders.find(
      (h) => h.name.toLowerCase() === "content-length"
    );
    if (clHeader && clHeader.value) {
      const len = parseInt(clHeader.value, 10);
      if (len > 0) {
        const cat = stats.requestTypes.get(details.requestId) || "other";
        stats.categories[cat].expectedBytes += len;
        stats.totalExpected += len;
        stats.contentLengths.set(details.requestId, { len, cat });
      }
    }
  },
  requestFilter,
  ["responseHeaders"]
);

browser.webRequest.onCompleted.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const stats = tabStats.get(details.tabId);
    if (!stats) return;

    const cat = stats.requestTypes.get(details.requestId) || "other";
    stats.categories[cat].completed++;
    stats.totalCompleted++;

    // Track XHR completion for live detection
    if (!stats.isLoading && cat === "xhr" && stats.pendingXhr > 0) {
      stats.pendingXhr--;
      stats.lastXhrTime = Date.now();
    }

    if (details.fromCache) {
      stats.categories[cat].cached++;
      stats.totalCached++;
    }

    // For non-main_frame: use Content-Length as byte estimate
    if (details.type !== "main_frame") {
      const cl = stats.contentLengths.get(details.requestId);
      if (cl) {
        stats.categories[cl.cat].bytes += cl.len;
        stats.totalBytes += cl.len;
        stats.contentLengths.delete(details.requestId);
      }
    }

    stats.requestTypes.delete(details.requestId);
    scheduleSend(details.tabId);
  },
  requestFilter
);

browser.webRequest.onErrorOccurred.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const stats = tabStats.get(details.tabId);
    if (!stats) return;

    const cat = stats.requestTypes.get(details.requestId) || "other";
    stats.categories[cat].completed++;
    stats.totalCompleted++;

    // Track XHR completion for live detection
    if (!stats.isLoading && cat === "xhr" && stats.pendingXhr > 0) {
      stats.pendingXhr--;
    }

    // Detect blocked requests (tracking protection, content blockers)
    const blockedErrors = [
      "NS_ERROR_ABORT",
      "NS_BINDING_ABORTED",
      "NS_ERROR_UNKNOWN_HOST",
    ];
    if (details.error && blockedErrors.some((e) => details.error.includes(e))) {
      stats.categories[cat].blocked++;
      stats.totalBlocked++;
    }

    stats.contentLengths.delete(details.requestId);
    stats.requestTypes.delete(details.requestId);
    scheduleSend(details.tabId);
  },
  requestFilter
);
