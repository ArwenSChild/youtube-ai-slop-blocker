let config = {
  isEnabled: true,
  lang: "tr",
  autoSkip: true,
  hideCards: true,
  heuristicMusicFilter: true,
  keywords: [
    "ai cover", "ai music", "ai song", "ai generated", "yapay zeka",
    "suno", "udio", "ai remix", "ai version", "yapay zeka şarkı",
    "ai şarkı", "ai voice", "suno ai", "udio ai"
  ],
  channels: [],
  blockedCount: 0
};

const CONTENT_I18N = {
  tr: {
    blockTooltip: "Bu kanalı AI kara listesine ekle",
    skipToast: "🚫 Yapay zeka içeriği tespit edildi, sonraki videoya geçiliyor..."
  },
  en: {
    blockTooltip: "Add this channel to AI blacklist",
    skipToast: "🚫 AI content detected, skipping to next video..."
  }
};

const OFFICIAL_AI_MARKERS = [
  "yapay zekayla oluşturuldu",
  "bu içerik nasıl oluşturuldu",
  "sesler veya görseller değiştirildi ya da tamamen yapay şekilde oluşturuldu",
  "değiştirilmiş veya yapay içerik",
  "made with ai",
  "how this content was made",
  "altered or synthetic content",
  "sound or visuals were altered or digitally generated",
  "sound or visuals were significantly edited or digitally generated",
  "synthetic_media",
  "altered_content"
];

let lastSkippedUrl = "";
let playerCheckInterval = null;
let scanTimeout = null;
const videoScanCache = new Map();
const fetchQueue = [];
let activeFetchCount = 0;
const MAX_CONCURRENT_FETCHES = 3;

// Eklenti yenilendiğinde eski sekmedeki scriptin hata basmasını önler
function isContextValid() {
  try {
    return Boolean(chrome && chrome.runtime && chrome.runtime.id);
  } catch (e) {
    return false;
  }
}

function cleanupOrphanedScript() {
  clearInterval(playerCheckInterval);
  clearTimeout(scanTimeout);
  fetchQueue.length = 0;
  if (observer) observer.disconnect();
}

function injectStyles() {
  if (document.getElementById("ai-blocker-styles")) return;
  const style = document.createElement("style");
  style.id = "ai-blocker-styles";
  style.textContent = `
    #contents.ytd-rich-grid-renderer {
      grid-auto-flow: row dense !important;
    }

    [data-ai-hidden="true"] {
      display: none !important;
    }

    .ai-hover-block-btn {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 999;
      background: rgba(15, 15, 15, 0.88);
      color: #ef4444;
      border: 1px solid rgba(239, 68, 68, 0.6);
      border-radius: 6px;
      padding: 3px 7px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      opacity: 0;
      transition: opacity 0.15s ease, transform 0.15s ease;
      pointer-events: auto;
      font-family: sans-serif;
    }
    ytd-rich-item-renderer:hover .ai-hover-block-btn,
    ytd-video-renderer:hover .ai-hover-block-btn,
    ytd-compact-video-renderer:hover .ai-hover-block-btn,
    yt-lockup-view-model:hover .ai-hover-block-btn {
      opacity: 1;
    }
    .ai-hover-block-btn:hover {
      background: #ef4444;
      color: #ffffff;
      transform: scale(1.05);
    }

    .ai-watch-block-btn {
      display: inline-flex;
      align-items: center;
      margin-left: 8px;
      padding: 3px 8px;
      font-size: 11px;
      font-weight: 700;
      color: #ef4444;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.4);
      border-radius: 12px;
      cursor: pointer;
      vertical-align: middle;
    }
    .ai-watch-block-btn:hover {
      background: #ef4444;
      color: #ffffff;
    }
  `;
  document.head.appendChild(style);
}

function loadConfig() {
  if (!isContextValid()) return;
  injectStyles();
  try {
    chrome.storage.local.get(config, (data) => {
      if (!isContextValid()) return;
      config = data;
      scanPage();
      startPlayerWatchdog();
    });
  } catch (e) {
    cleanupOrphanedScript();
  }
}

if (isContextValid()) {
  chrome.storage.onChanged.addListener((changes) => {
    if (!isContextValid()) {
      cleanupOrphanedScript();
      return;
    }

    for (let key in changes) {
      config[key] = changes[key].newValue;
    }

    if (changes.lang) {
      const t = CONTENT_I18N[config.lang] || CONTENT_I18N.tr;
      document.querySelectorAll(".ai-hover-block-btn, .ai-watch-block-btn").forEach(btn => {
        btn.title = t.blockTooltip;
      });
    }

    if (changes.isEnabled) {
      if (!config.isEnabled) {
        document.querySelectorAll("[data-ai-hidden='true']").forEach(el => {
          el.removeAttribute("data-ai-hidden");
        });
        document.querySelectorAll(".ai-hover-block-btn, .ai-watch-block-btn").forEach(btn => {
          btn.style.display = "none";
        });
        return;
      } else {
        document.querySelectorAll(".ai-hover-block-btn, .ai-watch-block-btn").forEach(btn => {
          btn.style.display = "";
        });
        resetAllCards();
      }
    }

    if (changes.keywords || changes.channels) {
      videoScanCache.clear();
      resetAllCards();
    }

    scanPage();
  });
}

function resetAllCards() {
  document.querySelectorAll("[data-ai-checked='true']").forEach(el => {
    delete el.dataset.aiChecked;
  });
}

function parseDurationSeconds(text) {
  if (!text) return 0;
  const match = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (!match) return 0;
  if (match[3] !== undefined) {
    return parseInt(match[1], 10) * 3600 + parseInt(match[2], 10) * 60 + parseInt(match[3], 10);
  }
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

// Etiketsiz Suno/Udio uzun müzik derlemesi sezgisel kontrolü
function isHeuristicAISlop(title, channel, durationSec = 0) {
  if (!config.heuristicMusicFilter || !title) return false;
  const lowerTitle = title.toLowerCase();
  const lowerChannel = (channel || "").toLowerCase().trim();

  // YouTube otomatik Mix listelerini yanlışlıkla engelleme
  if (lowerTitle.startsWith("mix -") || lowerTitle.startsWith("mix –")) return false;

  const matchedPatterns = AI_SLOP_PATTERNS.filter(p => lowerTitle.includes(p)).length;
  const hasVolOrPlaylist = /\b(vol\.?\s*\d+|playlist|best of)\b/i.test(lowerTitle);
  const hasAiChannelName = AI_CHANNEL_SUFFIXES.some(s => lowerChannel.endsWith(s));

  // 40+ dk olup en az 2 Suno prompt kalıbı barındırıyorsa veya kanal adı + kalıp eşleşiyorsa
  if (durationSec >= 2400 && (matchedPatterns >= 2 || (matchedPatterns >= 1 && (hasVolOrPlaylist || hasAiChannelName)))) {
    return true;
  }

  if (hasAiChannelName && matchedPatterns >= 2 && hasVolOrPlaylist) {
    return true;
  }

  return false;
}

function isBlockedText(text, channelName = "", durationSec = 0) {
  if (!text && !channelName) return false;
  const lowerText = text.toLowerCase();
  const lowerChannel = channelName.toLowerCase();

  if (config.channels.some(ch => ch && lowerChannel.includes(ch))) {
    return true;
  }

  const keywordHit = config.keywords.some(kw => {
    if (!kw) return false;
    if (kw === "ai") {
      return /\bai\b/i.test(lowerText) || /\bai\b/i.test(lowerChannel);
    }
    return lowerText.includes(kw) || lowerChannel.includes(kw);
  });

  if (keywordHit) return true;

  return isHeuristicAISlop(text, channelName, durationSec);
}

function hasOfficialMarker(rawText) {
  if (!rawText) return false;
  const lower = rawText.toLowerCase();
  return OFFICIAL_AI_MARKERS.some(marker => lower.includes(marker));
}

function incrementCounter() {
  if (!isContextValid()) {
    cleanupOrphanedScript();
    return;
  }
  config.blockedCount = (config.blockedCount || 0) + 1;
  try {
    chrome.storage.local.set({ blockedCount: config.blockedCount });
  } catch (e) {
    cleanupOrphanedScript();
  }
}

function hideCardElement(card) {
  const outerContainer = card.closest("ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-playlist-panel-video-renderer") || card;
  if (!outerContainer || outerContainer.getAttribute("data-ai-hidden") === "true") return;

  outerContainer.setAttribute("data-ai-hidden", "true");
  card.dataset.aiChecked = "true";
  incrementCounter();
}

function extractVideoId(href) {
  if (!href) return null;
  try {
    const url = new URL(href, window.location.origin);
    if (url.pathname === "/watch") return url.searchParams.get("v");
    if (url.pathname.startsWith("/shorts/")) return url.pathname.split("/")[2];
  } catch (e) {}
  return null;
}

function extractFullMetadataFromHtml(html) {
  let extracted = "";
  const descMatches = html.matchAll(/"shortDescription":"((?:\\.|[^"\\])*)"/g);
  for (const m of descMatches) {
    if (m[1]) extracted += " " + m[1].replace(/\\n/g, " ").replace(/\\u0026/g, "&");
  }
  const kwMatches = html.matchAll(/"keywords":\[(.*?)\]/g);
  for (const m of kwMatches) {
    if (m[1]) extracted += " " + m[1];
  }
  return extracted;
}

function enqueueVideoCheck(videoId, card) {
  if (!videoId || !config.isEnabled || !config.hideCards || !isContextValid()) return;

  if (videoScanCache.has(videoId)) {
    if (videoScanCache.get(videoId) === true) hideCardElement(card);
    return;
  }

  fetchQueue.push({ videoId, card });
  processFetchQueue();
}

async function processFetchQueue() {
  if (!isContextValid()) {
    cleanupOrphanedScript();
    return;
  }
  if (activeFetchCount >= MAX_CONCURRENT_FETCHES || fetchQueue.length === 0) return;
  if (!config.isEnabled || !config.hideCards) {
    fetchQueue.length = 0;
    return;
  }

  const { videoId, card } = fetchQueue.shift();

  if (videoScanCache.has(videoId)) {
    if (videoScanCache.get(videoId) === true) hideCardElement(card);
    processFetchQueue();
    return;
  }

  activeFetchCount++;

  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      credentials: "include"
    });
    if (!isContextValid()) return;
    const html = await res.text();

    const isAI = hasOfficialMarker(html) || isBlockedText(extractFullMetadataFromHtml(html));
    videoScanCache.set(videoId, isAI);

    if (isAI && config.isEnabled && config.hideCards && isContextValid()) {
      hideCardElement(card);
    }
  } catch (e) {
  } finally {
    activeFetchCount--;
    if (isContextValid()) {
      setTimeout(processFetchQueue, 120);
    }
  }
}

function cleanEmptyGridSections() {
  document.querySelectorAll("#contents.ytd-rich-grid-renderer > ytd-rich-section-renderer").forEach(sec => {
    if (sec.innerText.trim() === "" && sec.getBoundingClientRect().height < 10) {
      sec.setAttribute("data-ai-hidden", "true");
    }
  });
}

function blockChannelAndPersist(channel, onDone) {
  if (!isContextValid()) return;
  const cleanChannel = channel.trim().toLowerCase();
  if (!cleanChannel) return;

  if (!config.channels.includes(cleanChannel)) {
    config.channels.push(cleanChannel);
    try {
      chrome.storage.local.set({ channels: config.channels }, () => {
        if (onDone) onDone();
      });
    } catch (e) {
      cleanupOrphanedScript();
    }
  } else if (onDone) {
    onDone();
  }
}

function scanVideoCards() {
  if (!config.isEnabled || !config.hideCards || !isContextValid()) return;

  cleanEmptyGridSections();

  const t = CONTENT_I18N[config.lang] || CONTENT_I18N.tr;
  const selectors = [
    "yt-lockup-view-model",
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-playlist-panel-video-renderer"
  ];

  const cards = document.querySelectorAll(selectors.join(","));

  cards.forEach(card => {
    if (card.tagName.toLowerCase() === "ytd-rich-item-renderer" && card.querySelector("yt-lockup-view-model")) {
      return;
    }
    if (card.dataset.aiChecked === "true") return;

    const h3El = card.querySelector("h3");
    const titleEl = card.querySelector("#video-title, .yt-lockup-metadata-view-model-wiz__title, h3 a");
    const channelEl = card.querySelector(
      "#channel-name a, .ytd-channel-name a, #text.ytd-channel-name, .yt-content-metadata-view-model-wiz__metadata-row a, a[href^='/@']"
    );
    const linkEl = card.querySelector("a[href*='/watch'], a[href*='/shorts/']");
    const timeEl = card.querySelector("badge-shape, ytd-thumbnail-overlay-time-status-renderer");

    const title = [
      h3El ? h3El.innerText : "",
      titleEl ? (titleEl.textContent || titleEl.getAttribute("aria-label") || "") : ""
    ].join(" ").trim();

    const channel = channelEl ? channelEl.textContent.trim() : "";
    const href = linkEl ? linkEl.getAttribute("href") : "";
    const videoId = extractVideoId(href);
    const durationSec = parseDurationSeconds(timeEl ? timeEl.innerText : card.innerText);

    if (!title && !videoId) return;

    const outerContainer = card.closest("ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-playlist-panel-video-renderer") || card;
    if (channel && !outerContainer.querySelector(".ai-hover-block-btn")) {
      outerContainer.style.position = "relative";
      const btn = document.createElement("button");
      btn.className = "ai-hover-block-btn";
      btn.textContent = "🚫 AI";
      btn.title = t.blockTooltip;
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        blockChannelAndPersist(channel, () => {
          hideCardElement(card);
          resetAllCards();
          scanVideoCards();
        });
      };
      outerContainer.appendChild(btn);
    }

    if (isBlockedText(title, channel, durationSec)) {
      hideCardElement(card);
      return;
    }

    card.dataset.aiChecked = "true";

    if (videoId) {
      enqueueVideoCheck(videoId, card);
    }
  });
}

// Video izleme sayfasında kanal adının yanına tek tıkla engelleme butonu ekler
function injectWatchPageBlockButton(channelEl, channelName) {
  if (!channelEl || !channelName) return;
  const ownerContainer = channelEl.closest("ytd-video-owner-renderer, #owner");
  if (!ownerContainer || ownerContainer.querySelector(".ai-watch-block-btn")) return;

  const t = CONTENT_I18N[config.lang] || CONTENT_I18N.tr;
  const btn = document.createElement("button");
  btn.className = "ai-watch-block-btn";
  btn.textContent = "🚫 AI";
  btn.title = t.blockTooltip;
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    blockChannelAndPersist(channelName, () => {
      triggerSkip();
    });
  };
  ownerContainer.appendChild(btn);
}

function checkActivePlayer() {
  if (!config.isEnabled || !config.autoSkip || !window.location.pathname.includes("/watch") || !isContextValid()) return;
  if (lastSkippedUrl === window.location.href) return;

  const watchMetadata = document.querySelector("ytd-watch-metadata");
  const structuredDesc = document.querySelector("ytd-structured-description-content-renderer");
  const titleEl = document.querySelector("h1.ytd-watch-metadata yt-formatted-string");
  const channelEl = document.querySelector("ytd-watch-metadata #channel-name a");
  const playerDurationEl = document.querySelector(".ytp-time-duration");

  const fullMetaText = [
    watchMetadata ? watchMetadata.innerText : "",
    structuredDesc ? structuredDesc.innerText : ""
  ].join(" ");

  const title = titleEl ? titleEl.textContent.trim() : "";
  const channel = channelEl ? channelEl.textContent.trim() : "";
  const durationSec = parseDurationSeconds(playerDurationEl ? playerDurationEl.textContent : "");

  if (channelEl && channel) {
    injectWatchPageBlockButton(channelEl, channel);
  }

  if (hasOfficialMarker(fullMetaText) || isBlockedText(title, channel, durationSec)) {
    triggerSkip();
    return;
  }

  const currentId = new URLSearchParams(window.location.search).get("v");
  if (currentId && videoScanCache.get(currentId) === true) {
    triggerSkip();
  }
}

function triggerSkip() {
  if (lastSkippedUrl === window.location.href || !isContextValid()) return;
  const nextBtn = document.querySelector(".ytp-next-button");
  if (nextBtn) {
    const t = CONTENT_I18N[config.lang] || CONTENT_I18N.tr;
    lastSkippedUrl = window.location.href;
    incrementCounter();
    showToast(t.skipToast);
    setTimeout(() => nextBtn.click(), 500);
  }
}

function startPlayerWatchdog() {
  clearInterval(playerCheckInterval);
  if (!window.location.pathname.includes("/watch") || !isContextValid()) return;

  let attempts = 0;
  playerCheckInterval = setInterval(() => {
    if (!isContextValid()) {
      cleanupOrphanedScript();
      return;
    }
    attempts++;
    checkActivePlayer();
    if (attempts >= 12 || lastSkippedUrl === window.location.href) {
      clearInterval(playerCheckInterval);
    }
  }, 500);
}

function showToast(msg) {
  let toast = document.getElementById("ai-blocker-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "ai-blocker-toast";
    toast.style.cssText = `
      position: fixed; bottom: 24px; right: 24px; z-index: 99999;
      background: #ef4444; color: #fff; padding: 12px 18px;
      border-radius: 8px; font-size: 14px; font-weight: 600;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4); font-family: sans-serif;
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.display = "block";
  setTimeout(() => { toast.style.display = "none"; }, 3000);
}

function scanPage() {
  if (!config.isEnabled || !isContextValid()) return;
  scanVideoCards();
  checkActivePlayer();
}

const observer = new MutationObserver(() => {
  if (!isContextValid()) {
    cleanupOrphanedScript();
    return;
  }
  if (!config.isEnabled) return;
  clearTimeout(scanTimeout);
  scanTimeout = setTimeout(scanPage, 350);
});

observer.observe(document.documentElement, { childList: true, subtree: true });

window.addEventListener("yt-navigate-finish", () => {
  if (!isContextValid()) return;
  lastSkippedUrl = "";
  setTimeout(scanPage, 500);
  startPlayerWatchdog();
});

loadConfig();