/* Loading Stats Bar — options page */

const DEFAULTS = {
  displayTime: 15,
  position: "top",
  barSize: "normal",
  postLoadUpdates: true,
  showBlocked: true,
};

const displayTimeInput = document.getElementById("displayTime");
const displayTimeValue = document.getElementById("displayTimeValue");
const positionSelect = document.getElementById("position");
const barSizeSelect = document.getElementById("barSize");
const postLoadCheckbox = document.getElementById("postLoadUpdates");
const showBlockedCheckbox = document.getElementById("showBlocked");
const statusEl = document.getElementById("status");

// Load saved settings
browser.storage.sync.get(DEFAULTS).then((settings) => {
  displayTimeInput.value = settings.displayTime;
  displayTimeValue.textContent = settings.displayTime + "s";
  positionSelect.value = settings.position;
  barSizeSelect.value = settings.barSize;
  postLoadCheckbox.checked = settings.postLoadUpdates;
  showBlockedCheckbox.checked = settings.showBlocked;
});

function save() {
  const settings = {
    displayTime: parseInt(displayTimeInput.value, 10),
    position: positionSelect.value,
    barSize: barSizeSelect.value,
    postLoadUpdates: postLoadCheckbox.checked,
    showBlocked: showBlockedCheckbox.checked,
  };

  browser.storage.sync.set(settings).then(() => {
    statusEl.textContent = "Zapisano ✓";
    statusEl.classList.add("show");
    setTimeout(() => statusEl.classList.remove("show"), 1500);
  });
}

displayTimeInput.addEventListener("input", () => {
  displayTimeValue.textContent = displayTimeInput.value + "s";
  save();
});

positionSelect.addEventListener("change", save);
barSizeSelect.addEventListener("change", save);
postLoadCheckbox.addEventListener("change", save);
showBlockedCheckbox.addEventListener("change", save);
