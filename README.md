# 🚫 YouTube AI Slop & Music Blocker

![Manifest V3](https://img.shields.io/badge/Manifest-V3-ef4444?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)
![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20TR-3b82f6?style=flat-square)

A lightweight, zero-dependency Chrome/Chromium extension (Manifest V3) designed to filter out **AI-generated music compilations (Suno, Udio)** and **synthetic "AI slop" videos** from your YouTube homepage, search results, and autoplay playlists.

*(Türkçe açıklama aşağıdadır)*

---

## ✨ Features

* **Multi-Layer Detection Engine:**
  1. **Official Synthetic Media Label Detection:** Detects YouTube's built-in *"Altered or synthetic content"* / *"How this content was made"* (`Yapay zekayla oluşturuldu`) disclosures even when the video title contains zero AI keywords.
  2. **Queued Background Metadata Scanner:** Silently inspects video metadata in throttled batches (`3 concurrent requests`) before you even click a card on your feed.
  3. **Smart AI Music Mix Heuristic:** Flags unlabeled 40+ minute AI-generated music compilations (e.g., *"Slow Blues & Whiskey Mood"*, *"Gentleman Dark Blues Vol.3"*) based on prompt patterns and channel signatures while sparing legitimate artists and official YouTube Mixes.
* **Auto-Skip in Player:** Automatically skips AI songs/videos during playlist or autoplay sessions with a non-intrusive toast notification.
* **Grid-Safe Card Removal:** Removes AI cards from the YouTube CSS Grid (`grid-auto-flow: row dense`) and cleans up empty section placeholders without leaving awkward blank gaps.
* **One-Click Channel Blacklist:** Hover over any video card (`🚫 AI` badge) or click next to the channel name on the watch page to permanently blacklist spam channels.
* **Full Control Panel:** Toggle extension active/paused state, switch between **EN / TR**, customize blocked keywords, and manage blacklisted channels.

---

## 🚀 Installation (Developer Mode)

1. Download or clone this repository:

   ```bash
   git clone https://github.com/ArwenSChild/youtube-ai-slop-blocker.git
   ```

2. Open Chrome / Brave / Edge and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the project folder.
5. Pin the extension to your toolbar and refresh YouTube.

---

## 🇹🇷 Türkçe Özet & Kurulum

YouTube ana sayfasını ve otomatik çalma listelerini istila eden **Suno / Udio üretimi yapay zeka müzik derlemelerini** ve sentetik içerikleri temizleyen hafif bir Chrome eklentisidir.

### Neler Yapar?

* **Resmi Yapay Zeka Etiketi Yakalama:** Başlığında "AI" yazmasa bile YouTube'un açıklama paneline gizlediği *"Yapay zekayla oluşturuldu / Bu içerik nasıl oluşturuldu?"* etiketlerini arka planda kuyruklu tarama ile yakalar ve ana sayfada gizler.
* **Akıllı AI Müzik Derlemesi Filtresi:** Etiketsiz yüklenen 40+ dakikalık klasik Suno/Udio blues/jazz/lofi prompt kalıplarını tespit eder.
* **Oynatıcıda Otomatik Atlama:** Müzik dinlerken araya AI şarkı girdiğinde otomatik olarak sonraki şarkıya geçer.
* **Tek Tıkla Kanal Kara Listesi:** Kartların üzerine geldiğinizde sol üstte beliren `🚫 AI` butonuna veya video sayfasında kanal adının yanındaki butona tıklayarak kanalı kalıcı olarak engelleyebilirsiniz.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.