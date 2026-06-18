const DEFAULT_SETTINGS = {
  enabled: true,
  walking: true,
  breakReminders: true,
  breakMinutes: 30,
  size: "small",
  personality: "friendly",
  speed: 0.45,
  distractionWarning: true,
  distractingDomains: ["youtube.com", "instagram.com", "facebook.com", "x.com"],
  autoHideBubble: true,
  specialAnimations: true,
  specialFrequency: 28,
  powerIntensity: "high",
  fireOnResume: true
};
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const stored = await chrome.storage.local.get(["pixelBuddySettings"]);
  if (!stored.pixelBuddySettings) {
    await chrome.storage.local.set({ pixelBuddySettings: DEFAULT_SETTINGS });
  }
});


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "OPEN_OPTIONS_PAGE") {
    chrome.runtime.openOptionsPage(() => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ ok: true });
      }
    });
    return true;
  }

  return false;
});
