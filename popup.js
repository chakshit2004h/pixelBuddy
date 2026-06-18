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
const CHECKOUT_URL = "https://pixelbuddy.lemonsqueezy.com/checkout/buy/f782eee7-6fab-421d-9fec-8702477f7e42";
const LICENSE_ACTIVATION_URL = "https://api.lemonsqueezy.com/v1/licenses/activate";
const LICENSE_STORAGE_KEY = "pixelBuddyLicense";
const fields = ["enabled", "walking", "breakReminders", "fireOnResume"];
let settings = { ...DEFAULT_SETTINGS };
const lockedView = document.getElementById("lockedView");
const activeView = document.getElementById("activeView");
const buyButton = document.getElementById("buyButton");
const licenseKeyInput = document.getElementById("licenseKey");
const activateLicenseButton = document.getElementById("activateLicense");
const licenseMessage = document.getElementById("licenseMessage");

function save() {
  chrome.storage.local.set({ pixelBuddySettings: settings });
}

function showMessage(text, type = "") {
  licenseMessage.textContent = text;
  licenseMessage.className = `message ${type}`.trim();
}

function showActiveView() {
  lockedView.hidden = true;
  activeView.hidden = false;
}

function showLockedView() {
  lockedView.hidden = false;
  activeView.hidden = true;
}

function isActiveLicense(license) {
  return license && license.status === "active" && license.licenseKey && license.instanceId;
}

function loadSettings(result) {
  settings = { ...DEFAULT_SETTINGS, ...(result.pixelBuddySettings || {}) };
  for (const id of fields) {
    document.getElementById(id).checked = settings[id] !== false;
  }
}

chrome.storage.local.get(["pixelBuddySettings", LICENSE_STORAGE_KEY], (result) => {
  loadSettings(result);
  if (isActiveLicense(result[LICENSE_STORAGE_KEY])) showActiveView();
  else showLockedView();
});

for (const id of fields) {
  document.getElementById(id).addEventListener("change", (event) => {
    settings[id] = event.target.checked;
    save();
  });
}

document.getElementById("options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

buyButton.addEventListener("click", () => {
  chrome.tabs.create({ url: CHECKOUT_URL });
});

activateLicenseButton.addEventListener("click", async () => {
  const licenseKey = licenseKeyInput.value.trim();
  if (!licenseKey) {
    showMessage("Enter your license key.", "error");
    return;
  }

  activateLicenseButton.disabled = true;
  showMessage("Activating license...");

  try {
    const body = new URLSearchParams({
      license_key: licenseKey,
      instance_name: "Pixel Buddy Chrome Extension"
    });
    const response = await fetch(LICENSE_ACTIVATION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const result = await response.json();

    if (!response.ok || !result.activated || !result.instance || !result.instance.id) {
      const message = result.error || "License activation failed.";
      throw new Error(message);
    }

    await chrome.storage.local.set({
      pixelBuddyLicense: {
        status: "active",
        licenseKey: licenseKey,
        instanceId: result.instance.id,
        activatedAt: new Date().toISOString(),
        lastVerifiedAt: new Date().toISOString()
      }
    });

    showMessage("License activated. Refresh open tabs to start Pixel Buddy.", "success");
    showActiveView();
  } catch (error) {
    showMessage(error.message || "License activation failed.", "error");
  } finally {
    activateLicenseButton.disabled = false;
  }
});
