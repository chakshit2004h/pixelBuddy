
(() => {
  "use strict";
  if (window.__PIXEL_BUDDY_FINAL_READY__) return;
  window.__PIXEL_BUDDY_FINAL_READY__ = true;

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

  const KEYS = {
    settings: "pixelBuddySettings",
    license: "pixelBuddyLicense",
    position: "pixelBuddyPosition",
    notes: "pixelBuddyNotes",
    dismissed: "pixelBuddyDismissedDistraction"
  };

  const sprites = {
    idle: chrome.runtime.getURL("assets/buddy-idle.png"),
    walk1: chrome.runtime.getURL("assets/buddy-walk-1.png"),
    walk2: chrome.runtime.getURL("assets/buddy-walk-2.png"),
    power: chrome.runtime.getURL("assets/buddy-power.png")
  };

  let settings = { ...DEFAULT_SETTINGS };
  let host, shadow, root, character, bubble, messageEl, outputEl, toast, aura, orb, trail, particles;
  let x = 24, yBottom = 10, direction = 1;
  let pointerDown = false, dragging = false, movedDuringPointer = false, suppressClick = false;
  let pausedUntil = 0, pauseShouldFire = false, wasPaused = false;
  let state = "idle";
  let bubbleOpen = false;
  let raf = 0, lastSpriteSwap = 0, spriteIndex = 0;
  let breakTimer = 0, specialTimer = 0, focusTimer = 0, focusSeconds = 25 * 60;

  const messages = {
    friendly: {
      idle: ["Ready for your next mission?", "I am watching the page for you.", "One small task at a time.", "Stay steady. You are doing fine."],
      focus: ["Mission started. Stay focused.", "Focus mode is on. Keep going."],
      break: ["Break time. Stretch a little.", "Drink water and relax your eyes.", "Fix your posture for a moment."],
      power: ["Fire focus activated.", "Energy charged. Keep moving."],
      distraction: ["This looks distracting. Continue only if this is your mission."]
    },
    funny: {
      idle: ["I patrol tabs, not villages.", "Too many tabs. Very suspicious.", "Your browser has side quests."],
      focus: ["Focus mode: no nonsense.", "Main quest only. Ignore side quests."],
      break: ["Stand up before you become a chair.", "Blink. Your eyes filed a complaint."],
      power: ["Tiny fire mode activated.", "Budget anime transformation complete."],
      distraction: ["This tab smells like procrastination."]
    },
    strict: {
      idle: ["Back to work.", "Stay on task.", "Finish the current objective."],
      focus: ["Mission active. Do not drift.", "Focus. Complete the objective."],
      break: ["Short break. Return quickly.", "Reset posture. Resume work."],
      power: ["Focus energy restored.", "Power up complete. Resume objective."],
      distraction: ["This site is not part of the mission."]
    }
  };

  const getMessage = (type) => {
    const pack = messages[settings.personality] || messages.friendly;
    const list = pack[type] || messages.friendly[type] || messages.friendly.idle;
    return list[Math.floor(Math.random() * list.length)];
  };

  function storageGet(keys) {
    return new Promise(resolve => {
      try {
        chrome.storage.local.get(keys, result => {
          if (chrome.runtime.lastError) {
            console.warn("[Pixel Buddy]", chrome.runtime.lastError.message);
            resolve({});
          } else resolve(result || {});
        });
      } catch (error) {
        console.warn("[Pixel Buddy]", error);
        resolve({});
      }
    });
  }

  function storageSet(data) {
    return new Promise(resolve => {
      try {
        chrome.storage.local.set(data, () => {
          if (chrome.runtime.lastError) console.warn("[Pixel Buddy]", chrome.runtime.lastError.message);
          resolve();
        });
      } catch (error) {
        console.warn("[Pixel Buddy]", error);
        resolve();
      }
    });
  }

  function injectUI() {
    host = document.createElement("div");
    host.id = "pixel-buddy-host";
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      :host{all:initial}.pb-root,.pb-root *{box-sizing:border-box}
      .pb-root{position:fixed;left:24px;bottom:10px;width:58px;height:78px;z-index:2147483647;pointer-events:auto;user-select:none;touch-action:none}
      .pb-size-medium{width:74px;height:98px}.pb-size-large{width:96px;height:126px}
      .pb-character{position:absolute;inset:0;background-size:contain;background-repeat:no-repeat;background-position:center bottom;image-rendering:pixelated;cursor:pointer;transform-origin:50% 100%;filter:drop-shadow(0 8px 8px rgba(0,0,0,.36));z-index:4}
      .pb-dragging .pb-character{cursor:grabbing}.pb-left .pb-character{transform:scaleX(-1)}.pb-right .pb-character{transform:scaleX(1)}
      .pb-walking .pb-character{animation:pb-walk-bob .42s linear infinite alternate}
      .pb-jump .pb-character{animation:pb-jump .75s ease}
      @keyframes pb-walk-bob{from{translate:0 0}to{translate:0 -2px}}@keyframes pb-jump{0%{translate:0 0}40%{translate:0 -28px}100%{translate:0 0}}

      .pb-aura{position:absolute;left:50%;bottom:2%;width:118%;height:105%;translate:-50% 0;border-radius:50%;opacity:0;z-index:1;pointer-events:none;background:radial-gradient(circle at 50% 72%,rgba(255,247,237,.78),rgba(251,146,60,.48) 34%,rgba(239,68,68,.35) 58%,transparent 76%);filter:blur(1px) saturate(1.6) brightness(1.25)}
      .pb-orb{position:absolute;right:0%;top:42%;width:16px;height:16px;border-radius:50%;opacity:0;z-index:5;pointer-events:none;background:radial-gradient(circle,#fff 0%,#fed7aa 18%,#fb923c 44%,rgba(239,68,68,.1) 76%);box-shadow:0 0 18px #fb923c,0 0 34px rgba(239,68,68,.95)}
      .pb-trail{position:absolute;left:-45%;bottom:12%;width:90%;height:42%;opacity:0;z-index:0;pointer-events:none;background:linear-gradient(90deg,transparent,rgba(251,146,60,.18),rgba(239,68,68,.38));filter:blur(3px);border-radius:999px}
      .pb-particles{position:absolute;inset:-12px;opacity:0;z-index:2;pointer-events:none}
      .pb-particles i{position:absolute;width:5px;height:5px;background:#fb923c;box-shadow:0 0 10px #fb923c;border-radius:1px;opacity:.9}
      .pb-particles i:nth-child(1){left:12%;top:38%}.pb-particles i:nth-child(2){left:78%;top:24%;background:#ef4444;box-shadow:0 0 10px #ef4444}.pb-particles i:nth-child(3){left:62%;top:70%}.pb-particles i:nth-child(4){left:28%;top:78%;background:#ef4444;box-shadow:0 0 10px #ef4444}.pb-particles i:nth-child(5){left:50%;top:16%}

      .pb-fire .pb-character{animation:pb-fire-body 1.2s ease}
      .pb-fire .pb-aura{animation:pb-fire-aura 1.2s ease}
      .pb-fire .pb-orb{animation:pb-fire-orb 1.2s ease}
      .pb-fire .pb-particles{animation:pb-fire-particles 1.2s ease}
      .pb-dash .pb-character{animation:pb-dash-body .55s ease}.pb-dash .pb-trail{animation:pb-dash-trail .55s ease}
      @keyframes pb-fire-body{0%{scale:1}35%{scale:1.06;filter:brightness(1.9) drop-shadow(0 0 14px #fb923c)}70%{scale:1.02;filter:brightness(1.5) drop-shadow(0 0 20px #ef4444)}100%{scale:1}}
      @keyframes pb-fire-aura{0%{opacity:0;scale:.65}35%{opacity:1;scale:1.18}75%{opacity:.85;scale:1.42}100%{opacity:0;scale:1.7}}
      @keyframes pb-fire-orb{0%{opacity:0;scale:.15;translate:-4px 8px}25%{opacity:1;scale:.9}60%{opacity:1;scale:1.3;translate:10px -8px}100%{opacity:0;scale:2;translate:24px -18px}}
      @keyframes pb-fire-particles{0%{opacity:0;scale:.5;rotate:0deg}30%{opacity:1;scale:1.05;rotate:18deg}100%{opacity:0;scale:1.7;rotate:120deg}}
      @keyframes pb-dash-body{0%{translate:0 0;filter:brightness(1.1) drop-shadow(0 8px 8px rgba(0,0,0,.36))}40%{translate:22px -4px;filter:brightness(1.8) drop-shadow(0 0 12px #fb923c)}100%{translate:0 0}}
      @keyframes pb-dash-trail{0%{opacity:0;scale:.2 1}30%{opacity:1;scale:1 1}100%{opacity:0;scale:1.6 1}}

      .pb-bubble,.pb-toast{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .pb-bubble{position:fixed;width:286px;max-height:min(440px,calc(100vh - 24px));overflow:auto;z-index:2147483647;display:none;pointer-events:auto;background:rgba(15,23,42,.985);color:#f8fafc;border:2px solid #fb923c;border-radius:16px;box-shadow:0 18px 45px rgba(0,0,0,.38),inset 0 0 0 1px rgba(255,255,255,.08);padding:12px}
      .pb-bubble.pb-show{display:block}.pb-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;font-weight:850;margin-bottom:8px}
      .pb-close{appearance:none;border:0;background:transparent;color:#cbd5e1;font-size:20px;line-height:1;cursor:pointer;padding:0 4px}
      .pb-message{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px;color:#e2e8f0;font-size:12px;line-height:1.45;margin-bottom:10px}
      .pb-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pb-button{appearance:none;border:1px solid rgba(255,255,255,.14);border-radius:11px;padding:9px 10px;background:linear-gradient(135deg,#fb923c,#f97316);color:#fff;font-size:12px;font-weight:800;cursor:pointer}
      .pb-button.secondary{background:rgba(255,255,255,.10)}.pb-button:hover{filter:brightness(1.08)}
      .pb-output{display:none;margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.11);color:#e2e8f0;white-space:pre-wrap;font-size:12px;line-height:1.45}.pb-output.pb-show{display:block}
      .pb-toast{position:fixed;z-index:2147483647;max-width:270px;display:none;pointer-events:auto;background:rgba(15,23,42,.985);color:#fff7ed;border:2px solid #fb923c;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.32);padding:9px 12px;font-size:12px;font-weight:750;line-height:1.35}
      .pb-toast.pb-show{display:block;animation:pb-toast-in .2s ease}@keyframes pb-toast-in{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}
      @media(max-width:480px){.pb-bubble{width:calc(100vw - 24px);left:12px!important}}
    `;

    root = document.createElement("div");
    root.className = "pb-root";

    trail = document.createElement("div"); trail.className = "pb-trail";
    aura = document.createElement("div"); aura.className = "pb-aura";
    particles = document.createElement("div"); particles.className = "pb-particles"; particles.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
    character = document.createElement("div"); character.className = "pb-character"; character.style.backgroundImage = `url("${sprites.idle}")`;
    orb = document.createElement("div"); orb.className = "pb-orb";
    root.append(trail, aura, particles, character, orb);

    bubble = document.createElement("section");
    bubble.className = "pb-bubble";
    bubble.innerHTML = `
      <div class="pb-title"><span>Pixel Buddy</span><button class="pb-close" type="button" aria-label="Close">×</button></div>
      <div class="pb-message"></div>
      <div class="pb-actions">
        <button class="pb-button" type="button" data-action="summary">Summary</button>
        <button class="pb-button" type="button" data-action="focus">Focus 25m</button>
        <button class="pb-button" type="button" data-action="power">Fire Power</button>
        <button class="pb-button" type="button" data-action="note">Save Note</button>
        <button class="pb-button secondary" type="button" data-action="viewNotes">View Notes</button>
        <button class="pb-button secondary" type="button" data-action="break">Break</button>
        <button class="pb-button secondary" type="button" data-action="settings">Settings</button>
        <button class="pb-button secondary" type="button" data-action="hide">Hide</button>
      </div>
      <div class="pb-output"></div>`;

    toast = document.createElement("div");
    toast.className = "pb-toast";

    shadow.append(style, root, bubble, toast);
    document.documentElement.appendChild(host);

    messageEl = bubble.querySelector(".pb-message");
    outputEl = bubble.querySelector(".pb-output");

    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("click", onRootClick);
    bubble.addEventListener("click", onBubbleClick);
    window.addEventListener("resize", throttle(clampAndRender, 120), { passive: true });
  }

  function onRootClick(event) {
    event.preventDefault();
    event.stopPropagation();

    if (suppressClick || movedDuringPointer) {
      suppressClick = false;
      return;
    }

    pause(0, false);
    openBubble(getMessage("idle"));
  }

  function onBubbleClick(event) {
    const close = event.target.closest(".pb-close");
    if (close) {
      closeBubble();
      pause(1200, true);
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "summary") {
      showOutput(buildSummary());
      return;
    }

    if (action === "focus") {
      startFocus();
      return;
    }

    if (action === "power") {
      triggerFire(true);
      return;
    }

    if (action === "note") {
      saveNote();
      return;
    }

    if (action === "break") {
      showBreak(true);
      return;
    }

    if (action === "viewNotes") {
      showSavedNotes();
      return;
    }

    if (action === "settings") {
      openSettingsPage();
      return;
    }

    if (action === "hide") {
      disable();
    }
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;

    pointerDown = true;
    dragging = false;
    movedDuringPointer = false;

    const startX = event.clientX;
    const startY = event.clientY;
    const originalX = x;
    const originalBottom = yBottom;

    const move = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (!dragging && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
        dragging = true;
        movedDuringPointer = true;
        suppressClick = true;
        root.classList.add("pb-dragging");
        closeBubble();
        pause(5000, true);
      }

      if (!dragging) return;

      x = originalX + dx;
      yBottom = originalBottom - dy;
      clampAndRender();
    };

    const up = async () => {
      pointerDown = false;
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
      root.classList.remove("pb-dragging");

      if (dragging) {
        await storageSet({ [KEYS.position]: { x, bottom: yBottom } });
      }

      dragging = false;

      setTimeout(() => {
        movedDuringPointer = false;
      }, 90);
    };

    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
  }

  function openBubble(message) {
    bubbleOpen = true;
    messageEl.textContent = message;
    outputEl.textContent = "";
    outputEl.classList.remove("pb-show");
    positionBubble();
    bubble.classList.add("pb-show");

    if (settings.autoHideBubble) {
      clearTimeout(openBubble.timer);
      openBubble.timer = setTimeout(() => {
        if (bubbleOpen && !outputEl.classList.contains("pb-show")) {
          closeBubble();
          pause(1200, true);
        }
      }, 10000);
    }
  }

  function closeBubble() {
    bubble.classList.remove("pb-show");
    bubbleOpen = false;
  }

  function showOutput(text) {
    outputEl.textContent = text;
    outputEl.classList.add("pb-show");
    positionBubble();
  }

  function showToast(text, ms = 3200) {
    toast.textContent = text;
    positionToast();
    toast.classList.add("pb-show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("pb-show"), ms);
  }

  function width() { return root?.getBoundingClientRect().width || 58; }
  function height() { return root?.getBoundingClientRect().height || 78; }

  function clamp() {
    x = Math.max(6, Math.min(window.innerWidth - width() - 6, x));
    yBottom = Math.max(6, Math.min(window.innerHeight - height() - 6, yBottom));
  }

  function render() {
    root.style.left = `${Math.round(x)}px`;
    root.style.bottom = `${Math.round(yBottom)}px`;
    if (bubbleOpen) positionBubble();
    positionToast();
  }

  function clampAndRender() {
    clamp();
    render();
  }

  function positionBubble() {
    const r = root.getBoundingClientRect();
    let left = r.left + r.width + 12;
    if (left + 286 > window.innerWidth) left = r.left - 298;
    left = Math.max(12, Math.min(window.innerWidth - 298, left));

    let top = r.top - 18;
    top = Math.max(12, Math.min(window.innerHeight - 360, top));

    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
  }

  function positionToast() {
    const r = root.getBoundingClientRect();
    let left = r.left;
    let bottom = window.innerHeight - r.top + 8;
    if (left + 270 > window.innerWidth) left = window.innerWidth - 282;
    toast.style.left = `${Math.max(8, left)}px`;
    toast.style.bottom = `${Math.max(8, bottom)}px`;
  }

  function pause(ms, fireOnResume = true) {
    pausedUntil = Date.now() + Math.max(0, ms);
    if (ms > 0) {
      wasPaused = true;
      if (fireOnResume && settings.fireOnResume !== false) pauseShouldFire = true;
    }
  }

  function clearEffects() {
    root.classList.remove("pb-fire", "pb-dash");
  }

  function triggerFire(manual = false) {
    if (!settings.enabled || state !== "idle") return;

    state = "power";
    pauseShouldFire = false;
    clearEffects();
    root.classList.remove("pb-walking");
    character.style.backgroundImage = `url("${sprites.power}")`;
    root.classList.add("pb-fire");

    if (manual) showToast(getMessage("power"), 2300);

    setTimeout(() => {
      clearEffects();
      character.style.backgroundImage = `url("${sprites.idle}")`;
      state = "idle";
      pause(250, false);
    }, 1250);
  }

  function triggerDash() {
    if (!settings.enabled || state !== "idle") return;

    state = "power";
    clearEffects();
    root.classList.remove("pb-walking");
    character.style.backgroundImage = `url("${sprites.power}")`;
    root.classList.add("pb-dash");

    setTimeout(() => {
      clearEffects();
      character.style.backgroundImage = `url("${sprites.idle}")`;
      state = "idle";
    }, 620);
  }

  function loop(now) {
    if (!settings.enabled) return;

    const paused = Date.now() < pausedUntil || document.hidden || state !== "idle" || bubbleOpen;

    if (wasPaused && !paused) {
      wasPaused = false;
      if (pauseShouldFire && settings.walking && settings.fireOnResume !== false) {
        pauseShouldFire = false;
        triggerFire(false);
        raf = requestAnimationFrame(loop);
        return;
      }
    }

    const shouldWalk = settings.walking && !dragging && !paused;

    if (shouldWalk) {
      const maxX = window.innerWidth - width() - 6;
      x += Math.max(0.2, Number(settings.speed || 0.45)) * direction;

      if (x <= 6) {
        x = 6;
        direction = 1;
        pause(900, true);
      } else if (x >= maxX) {
        x = maxX;
        direction = -1;
        pause(900, true);
      }

      root.classList.toggle("pb-left", direction < 0);
      root.classList.toggle("pb-right", direction >= 0);
      root.classList.add("pb-walking");

      if (now - lastSpriteSwap > 260) {
        spriteIndex = spriteIndex ? 0 : 1;
        character.style.backgroundImage = `url("${spriteIndex ? sprites.walk2 : sprites.walk1}")`;
        lastSpriteSwap = now;
      }

      render();
    } else if (state === "idle") {
      root.classList.remove("pb-walking");
      character.style.backgroundImage = `url("${sprites.idle}")`;
    }

    raf = requestAnimationFrame(loop);
  }

  function scheduleSpecials() {
    clearInterval(specialTimer);
    if (!settings.enabled || !settings.specialAnimations) return;

    const seconds = Math.max(10, Math.min(180, Number(settings.specialFrequency || 28)));
    specialTimer = setInterval(() => {
      if (!document.hidden && !dragging && !bubbleOpen && state === "idle") {
        if (Math.random() > 0.55) triggerDash();
      }
    }, seconds * 1000);
  }

  function scheduleBreaks() {
    clearInterval(breakTimer);
    if (!settings.enabled || !settings.breakReminders) return;

    const minutes = Math.max(1, Number(settings.breakMinutes || 30));
    breakTimer = setInterval(() => {
      if (!document.hidden) showBreak(false);
    }, minutes * 60 * 1000);
  }

  function buildSummary() {
    const pageTitle = cleanText(document.title || "Untitled page");
    const pageDescription = getMetaDescription();
    const headings = extractHeadings();
    const contentText = extractReadableContent();

    if (contentText.length < 160) {
      return [
        `Title: ${pageTitle}`,
        pageDescription ? `\nOverview:\n${pageDescription}` : "",
        headings.length ? `\nMain sections:\n- ${headings.slice(0, 6).join("\n- ")}` : "",
        "\nThis page does not contain enough readable article text for a detailed summary."
      ].filter(Boolean).join("\n");
    }

    const sentences = splitIntoSentences(contentText).map(cleanText).filter(isUsefulSentence);
    if (!sentences.length) return `Title: ${pageTitle}\n\nCould not find enough meaningful sentences to summarize this page.`;

    const frequency = buildWordFrequency(sentences);
    const targetCount = Math.min(8, Math.max(4, Math.ceil(sentences.length * 0.12)));
    const selected = sentences.map((sentence, index) => ({sentence,index,score:scoreSentence(sentence,index,sentences.length,frequency)}))
      .sort((a,b)=>b.score-a.score).slice(0,targetCount).sort((a,b)=>a.index-b.index).map(x=>x.sentence);

    const overview = selected.slice(0,3).join(" ");
    const keyPoints = selected.slice(3);
    const sections = [`Title: ${pageTitle}`];
    if (pageDescription && !overview.toLowerCase().includes(pageDescription.toLowerCase().slice(0,40))) sections.push(`Overview:\n${pageDescription}`);
    else if (overview) sections.push(`Overview:\n${overview}`);
    if (headings.length) sections.push(`Main sections:\n- ${headings.slice(0,6).join("\n- ")}`);
    if (keyPoints.length) sections.push(`Key points:\n- ${keyPoints.join("\n- ")}`);
    else sections.push(`Key points:\n- ${selected.join("\n- ")}`);
    const readingTime = Math.max(1, Math.ceil(contentText.split(/\s+/).length / 220));
    sections.push(`Estimated reading time: ${readingTime} min`);
    return sections.join("\n\n");
  }

  function getMetaDescription() {
    for (const selector of ['meta[name="description"]','meta[property="og:description"]','meta[name="twitter:description"]']) {
      const value=document.querySelector(selector)?.getAttribute('content');
      if (value && cleanText(value).length>=40) return cleanText(value);
    }
    return "";
  }

  function extractHeadings() {
    const seen=new Set();
    return Array.from(document.querySelectorAll('h1,h2,h3')).map(e=>cleanText(e.textContent||""))
      .filter(text=>{ if(text.length<3||text.length>140||isNavigationText(text)) return false; const k=text.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0,10);
  }

  function extractReadableContent() {
    const selectors=['article','main','[role="main"]','.article-content','.post-content','.entry-content','.content','#content'];
    let candidates=[];
    for (const selector of selectors) for (const el of document.querySelectorAll(selector)) { const t=extractTextFromElement(el); if(t.length>=250) candidates.push(t); }
    if(!candidates.length) candidates=Array.from(document.querySelectorAll('p,li')).map(e=>cleanText(e.textContent||"")).filter(t=>t.length>=45&&!isNavigationText(t));
    return deduplicateText(candidates.sort((a,b)=>b.length-a.length).slice(0,8).join(' ')).slice(0,30000);
  }

  function extractTextFromElement(element) {
    const clone=element.cloneNode(true);
    clone.querySelectorAll('script,style,nav,header,footer,aside,form,button,input,textarea,select,svg,canvas,noscript,iframe,.advertisement,.ads,.sidebar,.menu,.navigation,.comments').forEach(n=>n.remove());
    return Array.from(clone.querySelectorAll('p,li,blockquote')).map(n=>cleanText(n.textContent||"")).filter(t=>t.length>=45&&!isNavigationText(t)).join(' ');
  }

  function splitIntoSentences(text) {
    const normalized=text.replace(/\s+/g,' ').replace(/([.!?])([A-Z])/g,'$1 $2').trim();
    return normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[];
  }

  function isUsefulSentence(sentence) {
    if(sentence.length<55||sentence.length>420) return false;
    const words=sentence.split(/\s+/); if(words.length<8||words.length>70) return false;
    const lower=sentence.toLowerCase();
    const blocked=['cookie policy','privacy policy','terms of service','sign in','sign up','subscribe','all rights reserved','accept cookies','enable javascript','click here','read more','advertisement','related posts','share this','follow us','log in'];
    if(blocked.some(p=>lower.includes(p))) return false;
    const letters=(sentence.match(/[a-zA-Z]/g)||[]).length;
    return letters/sentence.length>0.45;
  }

  function buildWordFrequency(sentences) {
    const stop=new Set('the a an and or but if then than to of in on for with as at by from is are was were be been being it its this that these those he she they we you i his her their our your not no do does did has have had can could will would should may might must also such more most some any each other into about over after before between through during up down out'.split(' '));
    const f=Object.create(null);
    for(const s of sentences) for(const w of (s.toLowerCase().match(/[a-z0-9][a-z0-9\'-]{2,}/g)||[])) if(!stop.has(w)&&!/^\d+$/.test(w)) f[w]=(f[w]||0)+1;
    const max=Math.max(1,...Object.values(f)); for(const w of Object.keys(f)) f[w]/=max; return f;
  }

  function scoreSentence(sentence,index,total,frequency) {
    const words=sentence.toLowerCase().match(/[a-z0-9][a-z0-9\'-]{2,}/g)||[]; if(!words.length) return 0;
    let score=words.reduce((sum,w)=>sum+(frequency[w]||0),0)/Math.sqrt(words.length);
    if(index<Math.min(5,total*0.15)) score+=0.35; if(index>total*0.85) score+=0.08;
    const penalty=Math.abs(words.length-22)/22; score-=Math.min(0.3,penalty*0.16);
    if(/^\s*(however|therefore|overall|in conclusion|importantly|in summary)/i.test(sentence)) score+=0.12;
    return score;
  }

  function cleanText(value) { return String(value||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim(); }
  function deduplicateText(text) { const seen=new Set(); return splitIntoSentences(text).map(cleanText).filter(s=>{const k=s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); if(!k||seen.has(k)) return false; seen.add(k); return true;}).join(' '); }
  function isNavigationText(text) { const lower=cleanText(text).toLowerCase(); if(!lower) return true; if(['home','menu','search','login','log in','sign in','sign up','next','previous','back','close','settings','help','contact'].includes(lower)) return true; return lower.split(/\s+/).length<=4 && /^(home|menu|about|contact|search|login|sign|next|previous|back|close)/.test(lower); }
  async function saveNote() {
    const note = {
      title: document.title || "Untitled page",
      url: location.href,
      createdAt: new Date().toISOString()
    };

    const result = await storageGet([KEYS.notes]);
    const notes = Array.isArray(result[KEYS.notes]) ? result[KEYS.notes] : [];
    const filtered = notes.filter(n => n.url !== note.url);
    filtered.unshift(note);
    await storageSet({ [KEYS.notes]: filtered.slice(0, 200) });

    showOutput("Saved this page to your Pixel Buddy notes.");
    showToast("Page saved.");
  }

  function startFocus() {
    clearInterval(focusTimer);
    focusSeconds = 25 * 60;
    messageEl.textContent = getMessage("focus");
    showOutput(formatTime(focusSeconds));
    showToast("Focus timer started.");
    triggerFire(false);

    focusTimer = setInterval(() => {
      focusSeconds -= 1;
      showOutput(formatTime(focusSeconds));

      if (focusSeconds <= 0) {
        clearInterval(focusTimer);
        focusTimer = 0;
        showOutput("Mission complete. Take a short break.");
        showBreak(true);
      }
    }, 1000);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = Math.max(0, sec % 60).toString().padStart(2, "0");
    return `Focus time remaining: ${m}:${s}`;
  }

  function showBreak(openPanel = false) {
    const msg = getMessage("break");
    pause(1400, true);
    root.classList.add("pb-jump");
    setTimeout(() => root.classList.remove("pb-jump"), 760);
    showToast(msg, 4600);

    if (openPanel) {
      if (!bubbleOpen) openBubble(msg);
      else messageEl.textContent = msg;
    }
  }

  async function warnDistraction() {
    if (!settings.distractionWarning) return;

    const hostname = location.hostname.replace(/^www\./, "");
    const domains = Array.isArray(settings.distractingDomains) ? settings.distractingDomains : [];
    const matched = domains.some(domain => {
      const clean = String(domain || "").trim().replace(/^www\./, "");
      return clean && (hostname === clean || hostname.endsWith("." + clean));
    });

    if (!matched) return;

    const today = new Date().toISOString().slice(0, 10);
    const key = `${hostname}:${today}`;
    const result = await storageGet([KEYS.dismissed]);
    const dismissed = result[KEYS.dismissed] || {};
    if (dismissed[key]) return;

    setTimeout(() => {
      showToast(getMessage("distraction"), 5500);
      storageSet({ [KEYS.dismissed]: { ...dismissed, [key]: true } });
    }, 1200);
  }

  
  function openSettingsPage() {
    try {
      chrome.runtime.sendMessage({ type: "OPEN_OPTIONS_PAGE" }, (response) => {
        if (chrome.runtime.lastError) {
          showOutput("Could not open Settings from this page. Open chrome://extensions → Pixel Buddy → Details → Extension options.");
          return;
        }

        if (!response || !response.ok) {
          showOutput("Could not open Settings. Open chrome://extensions → Pixel Buddy → Details → Extension options.");
        }
      });
    } catch (error) {
      showOutput("Could not open Settings from this page. Open chrome://extensions → Pixel Buddy → Details → Extension options.");
    }
  }

  async function showSavedNotes() {
    const result = await storageGet([KEYS.notes]);
    const notes = Array.isArray(result[KEYS.notes]) ? result[KEYS.notes] : [];

    if (!notes.length) {
      showOutput("No notes saved yet.\n\nClick Save Note on any page to save its title, URL, and time.");
      return;
    }

    const latest = notes.slice(0, 8).map((note, index) => {
      const title = note.title || "Untitled page";
      const url = note.url || "";
      const date = note.createdAt ? new Date(note.createdAt).toLocaleString() : "";
      return `${index + 1}. ${title}\n${date}\n${url}`;
    }).join("\n\n");

    showOutput(`Saved notes (${notes.length})\n\n${latest}\n\nOpen Settings to view/export all notes.`);
  }

async function disable() {
    settings.enabled = false;
    await storageSet({ [KEYS.settings]: settings });
    apply();
  }

  function apply() {
    if (!root) return;

    root.style.display = settings.enabled ? "block" : "none";
    root.classList.remove("pb-size-small", "pb-size-medium", "pb-size-large");
    root.classList.add(`pb-size-${settings.size || "small"}`);

    clampAndRender();
    scheduleBreaks();
    scheduleSpecials();

    if (settings.enabled && !raf) {
      raf = requestAnimationFrame(loop);
    }
  }

  function throttle(fn, ms) {
    let last = 0, timer = 0;
    return (...args) => {
      const now = Date.now();
      clearTimeout(timer);
      if (now - last >= ms) {
        last = now;
        fn(...args);
      } else {
        timer = setTimeout(() => {
          last = Date.now();
          fn(...args);
        }, ms - (now - last));
      }
    };
  }

  function hasActiveLicense(license) {
    return license && license.status === "active" && license.licenseKey && license.instanceId;
  }

  async function init() {
    const licenseResult = await storageGet([KEYS.license]);
    if (!hasActiveLicense(licenseResult[KEYS.license])) return;

    startPixelBuddy();
  }

  async function startPixelBuddy() {
    const result = await storageGet([KEYS.settings, KEYS.position]);
    settings = { ...DEFAULT_SETTINGS, ...(result[KEYS.settings] || {}) };

    const pos = result[KEYS.position];
    if (pos && Number.isFinite(pos.x)) x = pos.x;
    if (pos && Number.isFinite(pos.bottom)) yBottom = pos.bottom;

    injectUI();
    apply();
    warnDistraction();

    if (settings.enabled) {
      showToast("Pixel Buddy is active.", 1400);
      raf = requestAnimationFrame(loop);
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[KEYS.settings]) {
      settings = { ...DEFAULT_SETTINGS, ...(changes[KEYS.settings].newValue || {}) };
      apply();
    }
  });

  init().catch(error => console.error("[Pixel Buddy] Init failed:", error));
})();
