const DEFAULT_KEYWORDS = [
  "ai cover", "ai music", "ai song", "ai generated", "yapay zeka",
  "suno", "udio", "ai remix", "ai version", "yapay zeka şarkı",
  "ai şarkı", "ai voice", "suno ai", "udio ai"
];

const I18N = {
  tr: {
    active: "🟢 Eklenti Aktif",
    paused: "⏸️ Eklenti Duraklatıldı",
    blocked: (n) => `${n} engellendi`,
    autoSkip: "AI Şarkı/Video Otomatik Atla",
    hideCards: "Ana Sayfa Kartlarını Gizle",
    heuristic: "Akıllı AI Müzik Derlemesi Filtresi",
    keywords: "Yasaklı Kelimeler (virgülle ayır):",
    channels: "Kara Liste Kanallar (virgülle ayır):",
    channelsPlaceholder: "Örn: AI Music Studio, Suno Hits",
    saveBtn: "Ayarları Kaydet & Uygula",
    savedMsg: "Kaydedildi! Sayfa yenileniyor..."
  },
  en: {
    active: "🟢 Extension Active",
    paused: "⏸️ Extension Paused",
    blocked: (n) => `${n} blocked`,
    autoSkip: "Auto-Skip AI Songs/Videos",
    hideCards: "Hide Feed & Search Cards",
    heuristic: "Smart AI Music Mix Heuristic",
    keywords: "Blocked Keywords (comma-separated):",
    channels: "Blacklisted Channels (comma-separated):",
    channelsPlaceholder: "e.g., AI Music Studio, Suno Hits",
    saveBtn: "Save & Apply Settings",
    savedMsg: "Saved! Reloading page..."
  }
};

let currentBlockedCount = 0;

function updatePowerUI(isEnabled, lang) {
  const t = I18N[lang] || I18N.tr;
  const powerRow = document.getElementById("powerRow");
  const powerLabel = document.getElementById("lblPowerStatus");
  const controlsWrapper = document.getElementById("controlsWrapper");

  if (isEnabled) {
    powerRow.classList.remove("paused");
    powerRow.classList.add("active");
    powerLabel.textContent = t.active;
    controlsWrapper.classList.remove("disabled");
  } else {
    powerRow.classList.remove("active");
    powerRow.classList.add("paused");
    powerLabel.textContent = t.paused;
    controlsWrapper.classList.add("disabled");
  }
}

function applyLanguage(lang) {
  const t = I18N[lang] || I18N.tr;
  const isEnabled = document.getElementById("isEnabled").checked;
  updatePowerUI(isEnabled, lang);
  document.getElementById("blockedCount").textContent = t.blocked(currentBlockedCount);
  document.getElementById("lblAutoSkip").textContent = t.autoSkip;
  document.getElementById("lblHideCards").textContent = t.hideCards;
  document.getElementById("lblHeuristic").textContent = t.heuristic;
  document.getElementById("lblKeywords").textContent = t.keywords;
  document.getElementById("lblChannels").textContent = t.channels;
  document.getElementById("channels").placeholder = t.channelsPlaceholder;
  document.getElementById("saveBtn").textContent = t.saveBtn;
}

function reloadActiveYouTubeTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs && tabs[0] && tabs[0].id) {
      chrome.tabs.reload(tabs[0].id);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  chrome.storage.local.get(
    {
      isEnabled: true,
      lang: "tr",
      autoSkip: true,
      hideCards: true,
      heuristicMusicFilter: true,
      keywords: DEFAULT_KEYWORDS,
      channels: [],
      blockedCount: 0
    },
    (data) => {
      currentBlockedCount = data.blockedCount;
      document.getElementById("isEnabled").checked = data.isEnabled;
      document.getElementById("langSelect").value = data.lang;
      document.getElementById("autoSkip").checked = data.autoSkip;
      document.getElementById("hideCards").checked = data.hideCards;
      document.getElementById("heuristicMusicFilter").checked = data.heuristicMusicFilter;
      document.getElementById("keywords").value = data.keywords.join(", ");
      document.getElementById("channels").value = data.channels.join(", ");
      applyLanguage(data.lang);
    }
  );
});

document.getElementById("isEnabled").addEventListener("change", (e) => {
  const isEnabled = e.target.checked;
  const lang = document.getElementById("langSelect").value;
  updatePowerUI(isEnabled, lang);
  chrome.storage.local.set({ isEnabled }, () => {
    reloadActiveYouTubeTab();
  });
});

document.getElementById("langSelect").addEventListener("change", (e) => {
  const lang = e.target.value;
  applyLanguage(lang);
  chrome.storage.local.set({ lang });
});

document.getElementById("saveBtn").addEventListener("click", () => {
  const isEnabled = document.getElementById("isEnabled").checked;
  const lang = document.getElementById("langSelect").value;
  const autoSkip = document.getElementById("autoSkip").checked;
  const hideCards = document.getElementById("hideCards").checked;
  const heuristicMusicFilter = document.getElementById("heuristicMusicFilter").checked;

  const keywords = document.getElementById("keywords").value
    .split(",")
    .map(k => k.trim().toLowerCase())
    .filter(k => k.length > 0);

  const channels = document.getElementById("channels").value
    .split(",")
    .map(c => c.trim().toLowerCase())
    .filter(c => c.length > 0);

  chrome.storage.local.set(
    { isEnabled, lang, autoSkip, hideCards, heuristicMusicFilter, keywords, channels },
    () => {
      const t = I18N[lang] || I18N.tr;
      const status = document.getElementById("statusMsg");
      status.textContent = t.savedMsg;

      setTimeout(() => {
        reloadActiveYouTubeTab();
        window.close();
      }, 500);
    }
  );
});