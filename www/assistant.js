(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const SHARE_URL = "https://sachinbossprajapatiyt-netizen.github.io/clipforge-app/www/index.html";
  const FEEDBACK_EMAIL = "sachinbossprajapatiyt@gmail.com";

  function loadPref(k, fb) {
    try { const v = localStorage.getItem(`cf_${k}`); return v !== null ? v : fb; } catch (_e) { return fb; }
  }
  function savePref(k, v) {
    try { localStorage.setItem(`cf_${k}`, String(v)); } catch (_e) {}
  }

  async function shareTrimDockApp(onDone) {
    const dict = typeof t === "function" ? t() : null;
    const shareData = {
      title: "TrimDock — Fast Offline Video, Photo, PDF & QR Toolkit",
      text: "Check out TrimDock: fast, 100% offline video splitter, photo KB compressor, PDF & QR tools!",
      url: SHARE_URL
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        if (onDone) onDone(dict ? dict.shareThanks : "Thanks for sharing TrimDock!");
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      if (onDone) onDone(dict ? dict.shareCopied : "TrimDock link copied! Share it with friends.");
    } catch (_e) {
      const inp = document.createElement("input");
      inp.value = SHARE_URL;
      document.body.append(inp);
      inp.select();
      try { document.execCommand("copy"); if (onDone) onDone(dict ? dict.shareCopied : "TrimDock link copied!"); } catch (_e2) {
        if (onDone) onDone(SHARE_URL);
      }
      inp.remove();
    }
  }
  window.shareTrimDockApp = shareTrimDockApp;

  // --- 1. Offline Review & Suggestion Modal ---
  const fbModal = $("td-feedback-modal");
  const fbClose = $("fb-close");
  const fbStars = Array.from(document.querySelectorAll("#fb-stars .td-star-btn"));
  const fbSmartMsg = $("fb-smart-msg");
  const fbType = $("fb-type");
  const fbTool = $("fb-tool");
  const fbMessage = $("fb-message");
  const fbSubmit = $("fb-submit");
  const fbCopy = $("fb-copy");
  const fbStatus = $("fb-status");
  let selectedStars = 0;

  function setFbStatus(msg, err) {
    if (!fbStatus) return;
    fbStatus.textContent = msg;
    fbStatus.classList.toggle("error", Boolean(err));
  }

  function renderStars(count) {
    selectedStars = count;
    fbStars.forEach((btn) => {
      const val = Number(btn.dataset.star || 0);
      btn.classList.toggle("active", val <= count);
      btn.setAttribute("aria-pressed", String(val <= count));
    });
    if (!fbSmartMsg) return;
    if (count === 0) {
      fbSmartMsg.hidden = true;
      fbSmartMsg.innerHTML = "";
      return;
    }
    fbSmartMsg.hidden = false;
    if (count <= 3) {
      fbSmartMsg.textContent = "Kahan problem aayi? Batao, hum next update mein fix karenge.";
    } else {
      fbSmartMsg.innerHTML = "";
      const p = document.createElement("div");
      p.textContent = "Shukriya! Agar pasand aaya to friends ko bhi share kar sakte ho.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "td-inline-share";
      btn.textContent = "Share TrimDock";
      btn.addEventListener("click", () => shareTrimDockApp((m) => setFbStatus(m)));
      fbSmartMsg.append(p, btn);
    }
  }

  function buildFeedbackText() {
    const stars = selectedStars > 0 ? `${selectedStars}★` : "5★";
    const type = fbType ? fbType.value : "General Review";
    const tool = fbTool ? fbTool.value : "General App";
    const msg = (fbMessage && fbMessage.value.trim()) || "(No additional message)";
    const subject = `[TrimDock Feedback] ${stars} - ${type} - ${tool}`;
    const body = `Rating: ${stars} (${selectedStars || 5}/5)\nType: ${type}\nTool: ${tool}\nApp: TrimDock v3.8.1\n\nMessage:\n${msg}`;
    return { subject, body };
  }

  function openFeedbackModal(defaultTool) {
    if (!fbModal) return;
    if (defaultTool && fbTool) {
      const match = Array.from(fbTool.options).find((o) => o.value.toLowerCase().includes(defaultTool.toLowerCase()));
      if (match) fbTool.value = match.value;
    }
    setFbStatus("");
    fbModal.hidden = false;
  }
  window.openTrimDockFeedback = openFeedbackModal;

  if ($("open-feedback-btn")) {
    $("open-feedback-btn").addEventListener("click", () => openFeedbackModal());
  }
  if (fbClose) fbClose.addEventListener("click", () => { fbModal.hidden = true; });
  if (fbModal) {
    fbModal.addEventListener("click", (e) => { if (e.target === fbModal) fbModal.hidden = true; });
  }
  fbStars.forEach((btn) => {
    btn.addEventListener("click", () => renderStars(Number(btn.dataset.star || 0)));
  });
  if (fbSubmit) {
    fbSubmit.addEventListener("click", () => {
      if (selectedStars === 0) renderStars(5);
      const { subject, body } = buildFeedbackText();
      const mailto = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailto;
      setFbStatus("Opening your email app with pre-filled feedback...");
    });
  }
  if (fbCopy) {
    fbCopy.addEventListener("click", async () => {
      const { subject, body } = buildFeedbackText();
      const full = `Subject: ${subject}\n\n${body}`;
      try {
        await navigator.clipboard.writeText(full);
        setFbStatus("Feedback copied! Paste it into Gmail anytime.");
      } catch (_e) {
        setFbStatus("Could not copy automatically. Use Send via Email.", true);
      }
    });
  }

  // --- 2. Smart Offline TrimDock Assistant ---
  const chatFab = $("td-chat-fab");
  const chatSheet = $("td-chat-sheet");
  const chatBackdrop = $("td-chat-backdrop");
  const chatClose = $("td-chat-close");
  const chatMsgs = $("td-chat-messages");
  const chatForm = $("td-chat-form");
  const chatInput = $("td-chat-input");
  const langPills = Array.from(document.querySelectorAll("#td-lang-pills .td-mini-chip"));
  const voicePills = Array.from(document.querySelectorAll("#td-voice-pills .td-mini-chip"));
  const quickChips = Array.from(document.querySelectorAll("#td-chat-chips .td-quick-chip"));

  let currentLang = loadPref("chat_lang", "hinglish");
  if (!["en", "hinglish", "hi", "mr", "es"].includes(currentLang)) currentLang = "hinglish";
  let currentVoice = loadPref("chat_voice", "off");
  if (!["male", "female", "off"].includes(currentVoice)) currentVoice = "off";
  let closingIdx = 0;
  let guideCount = 0;
  let lastBotText = "";

  const g = (m, f) => (currentVoice === "female" ? f : m);

  const COPY = {
    hinglish: {
      welcome: () => `Namaste! 👋 Main TrimDock Assistant hoon — 100% offline, aapke phone par! Batao aaj kya edit karna hai? 😊`,
      folder: () => `Theek hai bhai! 📁 Main aapke liye folder khol ${g("raha hoon", "rahi hoon")} — apna file select karke daal sakte ho, phir edit karke nikaal sakte ho.`,
      compress: (kb) => kb ? `Photo ko ${kb} KB mein compress karne ke liye Photo Compressor khol ${g("raha hoon", "rahi hoon")}! 📸` : `Photo Compressor khol ${g("raha hoon", "rahi hoon")} — exact KB set karke compress kar sakte ho! 📸`,
      splitter: (sec) => sec ? `Video ko ${sec}s clips mein split karne ke liye Video Splitter khol ${g("raha hoon", "rahi hoon")}! 🎬` : `Video Splitter khol ${g("raha hoon", "rahi hoon")} — 15s, 30s, 60s ya custom clips bana sakte ho! 🎬`,
      trim: () => `Custom Range Cut khol ${g("raha hoon", "rahi hoon")} — start aur end time set karke video trim karo! ✂️`,
      audio: () => `Speed, Mute & Audio tool khol ${g("raha hoon", "rahi hoon")} — video mute, speed change ya audio extract kar sakte ho! 🔇`,
      frames: () => `Frame Grabber khol ${g("raha hoon", "rahi hoon")} — video se HD screenshot/frame save kar sakte ho! 🖼️`,
      resize: () => `Resize, Rotate & Compress tool khol ${g("raha hoon", "rahi hoon")}! 📐`,
      gif: () => `Short Video to GIF tool khol ${g("raha hoon", "rahi hoon")}! 🎞️`,
      pdf: () => `Image to PDF tool khol ${g("raha hoon", "rahi hoon")} — photos ko merge karke clean PDF banao! 📄`,
      passport: () => `Passport & Visa Photo Grid khol ${g("raha hoon", "rahi hoon")} — US 2×2", India 35×45mm, Exam strip & 4×6 print sheet! 🪪`,
      exif: () => `EXIF / GPS Privacy Scrubber khol ${g("raha hoon", "rahi hoon")} — 0–100 privacy risk score check karo aur 1-tap mein metadata hatao! 🛡️`,
      redact: () => `True Blackout PDF / KYC Redactor khol ${g("raha hoon", "rahi hoon")} — Aadhaar, PAN ya bank statement par permanent black box lagao! ⬛`,
      beautify: () => `Screenshot Beautifier khol ${g("raha hoon", "rahi hoon")} — gradient background, rounded corners aur window dots add karo! ✨`,
      idcard: () => `ID Card Front + Back to PDF tool khol ${g("raha hoon", "rahi hoon")} — dono sides ek A4 page par print-ready PDF banao! 🪪`,
      darkslides: () => `Dark Slides → Light Print PDF khol ${g("raha hoon", "rahi hoon")} — black background slides ko crisp white print PDF mein badlo! 📄`,
      coloring: () => `Photo → Coloring Page khol ${g("raha hoon", "rahi hoon")} — kisi bhi photo ko printable B&W outline mein badlo! 🎨`,
      carousel: () => `Instagram Carousel Splitter khol ${g("raha hoon", "rahi hoon")} — wide photo ko 2, 3 ya 4 seamless swipe panels mein slice karo! 📱`,
      contactsheet: () => `Video Contact Sheet khol ${g("raha hoon", "rahi hoon")} — 3×3 ya 4×4 timestamped thumbnail grid PNG banao! 🎞️`,
      whatsapp: () => `WhatsApp Chat → PDF tool khol ${g("raha hoon", "rahi hoon")} — exported .zip ya .txt chat ko clean printable PDF bubbles mein badlo! 💬`,
      invoice: () => `Invoice & Receipt PDF tool khol ${g("raha hoon", "rahi hoon")} — INR/USD invoice, payment receipt ya HRA rent receipt PDF banao! 🧾`,
      notes: () => `Text → Handwriting PDF tool khol ${g("raha hoon", "rahi hoon")} — typed notes ko ruled/grid notebook pages par render karo! ✍️`,
      crop: () => `Social & DP Cropper khol ${g("raha hoon", "rahi hoon")} — 9:16, 1:1, 4:5 ratios ke saath! 🖼️`,
      convert: () => `Photo Format Converter khol ${g("raha hoon", "rahi hoon")} — JPG, PNG, WEBP mein convert karo! 🔄`,
      editor: () => `Thumbnail & Watermark Editor khol ${g("raha hoon", "rahi hoon")}! ✍️`,
      qr: (isVid) => isVid
        ? `QR Maker ko Video Link mode mein khol ${g("raha hoon", "rahi hoon")}! 🎥 Drive ya YouTube Unlisted link paste karke scannable QR banao.`
        : `Offline QR Code Maker khol ${g("raha hoon", "rahi hoon")} — URL, Video Link, UPI ya WhatsApp QR banao! 📱`,
      bg: () => `Background Remover abhi improve kiya ja raha hai — future update mein wapas aayega! 🛠️ Tab tak Photo Compressor, Cropper ya PDF tools use kar sakte ho. 😊`,
      feedback: () => `Kya app mein kuch changes chahiye? 😊 Main suggestion box khol ${g("raha hoon", "rahi hoon")} — idea sahi raha to jaldi add kiya jayega! 🚀`,
      greeting: () => `Namaste bhai! 👋 Sab badhiya! Main yahin ${g("baitha hoon", "baithi hoon")} — aaj koi video/photo edit karna hai ya bas baat karni hai? 😊`,
      confusion: () => `Koi baat nahi, aaram se step-by-step karte hain! 😊 Neeche 3 aasan options hain — kisi ek par tap karo:`,
      thanks: () => `Shukriya! 😊 Agli baar kab aaoge? Main yahin ${g("milunga", "milungi")}!`,
      identity: () => `Main TrimDock Assistant hoon — 100% offline helper! 🔒 Koi server nahi, zero upload — aapke phone par hi 24 Video, Photo, PDF aur QR tools chalata hoon.`,
      whatsNew: () => `TrimDock ke newest offline tools:\n• Privacy/ID: EXIF Scrubber, PDF/KYC Redactor, Passport Grid, ID Card PDF\n• Docs: WhatsApp Chat PDF, Quick Invoice/Receipt, Notes PDF, Dark→Light PDF\n• Creators/Media: Batch Image Resizer, Screenshot Beautifier, Video Contact Sheet, Carousel Splitter, Coloring Page, Video/Wi-Fi/UPI QR\nNeeche tap karke turant kholo! ✨`,
      allTools: () => `TrimDock mein total 24 offline tools hain:\n• Video (7): Splitter, Range Cut, Speed/Mute/Audio, Frame Grabber, Resize/Rotate, Video→GIF, Contact Sheet\n• Photo & PDF (16): KB Compressor, Converter, Cropper, Thumbnail/Watermark, Image→PDF, Passport Grid, EXIF Scrubber, KYC Redactor, Screenshot Beautifier, ID Card PDF, Dark→Light PDF, Coloring Page, Carousel Splitter, WhatsApp→PDF, Invoice/Receipt PDF, Handwriting Notes PDF\n• Utilities (1): Offline QR Maker (URL, Video, Wi-Fi, vCard, UPI)`,
      fallback: () => `Main aapki video split, photo KB compress, PDF merge, mute/trim ya Video QR banane mein madad kar ${g("sakta hoon", "sakti hoon")}! Neeche chips tap karo ya likho. 😊`,
      openFolderBtn: "Folder Kholo & File Chuno",
      shareBtn: "TrimDock Share Karo",
      feedbackBtn: "Feedback Bhejo",
      shareThanks: "TrimDock share karne ke liye shukriya! 🙌",
      shareCopied: "TrimDock link copy ho gaya! Friends ke saath share karo.",
      chipCompress: "Photo 50 KB",
      chipSplit: "Video Split 30s",
      chipWhatsNew: "Naya kya hai?",
      closings: [
        () => "Agar aapko ye app achcha laga to apne friends ke saath bhi share kar sakte ho! 🙌",
        () => `Agli baar kab aaoge? 😊 Main yahin ${g("milunga", "milungi")}!`,
        () => "YouTube channel ya Instagram page hai? TrimDock ko review/promote kar sakte ho — logon ke kaam aayega aur aapke views & engagement bhi badh sakte hain! 🎬"
      ]
    },
    en: {
      welcome: () => "Hi! 👋 I'm TrimDock Assistant — 100% offline on your phone. What would you like to edit today? 😊",
      folder: () => "Sure thing! 📁 I'm opening your file picker — select your file, edit locally, and export right away.",
      compress: (kb) => kb ? `Opening Photo Compressor with ${kb} KB pre-selected! 📸` : "Opening Photo Compressor — hit any exact KB target offline! 📸",
      splitter: (sec) => sec ? `Opening Video Splitter set to ${sec}s clips! 🎬` : "Opening Video Splitter — split into 15s, 30s, 60s or custom clips! 🎬",
      trim: () => "Opening Custom Range Cut — pick exact start & end times! ✂️",
      audio: () => "Opening Speed, Mute & Audio — mute, change speed, or extract audio! 🔇",
      frames: () => "Opening Frame Grabber — save crisp JPG/PNG snapshots from video! 🖼️",
      resize: () => "Opening Resize, Rotate & Compress! 📐",
      gif: () => "Opening Short Video to GIF! 🎞️",
      pdf: () => "Opening Image to PDF — combine & reorder photos into one PDF! 📄",
      passport: () => "Opening Passport & Visa Photo Grid — US 2×2\", India 35×45mm, Exam strip & 4×6 print sheet! 🪪",
      exif: () => "Opening EXIF / GPS Privacy Scrubber — check your 0–100 privacy risk score and strip metadata in 1 tap! 🛡️",
      redact: () => "Opening True Blackout PDF / KYC Redactor — draw permanent black boxes over Aadhaar, PAN, or SSN! ⬛",
      beautify: () => "Opening Screenshot Beautifier — add gradient backdrops, padding, rounded corners & window dots! ✨",
      idcard: () => "Opening ID Card Front + Back to PDF — center both sides on 1 A4 print-ready PDF page! 🪪",
      darkslides: () => "Opening Dark Slides → Light Print PDF — invert dark slides into ink-saver white pages! 📄",
      coloring: () => "Opening Photo → Printable Coloring Page — turn any photo into a crisp B&W outline! 🎨",
      carousel: () => "Opening Instagram Carousel Splitter — slice wide photos into 2, 3, or 4 seamless panels + ZIP! 📱",
      contactsheet: () => "Opening Video Contact Sheet — generate a 3×3 or 4×4 timestamped frame grid PNG! 🎞️",
      whatsapp: () => "Opening WhatsApp Chat → PDF — convert exported .zip or .txt chats into clean multi-page printable PDF bubbles! 💬",
      invoice: () => "Opening Quick Invoice & Receipt PDF — create INR/USD invoices, payment receipts & HRA rent receipts with live GST! 🧾",
      notes: () => "Opening Text → Handwriting Notes PDF — render typed text onto Ruled, Grid or Plain notebook pages! ✍️",
      crop: () => "Opening Social & DP Cropper! 🖼️",
      convert: () => "Opening Photo Format Converter (JPG/PNG/WEBP)! 🔄",
      editor: () => "Opening Thumbnail & Watermark Editor! ✍️",
      qr: (isVid) => isVid
        ? "Opening QR Maker in Video Link mode! 🎥 Paste your Google Drive or YouTube Unlisted link."
        : "Opening Offline QR Code Maker — URLs, Video Links, UPI, WhatsApp & text! 📱",
      bg: () => "Background Remover is currently being improved and will return in a future update! 🛠️ Meanwhile, try our Photo, Video, PDF & QR tools. 😊",
      feedback: () => "Want to suggest a change or report a bug? 😊 Opening the suggestion box — great ideas get added fast! 🚀",
      greeting: () => "Hey there! 👋 Doing great — what would you like to edit or chat about today? 😊",
      confusion: () => "No worries! Let's take it step by step. 😊 Pick one of these 3 clear options below:",
      thanks: () => "You're welcome! 😊 When are you visiting next? I'll be right here!",
      identity: () => "I'm TrimDock Assistant — a 100% offline helper! 🔒 No server, zero uploads — I run 24 Video, Photo, PDF & QR tools right on your device.",
      whatsNew: () => "Here's what's new in TrimDock:\n• Privacy/ID: EXIF Scrubber, PDF/KYC Redactor, Passport Grid, ID Card PDF\n• Docs: WhatsApp Chat PDF, Quick Invoice/Receipt, Notes PDF, Dark→Light PDF\n• Creators/Media: Batch Image Resizer, Screenshot Beautifier, Video Contact Sheet, Carousel Splitter, Coloring Page, Video/Wi-Fi/UPI QR\nTap any chip below to open! ✨",
      allTools: () => "TrimDock has 24 active offline tools:\n• Video (7): Splitter, Range Cut, Speed/Mute/Audio, Frame Grabber, Resize/Rotate, Video→GIF, Contact Sheet\n• Photo & PDF (16): KB Compressor, Converter, Cropper, Thumbnail/Watermark, Image→PDF, Passport Grid, EXIF Scrubber, KYC Redactor, Screenshot Beautifier, ID Card PDF, Dark→Light PDF, Coloring Page, Carousel Splitter, WhatsApp→PDF, Invoice/Receipt PDF, Handwriting Notes PDF\n• Utilities (1): Offline QR Maker (URL, Video, Wi-Fi, vCard, UPI)",
      fallback: () => "I can help you compress photos to KB, split/mute/trim videos, merge PDFs, or make Video QRs — all 100% offline! Tap a chip below. 😊",
      openFolderBtn: "Open Folder & Select File",
      shareBtn: "Share TrimDock",
      feedbackBtn: "Send Feedback",
      shareThanks: "Thanks for sharing TrimDock! 🙌",
      shareCopied: "TrimDock link copied! Share it with friends.",
      chipCompress: "Photo 50 KB",
      chipSplit: "Split Video 30s",
      chipWhatsNew: "What's New",
      closings: [
        () => "If you liked TrimDock, feel free to share it with your friends! 🙌",
        () => "When are you visiting next? 😊 I'll be right here!",
        () => "Run a YouTube channel or Instagram page? Review or feature TrimDock — it helps people edit offline and can boost your views & engagement! 🎬"
      ]
    },
    hi: {
      welcome: () => "नमस्ते! 👋 मैं TrimDock Assistant हूँ — 100% ऑफलाइन, आपके फोन पर! बताइए आज क्या एडिट करना है? 😊",
      folder: () => `ठीक है! 📁 मैं आपके लिए फोल्डर खोल ${g("रहा हूँ", "रही हूँ")} — अपनी फाइल चुनें और तुरंत एडिट करके सेव करें।`,
      compress: (kb) => kb ? `फोटो को ${kb} KB में कंप्रेस करने के लिए Photo Compressor खोल ${g("रहा हूँ", "रही हूँ")}! 📸` : `Photo Compressor खोल ${g("रहा हूँ", "रही हूँ")}! 📸`,
      splitter: (sec) => sec ? `वीडियो को ${sec}s क्लिप्स में बाँटने के लिए Video Splitter खोल ${g("रहा हूँ", "रही हूँ")}! 🎬` : `Video Splitter खोल ${g("रहा हूँ", "रही हूँ")}! 🎬`,
      trim: () => `Custom Range Cut खोल ${g("रहा हूँ", "रही हूँ")} — स्टार्ट और एंड टाइम चुनकर वीडियो काटें! ✂️`,
      audio: () => `Speed, Mute & Audio टूल खोल ${g("रहा हूँ", "रही हूँ")}! 🔇`,
      frames: () => `Frame Grabber खोल ${g("रहा हूँ", "रही हूँ")} — वीडियो से फोटो निकालें! 🖼️`,
      resize: () => `Resize, Rotate & Compress टूल खोल ${g("रहा हूँ", "रही हूँ")}! 📐`,
      gif: () => `Short Video to GIF टूल खोल ${g("रहा हूँ", "रही हूँ")}! 🎞️`,
      pdf: () => `Image to PDF टूल खोल ${g("रहा हूँ", "रही हूँ")} — फोटो जोड़कर PDF बनाएं! 📄`,
      passport: () => `Passport & Visa Photo Grid टूल खोल ${g("रहा हूँ", "रही हूँ")}! 🪪`,
      exif: () => `EXIF / GPS Privacy Scrubber खोल ${g("रहा हूँ", "रही हूँ")} — फोटो से लोकेशन व कैमरा डेटा हटाएं! 🛡️`,
      redact: () => `True Blackout PDF / KYC Redactor खोल ${g("रहा हूँ", "रही हूँ")} — आधार, पैन या बैंक डिटेल्स को ब्लैकआउट करें! ⬛`,
      beautify: () => `Screenshot Beautifier खोल ${g("रहा हूँ", "रही हूँ")} — ग्रेडिएंट बैकग्राउंड और राउंडेड कॉर्नर जोड़ें! ✨`,
      idcard: () => `ID Card Front + Back to PDF खोल ${g("रहा हूँ", "रही हूँ")} — दोनों साइड एक A4 पेज पर प्रिंट PDF बनाएं! 🪪`,
      darkslides: () => `Dark Slides → Light Print PDF खोल ${g("रहा हूँ", "रही हूँ")} — डार्क स्लाइड्स को सफेद प्रिंट PDF में बदलें! 📄`,
      coloring: () => `Photo → Coloring Page खोल ${g("रहा हूँ", "रही हूँ")} — फोटो को प्रिंटेबल कलरिंग आउटलाइन में बदलें! 🎨`,
      carousel: () => `Instagram Carousel Splitter खोल ${g("रहा हूँ", "रही हूँ")} — वाइड फोटो को सीमलेस स्लाइस में काटें! 📱`,
      contactsheet: () => `Video Contact Sheet खोल ${g("रहा हूँ", "रही हूँ")} — वीडियो से 3×3 या 4×4 थंबनेल ग्रिड बनाएं! 🎞️`,
      whatsapp: () => `WhatsApp Chat → PDF खोल ${g("रहा हूँ", "रही हूँ")} — एक्सपोर्टेड चैट को प्रिंटेबल PDF में बदलें! 💬`,
      invoice: () => `Invoice & Receipt PDF खोल ${g("रहा हूँ", "रही हूँ")} — GST के साथ इनवॉइस या HRA रेंट रसीद PDF बनाएं! 🧾`,
      notes: () => `Text → Handwriting PDF खोल ${g("रहा हूँ", "रही हूँ")} — नोट्स को हैंडराइटिंग स्टाइल में PDF बनाएं! ✍️`,
      crop: () => `Social & DP Cropper खोल ${g("रहा हूँ", "रही हूँ")}! 🖼️`,
      convert: () => `Photo Format Converter खोल ${g("रहा हूँ", "रही हूँ")}! 🔄`,
      editor: () => `Thumbnail & Watermark Editor खोल ${g("रहा हूँ", "रही हूँ")}! ✍️`,
      qr: (isVid) => isVid
        ? `QR Maker को Video Link मोड में खोल ${g("रहा हूँ", "रही हूँ")}! 🎥 Drive या YouTube लिंक पेस्ट करें।`
        : `ऑफलाइन QR Code Maker खोल ${g("रहा हूँ", "रही हूँ")}! 📱`,
      bg: () => "Background Remover को अभी और बेहतर बनाया जा रहा है — यह आने वाले अपडेट में वापस आएगा! 🛠️",
      feedback: () => `क्या ऐप में कुछ बदलाव चाहिए? 😊 मैं सुझाव बॉक्स खोल ${g("रहा हूँ", "रही हूँ")} — अच्छा आइडिया जल्द जोड़ा जाएगा! 🚀`,
      greeting: () => `नमस्ते! 👋 सब बढ़िया है — बताइए आज कौन-सा वीडियो या फोटो एडिट करना है? 😊`,
      confusion: () => "कोई बात नहीं, आइए आसान तरीके से शुरू करें! 😊 नीचे दिए 3 विकल्पों में से कोई एक चुनें:",
      thanks: () => `धन्यवाद! 😊 अगली बार कब आओगे? मैं यहीं ${g("मिलूँगा", "मिलूँगी")}!`,
      identity: () => "मैं TrimDock Assistant हूँ — 100% ऑफलाइन हेल्पर! 🔒 कोई सर्वर नहीं, ज़ीरो अपलोड — आपके फोन पर ही 24 Video, Photo, PDF और QR टूल्स चलाता हूँ।",
      whatsNew: () => "TrimDock के नए ऑफलाइन टूल्स:\n• प्राइवेसी/ID: EXIF Scrubber, PDF/KYC Redactor, Passport Grid, ID Card PDF\n• डॉक्स: WhatsApp Chat PDF, Quick Invoice/Receipt, Notes PDF, Dark→Light PDF\n• क्रिएटर्स/मीडिया: Batch Image Resizer, Screenshot Beautifier, Video Contact Sheet, Carousel Splitter, Coloring Page, Video/Wi-Fi/UPI QR\nतुरंत खोलने के लिए नीचे टैप करें! ✨",
      allTools: () => "TrimDock में कुल 24 ऑफलाइन टूल्स हैं:\n• Video (7): Splitter, Range Cut, Speed/Mute/Audio, Frame Grabber, Resize/Rotate, Video→GIF, Contact Sheet\n• Photo & PDF (16): KB Compressor, Converter, Cropper, Thumbnail/Watermark, Image→PDF, Passport Grid, EXIF Scrubber, KYC Redactor, Screenshot Beautifier, ID Card PDF, Dark→Light PDF, Coloring Page, Carousel Splitter, WhatsApp→PDF, Invoice/Receipt PDF, Handwriting Notes PDF\n• Utilities (1): Offline QR Maker",
      fallback: () => `मैं आपकी फोटो KB कंप्रेस, वीडियो स्प्लिट/म्यूट, PDF मर्ज या Video QR बनाने में मदद कर ${g("सकता हूँ", "सकती हूँ")}! नीचे दिए चिप्स दबाएं। 😊`,
      openFolderBtn: "फोल्डर खोलें व फाइल चुनें",
      shareBtn: "TrimDock शेयर करें",
      feedbackBtn: "फीडबैक भेजें",
      shareThanks: "TrimDock शेयर करने के लिए धन्यवाद! 🙌",
      shareCopied: "TrimDock लिंक कॉपी हो गया! दोस्तों के साथ शेयर करें।",
      chipCompress: "फोटो 50 KB",
      chipSplit: "वीडियो 30s स्प्लिट",
      chipWhatsNew: "नया क्या है?",
      closings: [
        () => "अगर आपको यह ऐप पसंद आया तो अपने दोस्तों के साथ ज़रूर शेयर करें! 🙌",
        () => `अगली बार कब आओगे? 😊 मैं यहीं ${g("मिलूँगा", "मिलूँगी")}!`,
        () => "क्या आपका YouTube चैनल या Instagram पेज है? TrimDock का रिव्यू करें — लोगों के काम आएगा और आपके व्यूज़ भी बढ़ सकते हैं! 🎬"
      ]
    },
    mr: {
      welcome: () => "नमस्कार! 👋 मी TrimDock Assistant आहे — 100% ऑफलाइन, तुमच्या फोनवर! आज काय एडिट करायचे आहे? 😊",
      folder: () => "नक्कीच! 📁 मी तुमच्यासाठी फोल्डर उघडत आहे — फाइल निवडा आणि लगेच एडिट करून सेव्ह करा.",
      compress: (kb) => kb ? `फोटो ${kb} KB मध्ये कंप्रेस करण्यासाठी Photo Compressor उघडत आहे! 📸` : "Photo Compressor उघडत आहे! 📸",
      splitter: (sec) => sec ? `व्हिडिओ ${sec}s क्लिप्समध्ये स्प्लिट करण्यासाठी Video Splitter उघडत आहे! 🎬` : "Video Splitter उघडत आहे! 🎬",
      trim: () => "Custom Range Cut उघडत आहे — वेळ निवडून व्हिडिओ कट करा! ✂️",
      audio: () => "Speed, Mute & Audio टूल उघडत आहे! 🔇",
      frames: () => "Frame Grabber उघडत आहे! 🖼️",
      resize: () => "Resize, Rotate & Compress टूल उघडत आहे! 📐",
      gif: () => "Short Video to GIF टूल उघडत आहे! 🎞️",
      pdf: () => "Image to PDF टूल उघडत आहे — फोटो जोडून PDF बनवा! 📄",
      passport: () => "Passport & Visa Photo Grid उघडत आहे! 🪪",
      exif: () => "EXIF / GPS Privacy Scrubber उघडत आहे — फोटोमधील लोकेशन आणि कॅमेरा डेटा हटवा! 🛡️",
      redact: () => "True Blackout PDF / KYC Redactor उघडत आहे — आधार, पॅन किंवा बँक तपशील ब्लॅकआउट करा! ⬛",
      beautify: () => "Screenshot Beautifier उघडत आहे — ग्रेडियंट बॅकग्राउंड आणि राउंडेड कॉर्नर जोडा! ✨",
      idcard: () => "ID Card Front + Back to PDF उघडत आहे — दोन्ही बाजू एका A4 पेजवर प्रिंट PDF बनवा! 🪪",
      darkslides: () => "Dark Slides → Light Print PDF उघडत आहे — डार्क स्लाइड्स पांढऱ्या प्रिंट PDF मध्ये बदला! 📄",
      coloring: () => "Photo → Coloring Page उघडत आहे — फोटोचे कलरिंग आउटलाइन बनवा! 🎨",
      carousel: () => "Instagram Carousel Splitter उघडत आहे — वाइड फोटो सीमलेस पॅनेल्समध्ये कापा! 📱",
      contactsheet: () => "Video Contact Sheet उघडत आहे — व्हिडिओचे 3×3 किंवा 4×4 थंबनेल ग्रिड बनवा! 🎞️",
      whatsapp: () => "WhatsApp Chat → PDF उघडत आहे — एक्सपोर्टेड चॅट प्रिंटेबल PDF मध्ये बदला! 💬",
      invoice: () => "Invoice & Receipt PDF उघडत आहे — GST सह इनव्हॉइस किंवा HRA भाडे पावती PDF बनवा! 🧾",
      notes: () => "Text → Handwriting PDF उघडत आहे — नोट्स हँडरायटिंग स्टाईल PDF मध्ये बनवा! ✍️",
      crop: () => "Social & DP Cropper उघडत आहे! 🖼️",
      convert: () => "Photo Format Converter उघडत आहे! 🔄",
      editor: () => "Thumbnail & Watermark Editor उघडत आहे! ✍️",
      qr: (isVid) => isVid
        ? "QR Maker Video Link मोडमध्ये उघडत आहे! 🎥 Drive किंवा YouTube लिंक पेस्ट करा."
        : "ऑफलाइन QR Code Maker उघडत आहे! 📱",
      bg: () => "Background Remover सध्या सुधारला जात आहे — पुढील अपडेटमध्ये नक्की येईल! 🛠️",
      feedback: () => "अॅपमध्ये काही बदल हवे आहेत का? 😊 मी सजेशन बॉक्स उघडत आहे — चांगली कल्पना नक्की जोडली जाईल! 🚀",
      greeting: () => "नमस्कार! 👋 सर्व मजेत ना? आज कोणता व्हिडिओ किंवा फोटो एडिट करायचा आहे? 😊",
      confusion: () => "काही हरकत नाही, आपण सोप्या पद्धतीने सुरुवात करूया! 😊 खालील ३ पर्यायांपैकी एक निवडा:",
      thanks: () => "धन्यवाद! 😊 पुन्हा कधी येणार? मी इथेच असेन!",
      identity: () => "मी TrimDock Assistant आहे — 100% ऑफलाइन मदतनीस! 🔒 कोणताही सर्व्हर नाही, झिरो अपलोड — तुमच्या फोनवरच २४ Video, Photo, PDF आणि QR टूल्स चालवतो.",
      whatsNew: () => "TrimDock मधील नवीन ऑफलाइन टूल्स:\n• प्रायव्हसी/ID: EXIF Scrubber, PDF/KYC Redactor, Passport Grid, ID Card PDF\n• डॉक्स: WhatsApp Chat PDF, Quick Invoice/Receipt, Notes PDF, Dark→Light PDF\n• क्रिएटर्स/मीडिया: Batch Image Resizer, Screenshot Beautifier, Video Contact Sheet, Carousel Splitter, Coloring Page, Video/Wi-Fi/UPI QR\nलगेच उघडण्यासाठी खाली टॅप करा! ✨",
      allTools: () => "TrimDock मध्ये एकूण 24 ऑफलाइन टूल्स आहेत:\n• Video (7): Splitter, Range Cut, Speed/Mute/Audio, Frame Grabber, Resize/Rotate, Video→GIF, Contact Sheet\n• Photo & PDF (16): KB Compressor, Converter, Cropper, Thumbnail/Watermark, Image→PDF, Passport Grid, EXIF Scrubber, KYC Redactor, Screenshot Beautifier, ID Card PDF, Dark→Light PDF, Coloring Page, Carousel Splitter, WhatsApp→PDF, Invoice/Receipt PDF, Handwriting Notes PDF\n• Utilities (1): Offline QR Maker",
      fallback: () => "मी तुम्हाला फोटो KB कंप्रेस, व्हिडिओ स्प्लिट/म्यूट, PDF मर्ज किंवा Video QR बनवण्यात मदत करू शकतो! खालील चिप्स वापरा. 😊",
      openFolderBtn: "फोल्डर उघडा आणि फाइल निवडा",
      shareBtn: "TrimDock शेअर करा",
      feedbackBtn: "फीडबॅक पाठवा",
      shareThanks: "TrimDock शेअर केल्याबद्दल धन्यवाद! 🙌",
      shareCopied: "TrimDock लिंक कॉपी झाली! मित्रांसोबत शेअर करा.",
      chipCompress: "फोटो 50 KB",
      chipSplit: "व्हिडिओ 30s स्प्लिट",
      chipWhatsNew: "नवीन काय आहे?",
      closings: [
        () => "जर तुम्हाला हे अॅप आवडले असेल तर मित्रांसोबत नक्की शेअर करा! 🙌",
        () => "पुन्हा कधी येणार? 😊 मी इथेच असेन!",
        () => "तुमचे YouTube चॅनेल किंवा Instagram पेज आहे का? TrimDock चा रिव्ह्यू करा — लोकांना उपयोग होईल आणि तुमचे व्ह्यूजही वाढतील! 🎬"
      ]
    },
    es: {
      welcome: () => "¡Hola! 👋 Soy TrimDock Assistant — 100% sin conexión en tu teléfono. ¿Qué quieres editar hoy? 😊",
      folder: () => "¡Claro! 📁 Abriendo tu selector de archivos — elige tu archivo, edita sin internet y exporta al instante.",
      compress: (kb) => kb ? `Abriendo Compresor de Fotos en ${kb} KB! 📸` : "¡Abriendo Compresor de Fotos! 📸",
      splitter: (sec) => sec ? `Abriendo Divisor de Video en clips de ${sec}s! 🎬` : "¡Abriendo Divisor de Video! 🎬",
      trim: () => "¡Abriendo Corte de Rango Personalizado! ✂️",
      audio: () => "¡Abriendo Velocidad, Silencio y Audio! 🔇",
      frames: () => "¡Abriendo Extractor de Fotogramas! 🖼️",
      resize: () => "¡Abriendo Redimensionar, Rotar y Comprimir! 📐",
      gif: () => "¡Abriendo Video Corto a GIF! 🎞️",
      pdf: () => "¡Abriendo Imagen a PDF para unir fotos! 📄",
      passport: () => "¡Abriendo Cuadrícula de Foto Carnet / Visa (US 2×2\", India 35×45mm)! 🪪",
      exif: () => "¡Abriendo Limpiador EXIF / GPS — revisa el riesgo de privacidad 0–100 y limpia en 1 toque! 🛡️",
      redact: () => "¡Abriendo Redactor Blackout PDF / KYC — oculta datos sensibles de forma permanente! ⬛",
      beautify: () => "¡Abriendo Embellecedor de Capturas — fondos degradados, bordes redondeados y sombra! ✨",
      idcard: () => "¡Abriendo ID Card Frente + Reverso a PDF A4 en 1 página! 🪪",
      darkslides: () => "¡Abriendo Dark Slides → Light Print PDF para ahorrar tinta al imprimir! 📄",
      coloring: () => "¡Abriendo Foto → Página para Colorear con detección de bordes! 🎨",
      carousel: () => "¡Abriendo Divisor de Carrusel de Instagram en 2, 3 o 4 paneles! 📱",
      contactsheet: () => "¡Abriendo Hoja de Contactos de Video (cuadrícula 3×3 o 4×4)! 🎞️",
      whatsapp: () => "¡Abriendo WhatsApp Chat → PDF para convertir chats .zip o .txt en PDF imprimible! 💬",
      invoice: () => "¡Abriendo Generador de Facturas y Recibos PDF (INR/USD e impuestos)! 🧾",
      notes: () => "¡Abriendo Texto → Notas Manuscritas en PDF sobre papel rayado o cuadriculado! ✍️",
      crop: () => "¡Abriendo Recortador Social y DP! 🖼️",
      convert: () => "¡Abriendo Convertidor de Formato de Foto! 🔄",
      editor: () => "¡Abriendo Editor de Miniaturas y Marcas! ✍️",
      qr: (isVid) => isVid
        ? "¡Abriendo QR Maker en modo Enlace de Video! 🎥 Pega tu enlace de Drive o YouTube."
        : "¡Abriendo Generador de QR sin conexión! 📱",
      bg: () => "El Eliminador de Fondo está en mejora y volverá en una futura actualización. 🛠️ ¡Prueba nuestras otras herramientas!",
      feedback: () => "¿Quieres sugerir una mejora o reportar un fallo? 😊 ¡Abriendo el buzón de sugerencias! 🚀",
      greeting: () => "¡Hola! 👋 ¿Todo bien? ¿Qué te gustaría editar o conversar hoy? 😊",
      confusion: () => "¡No te preocupes! Vamos paso a paso. 😊 Elige una de estas 3 opciones:",
      thanks: () => "¡Muchas gracias! 😊 ¿Cuándo vuelves? ¡Aquí estaré!",
      identity: () => "Soy TrimDock Assistant — ¡un asistente 100% sin conexión! 🔒 Sin servidores ni subidas: ejecuto 24 herramientas de Video, Foto, PDF y QR en tu dispositivo.",
      whatsNew: () => "Lo nuevo en TrimDock:\n• Privacidad/ID: EXIF Scrubber, Redactor PDF/KYC, Cuadrícula Carnet, ID Card PDF\n• Docs: WhatsApp Chat PDF, Factura/Recibo PDF, Notas PDF, Dark→Light PDF\n• Creadores/Media: Redimensionador por lotes, Embellecedor de capturas, Hoja de contactos de video, Divisor de carrusel, Página para colorear, QR Video/Wi-Fi/UPI\n¡Toca abajo para abrir! ✨",
      allTools: () => "TrimDock tiene 24 herramientas offline activas:\n• Video (7): Divisor, Corte de rango, Velocidad/Silencio/Audio, Fotogramas, Redimensionar/Rotar, Video→GIF, Hoja de contactos\n• Foto y PDF (16): Compresor KB, Convertidor, Recortador, Miniaturas, Imagen→PDF, Foto Carnet, Limpiador EXIF, Redactor KYC, Capturas, ID Card PDF, Dark→Light PDF, Colorear, Carrusel, WhatsApp→PDF, Facturas PDF, Notas Manuscritas PDF\n• Utilidades (1): Creador QR Offline",
      fallback: () => "Puedo ayudarte a comprimir fotos a KB, dividir/silenciar videos, unir PDFs o crear QR de video — ¡100% sin conexión! 😊",
      openFolderBtn: "Abrir carpeta y elegir archivo",
      shareBtn: "Compartir TrimDock",
      feedbackBtn: "Enviar comentarios",
      shareThanks: "¡Gracias por compartir TrimDock! 🙌",
      shareCopied: "¡Enlace de TrimDock copiado! Compártelo con amigos.",
      chipCompress: "Foto 50 KB",
      chipSplit: "Dividir video 30s",
      chipWhatsNew: "¿Qué hay de nuevo?",
      closings: [
        () => "Si te gustó TrimDock, ¡compártelo con tus amigos! 🙌",
        () => "¿Cuándo vuelves? 😊 ¡Aquí estaré!",
        () => "¿Tienes canal de YouTube o Instagram? Haz una reseña de TrimDock — ayuda a la gente y puede subir tus vistas! 🎬"
      ]
    }
  };

  function t() { return COPY[currentLang] || COPY.hinglish; }

  function speakText(text) {
    if (currentVoice === "off" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const clean = String(text || "").replace(/[\u{1F300}-\u{1FAFF}]/gu, "").trim();
      if (!clean) return;
      const utter = new SpeechSynthesisUtterance(clean);
      const langPrefixes = {
        en: ["en-in", "en-us", "en-gb", "en"],
        hinglish: ["hi-in", "en-in", "hi", "en"],
        hi: ["hi-in", "hi"],
        mr: ["mr-in", "hi-in", "mr", "hi"],
        es: ["es-es", "es-us", "es-mx", "es"]
      }[currentLang] || ["en"];
      utter.lang = langPrefixes[0];
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const femaleRe = /female|woman|lekha|heera|kalpana|samantha|victoria|monica|paulina|zira|swara|aria|jenny|neerja/i;
      const maleRe = /male|man|ravi|hemant|david|mark|alex|jorge|daniel|madhur|prabhat|guy/i;
      const genderRe = currentVoice === "female" ? femaleRe : maleRe;
      let picked = null;
      for (const pref of langPrefixes) {
        const langMatches = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(pref));
        picked = langMatches.find((v) => genderRe.test(v.name)) || langMatches[0];
        if (picked) break;
      }
      if (!picked && voices.length) {
        picked = voices.find((v) => genderRe.test(v.name)) || null;
      }
      if (picked) utter.voice = picked;
      utter.pitch = currentVoice === "female" ? 1.08 : 0.94;
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch (_e) {}
  }

  function addMessage(sender, text, options = {}) {
    if (!chatMsgs) return;
    const div = document.createElement("div");
    div.className = `td-msg ${sender}${options.closing ? " closing" : ""}`;
    div.textContent = text;
    if (options.actions && options.actions.length) {
      const row = document.createElement("div");
      row.className = "td-msg-actions";
      options.actions.forEach((act) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `td-msg-btn${act.primary ? " primary" : ""}`;
        btn.textContent = act.label;
        btn.addEventListener("click", act.onClick);
        row.append(btn);
      });
      div.append(row);
    }
    chatMsgs.append(div);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
    if (sender === "bot" && !options.silent) {
      lastBotText = text;
      speakText(text);
    }
  }

  function maybeShowClosing() {
    guideCount += 1;
    if (guideCount % 2 !== 1) return;
    const dict = t();
    const line = dict.closings[closingIdx % dict.closings.length]();
    closingIdx += 1;
    addMessage("bot", line, {
      closing: true,
      silent: true,
      actions: [
        { label: dict.shareBtn, primary: true, onClick: () => shareTrimDockApp((m) => addMessage("bot", m, { silent: true })) },
        { label: dict.feedbackBtn, onClick: () => openFeedbackModal("TrimDock Assistant") }
      ]
    });
  }

  function openToolById(toolId) {
    if (typeof window.openTrimDockTool === "function") {
      window.openTrimDockTool(toolId);
    } else {
      const btn = document.querySelector(`[data-tool="${toolId}"]`);
      if (btn) btn.click();
    }
  }

  function triggerFolderPicker(inputId) {
    const el = $(inputId);
    if (!el) return false;
    try {
      el.click();
      return true;
    } catch (_e) {
      return false;
    }
  }

  function preselectCompressKb(kb) {
    if (!kb) return;
    const target = $("compress-target");
    if (target) {
      target.value = String(kb);
      target.dispatchEvent(new Event("input", { bubbles: true }));
    }
    document.querySelectorAll(".kb-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.kb === String(kb));
    });
  }

  function preselectSplitterSec(sec) {
    if (!sec) return;
    const btn = document.querySelector(`#panel-splitter .preset[data-seconds="${sec}"]`);
    if (btn) btn.click();
  }

  function handleUserQuery(raw, fromDirectTap) {
    const q = String(raw || "").trim();
    if (!q) return;
    addMessage("user", q);
    const low = q.toLowerCase();
    const dict = t();

    // 1. Background remover
    if (/(background|\bbg\b|remove bg|eraser|backdrop)/i.test(low)) {
      addMessage("bot", dict.bg());
      return;
    }

    // 2. What's New / Latest Features (checked BEFORE feedback so "new feature" / "future" never opens modal)
    if (/(what'?s\s*new|new\s*feature|naya\s*kya|future|latest|update|naya\s*tool|new\s*tool|naye\s*feature|नया\s*क्या|नए\s*फीचर|नवीन\s*काय|novedades|lo\s*nuevo)/i.test(low)) {
      addMessage("bot", dict.whatsNew(), {
        actions: [
          { label: "EXIF Scrubber", primary: true, onClick: () => openToolById("exif") },
          { label: "WhatsApp PDF", onClick: () => openToolById("whatsapp") },
          { label: "Invoice PDF", onClick: () => openToolById("invoice") },
          { label: "Contact Sheet", onClick: () => openToolById("contactsheet") },
          { label: "Beautifier", onClick: () => openToolById("beautify") }
        ]
      });
      return;
    }

    // 2a. All Tools list (exact verified 24 active tools)
    if (/(all\s*tools|kya\s*kya\s*tools|tool\s*list|sabhi\s*tools|kitne\s*tools|list\s*tools|सभी\s*टूल|कितने\s*टूल|सर्व\s*टूल्स|todos\s*los\s*tools|lista\s*de\s*herramientas)/i.test(low)) {
      addMessage("bot", dict.allTools());
      return;
    }

    // 2b. Feedback / Suggestion (strict explicit intent words only)
    if (/(\b(feedback|suggest|suggestion|sujhav|review|rate|bug|report|problem|issue|complain)\b|change\s+app)/i.test(low)) {
      addMessage("bot", dict.feedback());
      openFeedbackModal("General App");
      maybeShowClosing();
      return;
    }

    // 3. QR Code / Video QR / Smart QR Pack
    if (/(\bqr\b|scan|upi qr|whatsapp qr|video qr|wifi qr|wi-fi qr|vcard|contact qr)/i.test(low)) {
      const isVid = /(video|drive|youtube|yt|reel link)/i.test(low);
      const isWifi = /(wifi|wi-fi)/i.test(low);
      const isVcard = /(vcard|contact)/i.test(low);
      const isUpi = /(upi)/i.test(low);
      openToolById("qr");
      const mode = $("qr-mode");
      if (mode) {
        if (isVid) mode.value = "video";
        else if (isWifi) mode.value = "wifi";
        else if (isVcard) mode.value = "vcard";
        else if (isUpi) mode.value = "upi";
        mode.dispatchEvent(new Event("change", { bubbles: true }));
      }
      addMessage("bot", dict.qr(isVid));
      maybeShowClosing();
      return;
    }

    // 3a0. Batch 4 Zero-Upload Utility Tools
    if (/(whatsapp.*pdf|chat.*pdf|_chat\.txt|chat zip|whatsapp export)/i.test(low)) {
      openToolById("whatsapp");
      guideWithFolder(dict.whatsapp(), "wa-file", fromDirectTap);
      return;
    }
    if (/(invoice|receipt|rent receipt|\bhra\b|billing|\bgst\b|bill pdf)/i.test(low)) {
      openToolById("invoice");
      addMessage("bot", dict.invoice());
      maybeShowClosing();
      return;
    }
    if (/(handwrit|notes pdf|notebook|ruled paper|assignment pdf|text to hand)/i.test(low)) {
      openToolById("notes");
      addMessage("bot", dict.notes());
      maybeShowClosing();
      return;
    }
    if (/(batch.*compress|bulk.*resiz|bulk.*compress|batch.*resiz|max width|webp batch)/i.test(low)) {
      openToolById("compress");
      guideWithFolder(dict.compress(null), "compress-file", fromDirectTap);
      return;
    }

    // 3a. Batch 3 Creative & Student Tools
    if (/(dark slide|ink.?saver|invert.*pdf|invert.*slide|light print|black.*white.*slide)/i.test(low)) {
      openToolById("darkslides");
      guideWithFolder(dict.darkslides(), "darkslides-file", fromDirectTap);
      return;
    }
    if (/(coloring|colouring|line art|sobel|outline|sketch.*page)/i.test(low)) {
      openToolById("coloring");
      guideWithFolder(dict.coloring(), "coloring-file", fromDirectTap);
      return;
    }
    if (/(carousel|seamless|swipe|insta.*split|panorama.*split)/i.test(low)) {
      openToolById("carousel");
      guideWithFolder(dict.carousel(), "carousel-file", fromDirectTap);
      return;
    }
    if (/(contact sheet|thumbnail grid|3x3|4x4|video grid)/i.test(low)) {
      openToolById("contactsheet");
      guideWithFolder(dict.contactsheet(), "contactsheet-file", fromDirectTap);
      return;
    }

    // 3b. Batch 2 Privacy & Document Tools
    if (/(exif|gps|metadata|privacy|scrub|risk score|location data)/i.test(low)) {
      openToolById("exif");
      guideWithFolder(dict.exif(), "exif-file", fromDirectTap);
      return;
    }
    if (/(redact|blackout|aadhaar|aadhar|\bpan\b|\bssn\b|kyc|hide text|censor|bank statement)/i.test(low) && !/(front|back|both)/i.test(low)) {
      openToolById("redact");
      guideWithFolder(dict.redact(), "redact-file", fromDirectTap);
      return;
    }
    if (/(id card|idcard|front.*back|back.*front|voter|driving license|both sides)/i.test(low)) {
      openToolById("idcard");
      guideWithFolder(dict.idcard(), "idcard-front-file", fromDirectTap);
      return;
    }
    if (/(beautify|beautifier|gradient|mockup|rounded|window dots)/i.test(low)) {
      openToolById("beautify");
      guideWithFolder(dict.beautify(), "beautify-file", fromDirectTap);
      return;
    }
    if (/(passport|visa|2x2|35x45|exam photo|name and date)/i.test(low)) {
      openToolById("passport");
      guideWithFolder(dict.passport(), "passport-file", fromDirectTap);
      return;
    }

    // 4. PDF
    if (/(pdf|merge|join|combine)/i.test(low)) {
      openToolById("pdf");
      guideWithFolder(dict.pdf(), "pdf-files", fromDirectTap);
      return;
    }

    // 5. Photo Compressor (KB)
    if (/(photo|image|pic|compress|\bkb\b|reduce|20|50|100|200)/i.test(low) && !/(passport|crop|convert|watermark|thumbnail)/i.test(low)) {
      const kbMatch = low.match(/\b(20|50|100|200|\d{2,4})\s*(kb)?\b/);
      const kb = kbMatch ? Math.min(2000, Math.max(5, Number(kbMatch[1]))) : null;
      openToolById("compress");
      if (kb) preselectCompressKb(kb);
      guideWithFolder(dict.compress(kb), "compress-file", fromDirectTap);
      return;
    }

    // 6. Specific Photo Tools
    if (/(passport)/i.test(low)) {
      openToolById("passport");
      guideWithFolder(dict.passport(), "passport-file", fromDirectTap);
      return;
    }
    if (/(crop|dp|9:16|16:9|4:5|1:1)/i.test(low)) {
      openToolById("crop");
      guideWithFolder(dict.crop(), "crop-file", fromDirectTap);
      return;
    }
    if (/(convert|jpg|png|webp)/i.test(low)) {
      openToolById("convert");
      guideWithFolder(dict.convert(), "convert-file", fromDirectTap);
      return;
    }
    if (/(watermark|thumbnail|text on photo)/i.test(low)) {
      openToolById("editor");
      guideWithFolder(dict.editor(), "editor-file", fromDirectTap);
      return;
    }

    // 7. Specific Video Tools before general Splitter
    if (/(custom|range|trim)/i.test(low)) {
      openToolById("trim");
      guideWithFolder(dict.trim(), "trim-file", fromDirectTap);
      return;
    }
    if (/(mute|speed|audio|sound|volume|voice|slow|fast)/i.test(low)) {
      openToolById("audio");
      guideWithFolder(dict.audio(), "audio-file", fromDirectTap);
      return;
    }
    if (/(frame|screenshot|snapshot|capture)/i.test(low)) {
      openToolById("frames");
      guideWithFolder(dict.frames(), "frame-file", fromDirectTap);
      return;
    }
    if (/(gif)/i.test(low)) {
      openToolById("gif");
      guideWithFolder(dict.gif(), "gif-file", fromDirectTap);
      return;
    }
    if (/(resize|rotate|flip)/i.test(low)) {
      openToolById("resize");
      guideWithFolder(dict.resize(), "resize-file", fromDirectTap);
      return;
    }

    // 8. Video Splitter
    if (/(video|split|cut|reel|status|shorts|15|30|60)/i.test(low)) {
      const secMatch = low.match(/\b(15|30|60)\s*s?\b/);
      const sec = secMatch ? secMatch[1] : null;
      openToolById("splitter");
      if (sec) preselectSplitterSec(sec);
      guideWithFolder(dict.splitter(sec), "file-input", fromDirectTap);
      return;
    }

    // 9. Natural Casual Chat Intents (Identity, Confusion, Thanks/Bye, Greeting)
    if (/(who\s+are\s+you|kaun\s+ho|kya\s+kar\s+sakt|what\s+can\s+you\s+do|tum\s+kaun|aap\s+kaun|कौन\s*हो|क्या\s*कर\s*सकते|कोण\s*आहेस|quien\s+eres|qué\s+puedes\s+hacer)/i.test(low)) {
      addMessage("bot", dict.identity());
      return;
    }

    if (/(samajh\s*nahi|confused|kya\s*bol|repeat|\bhelp\b|madad|samjha|समझ\s*नहीं|मदद|समजत\s*नाही|ayuda|no\s+entiendo)/i.test(low)) {
      addMessage("bot", dict.confusion(), {
        actions: [
          { label: dict.chipCompress, primary: true, onClick: () => handleUserQuery("Photo 50 KB", true) },
          { label: dict.chipSplit, onClick: () => handleUserQuery("Split video 30s", true) },
          { label: dict.chipWhatsNew, onClick: () => handleUserQuery("What's new", false) }
        ]
      });
      return;
    }

    if (/(\bthanks\b|thank\s*you|\bthx\b|\bty\b|shukriya|dhanyavad|\bbye\b|good\s*night|\btata\b|alvida|शुक्रिया|धन्यवाद|gracias|adiós|adios)/i.test(low)) {
      addMessage("bot", dict.thanks());
      return;
    }

    if (/(\bhi\b|\bhello\b|\bhey\b|namaste|namaskar|kaise\s*ho|kya\s*haal|\bbro\b|\bbhai\b|\bhola\b|नमस्ते|नमस्कार|कैसे\s*हो)/i.test(low)) {
      addMessage("bot", dict.greeting());
      return;
    }

    // 10. Fallback
    addMessage("bot", dict.fallback());
  }

  function guideWithFolder(toolLine, inputId, fromDirectTap) {
    const dict = t();
    const combined = `${toolLine}\n${dict.folder()}`;
    addMessage("bot", combined, {
      actions: [
        {
          label: dict.openFolderBtn,
          primary: true,
          onClick: () => {
            triggerFolderPicker(inputId);
          }
        }
      ]
    });
    if (fromDirectTap) {
      triggerFolderPicker(inputId);
    }
    maybeShowClosing();
  }

  function syncLangUI() {
    langPills.forEach((p) => p.classList.toggle("active", p.dataset.lang === currentLang));
  }
  function syncVoiceUI() {
    voicePills.forEach((p) => p.classList.toggle("active", p.dataset.voice === currentVoice));
  }

  function openChat() {
    if (!chatSheet) return;
    chatSheet.hidden = false;
    if (chatMsgs && chatMsgs.children.length === 0) {
      addMessage("bot", t().welcome(), { silent: true });
    }
    if (chatInput) window.setTimeout(() => chatInput.focus(), 60);
  }
  function closeChat() {
    if (!chatSheet) return;
    chatSheet.hidden = true;
    try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (_e) {}
  }

  if (chatFab) chatFab.addEventListener("click", openChat);
  if (chatClose) chatClose.addEventListener("click", closeChat);
  if (chatBackdrop) chatBackdrop.addEventListener("click", closeChat);

  langPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      currentLang = pill.dataset.lang || "hinglish";
      savePref("chat_lang", currentLang);
      syncLangUI();
      addMessage("bot", t().welcome());
    });
  });

  voicePills.forEach((pill) => {
    pill.addEventListener("click", () => {
      currentVoice = pill.dataset.voice || "off";
      savePref("chat_voice", currentVoice);
      syncVoiceUI();
      if (currentVoice === "off") {
        try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (_e) {}
      } else {
        speakText(lastBotText || t().welcome());
      }
    });
  });

  quickChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      handleUserQuery(chip.dataset.query || chip.textContent, true);
    });
  });

  if (chatForm) {
    chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = chatInput ? chatInput.value : "";
      if (!val.trim()) return;
      if (chatInput) chatInput.value = "";
      handleUserQuery(val, false);
    });
  }

  // Minimize chat sheet automatically when a user finishes picking a file in any tool
  document.addEventListener("change", (e) => {
    if (e.target && e.target.type === "file" && chatSheet && !chatSheet.hidden) {
      if (e.target.files && e.target.files.length > 0) {
        closeChat();
      }
    }
  });

  syncLangUI();
  syncVoiceUI();
})();
