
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
const LICENSE_STORAGE_KEY = "pixelBuddyLicense";

(async () => {
const licenseResult = await chrome.storage.local.get([LICENSE_STORAGE_KEY]);
const license = licenseResult[LICENSE_STORAGE_KEY];
if (!license || license.status !== "active" || !license.licenseKey || !license.instanceId) {
  document.body.innerHTML = `
    <main class="wrap">
      <section class="hero">
        <img src="assets/icon48.png" alt="Pixel Buddy">
        <div>
          <h1>Pixel Buddy</h1>
          <p>Unlock the complete extension from the popup before using settings.</p>
        </div>
      </section>
    </main>`;
  return;
}

const fields = ["enabled","walking","breakReminders","breakMinutes","size","personality","speed","distractionWarning","distractingDomains","autoHideBubble","specialAnimations","specialFrequency","fireOnResume"];
const el = Object.fromEntries(fields.map(id => [id, document.getElementById(id)]));

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]));
}

function fill(settings) {
  el.enabled.checked = !!settings.enabled;
  el.walking.checked = !!settings.walking;
  el.fireOnResume.checked = settings.fireOnResume !== false;
  el.breakReminders.checked = !!settings.breakReminders;
  el.distractionWarning.checked = !!settings.distractionWarning;
  el.autoHideBubble.checked = settings.autoHideBubble !== false;
  el.specialAnimations.checked = settings.specialAnimations !== false;
  el.breakMinutes.value = settings.breakMinutes ?? 30;
  el.size.value = settings.size || "small";
  el.personality.value = settings.personality || "friendly";
  el.speed.value = settings.speed ?? 0.45;
  el.specialFrequency.value = settings.specialFrequency ?? 28;
  el.distractingDomains.value = Array.isArray(settings.distractingDomains) ? settings.distractingDomains.join("\n") : "";
}

function readSettings() {
  return {
    enabled: el.enabled.checked,
    walking: el.walking.checked,
    fireOnResume: el.fireOnResume.checked,
    breakReminders: el.breakReminders.checked,
    breakMinutes: Math.max(1, Math.min(240, Number(el.breakMinutes.value || 30))),
    size: el.size.value,
    personality: el.personality.value,
    speed: Math.max(0.2, Math.min(3, Number(el.speed.value || 0.45))),
    distractionWarning: el.distractionWarning.checked,
    autoHideBubble: el.autoHideBubble.checked,
    specialAnimations: el.specialAnimations.checked,
    specialFrequency: Math.max(10, Math.min(180, Number(el.specialFrequency.value || 28))),
    powerIntensity: "high",
    distractingDomains: el.distractingDomains.value.split("\n")
      .map(x => x.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0])
      .filter(Boolean)
  };
}

function loadNotes() {
  chrome.storage.local.get(["pixelBuddyNotes"], result => {
    const notes = Array.isArray(result.pixelBuddyNotes) ? result.pixelBuddyNotes : [];
    const box = document.getElementById("notes");
    if (!notes.length) {
      box.innerHTML = '<p class="empty">No notes saved yet.</p>';
      return;
    }
    box.innerHTML = notes.map(note => `
      <article class="note">
        <a href="${escapeHtml(note.url)}" target="_blank" rel="noreferrer">${escapeHtml(note.title || "Untitled page")}</a>
        <small>${escapeHtml(new Date(note.createdAt).toLocaleString())}</small>
        <small>${escapeHtml(note.url || "")}</small>
      </article>
    `).join("");
  });
}

chrome.storage.local.get(["pixelBuddySettings"], result => {
  fill({ ...DEFAULT_SETTINGS, ...(result.pixelBuddySettings || {}) });
  loadNotes();
});

document.getElementById("save").addEventListener("click", () => {
  chrome.storage.local.set({ pixelBuddySettings: readSettings() }, () => alert("Settings saved. Refresh current tabs if needed."));
});

document.getElementById("reset").addEventListener("click", () => {
  chrome.storage.local.set({ pixelBuddySettings: DEFAULT_SETTINGS }, () => {
    fill(DEFAULT_SETTINGS);
    alert("Defaults restored.");
  });
});

document.getElementById("clearNotes").addEventListener("click", () => {
  if (confirm("Clear all saved notes?")) chrome.storage.local.set({ pixelBuddyNotes: [] }, loadNotes);
});

document.getElementById("exportNotes").addEventListener("click", () => {
  chrome.storage.local.get(["pixelBuddyNotes"], result => {
    const notes = Array.isArray(result.pixelBuddyNotes) ? result.pixelBuddyNotes : [];
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pixel-buddy-notes.json";
    a.click();
    URL.revokeObjectURL(url);
  });
});
})();
