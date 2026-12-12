const DEFAULTS = {
  enabled: true,
  alwaysPlayChannels: {}
};

const enabledToggle = document.querySelector("#enabled");
const channelStatus = document.querySelector("#channel-status");
const channelAction = document.querySelector("#channel-action");
const settingsStatus = document.querySelector("#settings-status");

let currentChannel = null;
let savedChannels = {};

async function saveSettings(update) {
  try {
    await chrome.storage.local.set(update);
    settingsStatus.textContent = "";
    return true;
  } catch (error) {
    console.error("Auto Playback could not save settings:", error);
    settingsStatus.textContent = "Could not save settings. Check Chrome extension storage.";
    return false;
  }
}

function normalizeSavedChannels(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

function hasSavedChannel(channelId) {
  return Boolean(channelId &&
    Object.prototype.hasOwnProperty.call(savedChannels, channelId));
}

function renderCurrentChannel(state) {
  currentChannel = state?.channelId
    ? {
        id: state.channelId,
        name: state.channelName || state.channelId
      }
    : null;

  if (!state?.videoId) {
    channelStatus.textContent = "Open a YouTube video or Short to manage its channel.";
    channelAction.disabled = true;
    return;
  }
  if (!currentChannel) {
    channelStatus.textContent = "YouTube has not exposed a channel ID for this page yet.";
    channelAction.disabled = true;
    return;
  }

  const isSaved = hasSavedChannel(currentChannel.id);
  channelStatus.textContent = currentChannel.name;
  channelAction.disabled = false;
  channelAction.textContent = isSaved
    ? "Remove this channel"
    : "Always play this channel";
}

async function removeChannel(channelId) {
  const updated = { ...savedChannels };
  delete updated[channelId];
  if (!await saveSettings({ alwaysPlayChannels: updated })) return;
  savedChannels = updated;
  renderCurrentChannel(currentChannel ? {
    videoId: "current",
    channelId: currentChannel.id,
    channelName: currentChannel.name
  } : null);
}

async function toggleCurrentChannel() {
  if (!currentChannel) return;
  if (hasSavedChannel(currentChannel.id)) {
    await removeChannel(currentChannel.id);
    return;
  }

  const updated = {
    ...savedChannels,
    [currentChannel.id]: currentChannel.name
  };
  if (!await saveSettings({ alwaysPlayChannels: updated })) return;
  savedChannels = updated;
  renderCurrentChannel({
    videoId: "current",
    channelId: currentChannel.id,
    channelName: currentChannel.name
  });
}

async function loadCurrentTabState() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) {
    renderCurrentChannel(null);
    return;
  }

  let hostname;
  try {
    hostname = new URL(tab.url).hostname;
  } catch (error) {
    console.error("Auto Playback could not read the active tab URL:", error);
    renderCurrentChannel(null);
    return;
  }
  if (hostname !== "www.youtube.com") {
    renderCurrentChannel(null);
    return;
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "GET_CHANNEL" });
    renderCurrentChannel(response);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Receiving end does not exist")) {
      renderCurrentChannel(null);
      return;
    }
    console.error("Auto Playback could not read the current YouTube channel:", error);
    channelStatus.textContent = "Could not read the current tab. Try reloading YouTube.";
    channelAction.disabled = true;
  }
}

async function initializePopup() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  enabledToggle.checked = typeof stored.enabled === "boolean"
    ? stored.enabled
    : DEFAULTS.enabled;
  savedChannels = normalizeSavedChannels(stored.alwaysPlayChannels);
  await loadCurrentTabState();
}

enabledToggle.addEventListener("change", () => {
  const nextValue = enabledToggle.checked;
  void saveSettings({ enabled: nextValue }).then((saved) => {
    if (!saved) enabledToggle.checked = !nextValue;
  });
});

channelAction.addEventListener("click", () => {
  void toggleCurrentChannel();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes.alwaysPlayChannels) return;
  savedChannels = normalizeSavedChannels(changes.alwaysPlayChannels.newValue);
  renderCurrentChannel(currentChannel ? {
    videoId: "current",
    channelId: currentChannel.id,
    channelName: currentChannel.name
  } : null);
});

initializePopup().catch((error) => {
  console.error("Auto Playback popup could not initialize:", error);
  channelStatus.textContent = "Settings could not be loaded.";
});
