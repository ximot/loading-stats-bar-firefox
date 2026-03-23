/* Loading Stats Bar — options page */

const DEFAULTS = {
  displayTime: 15,
  position: "top",
  barSize: "normal",
  postLoadUpdates: true,
  showBlocked: true,
  detectLiveActivity: false,
  liveTimeout: 5,
};

const displayTimeInput = document.getElementById("displayTime");
const displayTimeValue = document.getElementById("displayTimeValue");
const positionSelect = document.getElementById("position");
const barSizeSelect = document.getElementById("barSize");
const postLoadCheckbox = document.getElementById("postLoadUpdates");
const showBlockedCheckbox = document.getElementById("showBlocked");
const detectLiveCheckbox = document.getElementById("detectLiveActivity");
const liveTimeoutSetting = document.getElementById("liveTimeoutSetting");
const liveTimeoutInput = document.getElementById("liveTimeout");
const liveTimeoutValue = document.getElementById("liveTimeoutValue");
const statusEl = document.getElementById("status");

function updateLiveVisibility() {
  liveTimeoutSetting.style.display = detectLiveCheckbox.checked ? "block" : "none";
}

// Load saved settings
browser.storage.sync.get(DEFAULTS).then((settings) => {
  displayTimeInput.value = settings.displayTime;
  displayTimeValue.textContent = settings.displayTime + "s";
  positionSelect.value = settings.position;
  barSizeSelect.value = settings.barSize;
  postLoadCheckbox.checked = settings.postLoadUpdates;
  showBlockedCheckbox.checked = settings.showBlocked;
  detectLiveCheckbox.checked = settings.detectLiveActivity;
  liveTimeoutInput.value = settings.liveTimeout;
  liveTimeoutValue.textContent = settings.liveTimeout + "s";
  updateLiveVisibility();
});

function save() {
  const settings = {
    displayTime: parseInt(displayTimeInput.value, 10),
    position: positionSelect.value,
    barSize: barSizeSelect.value,
    postLoadUpdates: postLoadCheckbox.checked,
    showBlocked: showBlockedCheckbox.checked,
    detectLiveActivity: detectLiveCheckbox.checked,
    liveTimeout: parseInt(liveTimeoutInput.value, 10),
  };

  browser.storage.sync.set(settings).then(() => {
    statusEl.textContent = "Saved \u2713";
    statusEl.classList.add("show");
    setTimeout(() => statusEl.classList.remove("show"), 1500);
  });
}

displayTimeInput.addEventListener("input", () => {
  displayTimeValue.textContent = displayTimeInput.value + "s";
  save();
});

liveTimeoutInput.addEventListener("input", () => {
  liveTimeoutValue.textContent = liveTimeoutInput.value + "s";
  save();
});

detectLiveCheckbox.addEventListener("change", () => {
  updateLiveVisibility();
  save();
});

positionSelect.addEventListener("change", save);
barSizeSelect.addEventListener("change", save);
postLoadCheckbox.addEventListener("change", save);
showBlockedCheckbox.addEventListener("change", save);
