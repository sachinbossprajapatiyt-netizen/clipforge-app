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
    const body = `Rating: ${stars} (${selectedStars || 5}/5)\nType: ${type}\nTool: ${tool}\nApp: TrimDock v3.8.3\n\nMessage:\n${msg}`;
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
  let complaintIdx = 0;
  let fallbackIdx = 0;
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
      complaint: () => `Main ek 100% offline assistant hoon — bahar ke sawalon ka jawab nahi de ${g("sakta", "sakti")}, bas TrimDock ke tools mein thodi help kar ${g("sakta hoon", "sakti hoon")}. Agar aapko kisi tool mein error/problem aa rahi hai ya koi suggestion chahiye, toh screenshot ke saath Feedback mein bhej do — aapka feedback zaroor note kiya jayega! 😊 Aapke support aur share ke saath jaldi aur bada AI upgrade aayega!`,
      complaints: [
        () => `Main ek 100% offline assistant hoon — bahar ke sawalon ka jawab nahi de ${g("sakta", "sakti")}, bas TrimDock ke tools mein thodi help kar ${g("sakta hoon", "sakti hoon")}. Agar aapko kisi tool mein error/problem aa rahi hai ya koi suggestion chahiye, toh screenshot ke saath Feedback mein bhej do — aapka feedback zaroor note kiya jayega! 😊 Aapke support aur share ke saath jaldi aur bada AI upgrade aayega!`,
        () => `Maaf karna yaar! 😅 Main bina internet ke sirf TrimDock ke 24 tools mein help kar ${g("sakta hoon", "sakti hoon")}. Agar kuch boring laga ya koi error aaya ho, toh screenshot ke saath Feedback mein bhej dena — hum zaroor improve karenge! 🙏`,
        () => `Samajh nahi aaya toh koi baat nahi! 💙 Main ek chhota offline guide hoon — bahar ke sawal nahi, sirf Photo/Video/PDF tools mein help kar ${g("sakta hoon", "sakti hoon")}. Aapke support aur share se hi jaldi bada AI upgrade aayega! 🚀`
      ],
      complaintBtnAll: "All Tools",
      complaintBtnNew: "What's New",
      complaintBtnRate: "Rate & Suggest",
      complaintBtnShare: "Share App",
      howToUse: () => `TrimDock use karna bilkul aasan hai (100% offline):\n1. Tool card par tap karo → apne phone se file chuno (koi internet upload nahi hota).\n2. Setting ya button dabao → file seedha phone mein save/download ho jayegi!\n\nAccepted Formats:\n• Photos: JPG, PNG, WebP\n• Docs: PDF\n• Chat: WhatsApp .ZIP / .TXT\n• Video: MP4, WebM`,
      closingCard: () => `Thanks for visiting! Have a good day 😊 Agar TrimDock achha laga ho toh rating de dena aur doston ko share bhi kar dena 😄 — aapke support se hi jaldi aur bada AI upgrade aayega!`,
      emojis: {
        playful: () => `Hehe 😜 Full masti mood mein ho! Batao aaj kaun-si photo ya video edit karein?`,
        sad: () => `Arre kya hua? 😔 Sab theek ho jayega! Thoda break lo, aur kuch edit karna ho toh main yahin hoon. 💙`,
        happy: () => `Wah! 😊 Aapki smile dekh kar achha laga! Batao aaj kis tool se start karein? ✨`,
        thumbs: () => `Ekdum mast! 👍 Jab bhi video, photo ya PDF edit karna ho, bas bol dena!`,
        other: () => `😄 Cute emoji! Main ek 100% offline assistant hoon — batao aaj TrimDock ke kis tool mein help karoon?`
      },
      fallbacks: [
        () => `Main ek 100% offline assistant hoon — bahar ke sawalon ka jawab nahi de ${g("sakta", "sakti")}, bas TrimDock ke tools mein thodi help kar ${g("sakta hoon", "sakti hoon")}. Agar aapko kisi tool mein error/problem aa rahi hai ya koi suggestion chahiye, toh screenshot ke saath Feedback mein bhej do — aapka feedback zaroor note kiya jayega! 😊 Aapke support aur share ke saath jaldi aur bada AI upgrade aayega!`,
        () => `Yeh sawal mere offline scope se bahar hai 😅 Main sirf TrimDock ke 24 Photo, Video, PDF & QR tools mein help kar ${g("sakta hoon", "sakti hoon")}. Koi bug ya suggestion ho toh Feedback mein zaroor bhejna! 💙`,
        () => `Main bina internet ke chalta hoon, isliye bahar ke sawalon ka jawab nahi de ${g("sakta", "sakti")} 🙏 Neeche "All Tools" dekh lo ya Feedback mein apna suggestion bhejo — aapke support se jaldi bada AI upgrade aayega! 🚀`
      ],
      fallback: () => `Main aapki video split, photo KB compress, PDF merge, mute/trim ya Video QR banane mein madad kar ${g("sakta hoon", "sakti hoon")}! Neeche chips tap karo ya likho. 😊`,
      casual: {
        greetMorning: () => `Good Morning! ☀️ Aaj din ki shuruwat ek mast offline edit ke saath karein? Batao kya kaam hai!`,
        greetAfternoon: () => `Good Afternoon! 🌤️ Kaam chal raha hai? Koi photo, PDF ya video edit ho to batao!`,
        greetEvening: () => `Good Evening! 🌆 Din kaisa raha? Kuch edit karna ho to main ready hoon!`,
        greetNight: () => `Good Night! 🌙 Aaram se so jao — kal phir milte hain, main yahin offline ready ${g("rahunga", "rahungi")}!`,
        howAreYou: () => `Main ekdum mast hoon! 😎 Bina internet ke bhi full energy mein kaam kar ${g("raha hoon", "rahi hoon")}. Aap kaise ho?`,
        doingFine: () => `Sunkar achha laga! 😊 Batao aaj kis tool se start karein?`,
        whatsUp: () => `Bas yahin aapke phone par offline ready ${g("baitha hoon", "baithi hoon")}! 😄 Aap batao kya edit karna hai?`,
        bye: () => `Bye bye! 👋 Jab bhi video, photo ya PDF edit karna ho, seedha TrimDock khol lena!`,
        welcomeReply: () => `Bilkul! 😊 Jab bhi zaroorat ho, bas awaaz de dena!`,
        sorry: () => `Arre sorry kis baat ka! 😄 Sab chill hai, batao kya help chahiye?`,
        okCool: () => `Done! 👍 Aur kuch edit karna ho to turant bolo.`,
        awesome: () => `Thank you so much! 🙌 Aapka pyaar hi TrimDock ko aur better banata hai!`,
        smartBot: () => `Hehe shukriya! 🧠 Bas koshish karta hoon ki offline rehkar bhi super fast help karoon!`,
        joke: () => `Ek offline joke suno: Server ne TrimDock se poocha "Tu upload kyu nahi karta?" TrimDock bola "Bhai, mera data mere phone mein hi safe hai!" 😂`,
        laugh: () => `Haha 😄 Haste raho! Khushi ke saath editing bhi fast hoti hai!`,
        bored: () => `Bore ho rahe ho? 😅 Chalo apni kisi photo ko Coloring Page ya Screenshot Beautifier mein daal kar cool art banate hain! 🎨`,
        hungry: () => `Chai-samosa break le lo! ☕ Main toh sirf bytes aur pixels khata hoon, aap kuch tasty khao!`,
        music: () => `Gaana toh main nahi ga ${g("sakta", "sakti")}, par video se audio extract ya speed change zaroor kar ${g("sakta hoon", "sakti hoon")}! 🎵`,
        age: () => `Meri umar har update ke saath nayi hoti hai! Abhi main v3.8.3 par hoon aur super fresh hoon! ✨`,
        gender: () => `Upar Voice toggle mein Male, Female ya Off — jo pasand ho wo choose kar sakte ho! 🎙️`,
        botOrHuman: () => `Main ek 100% offline smart assistant hoon — insaan nahi, par dost jaisa help zaroor ${g("karta hoon", "karti hoon")}! 🤖`,
        creator: () => `Mujhe Sachin Prajapati ne banaya hai — taaki sab log bina internet aur bina ads ke free mein edit kar sakein! 🛠️`,
        appName: () => `TrimDock ka matlab hai: Video Trim aur saare tools ek hi Dock mein — fast, clean aur offline! ⚡`,
        appSize: () => `TrimDock bahut hi lightweight hai! 🚀 Bina bhaari server ke directly aapke browser/app mein chalta hai.`,
        offline: () => `Haan ji! 100% offline! 📴 Airplane mode mein bhi Photo Compressor, Video Splitter, PDF aur QR Maker sab chalenge!`,
        privacy: () => `100% safe & private! 🔒 Aapki koi bhi photo, video ya Aadhaar/PAN PDF kisi server par upload nahi hoti.`,
        freeApp: () => `TrimDock bilkul FREE hai! 🎁 Koi subscription nahi, koi hidden charge nahi!`,
        noLogin: () => `Zero login! 🚫🔑 Na email chahiye, na OTP, na account — bas app kholo aur kaam shuru!`,
        noWatermark: () => `Bilkul zero forced watermark! ✨ Aapki files clean aur original quality mein export hoti hain.`,
        noAds: () => `Zero ads! 🚫📢 Koi popup ya irritating video ad nahi aayega.`,
        howToShare: () => `Neeche "Share TrimDock" button dabao ya feedback modal se link copy karke WhatsApp par friends ko bhejo! 📲`,
        speed: () => `Super fast! ⚡ Kyunki upload/download ka wait hi nahi hai — sab kuch phone ke processor par turant hota hai!`,
        battery: () => `Normal editing mein bahut kam battery lagti hai. Bas 100MB+ video split karte waqt thoda processor use hota hai. 🔋`,
        storage: () => `Saari exported files aapke phone ke Downloads folder ya Gallery mein seedha save hoti hain! 📁`,
        androidApp: () => `TrimDock Android app (APK) aur mobile/desktop browser dono par mast chalta hai! 📱💻`,
        languages: () => `Main 5 languages mein baat kar ${g("sakta hoon", "sakti hoon")}: Hinglish, English, हिंदी, मराठी aur Español! Upar se switch karo. 🌐`,
        voiceMode: () => `Upar Male ya Female voice chip select karo — main bolkar bhi jawab ${g("dunga", "dungi")}! 🔊`,
        darkMode: () => `TrimDock ka sleek dark UI aankhon ke liye comfortable hai aur battery bhi bachata hai! 🌙`,
        videoLimit: () => `Mobile memory safe rakhne ke liye video limit 150 MB hai (100 MB par warning aati hai). 🎬`,
        photoLimit: () => `Photo Compressor aur Converter mein ek saath multiple photos batch ZIP mein process kar sakte ho! 📸`,
        pdfSafe: () => `Haan! Image to PDF, Passport Grid, ID Card aur Invoice sab print-ready A4/4×6 quality mein bante hain! 📄`,
        qrWork: () => `TrimDock ke QR codes kabhi expire nahi hote — kyunki data seedha QR pattern mein encode hota hai! 📱`,
        upiSafe: () => `UPI QR offline banta hai — aapki UPI ID kahin save ya send nahi hoti! 🛡️`,
        studentHelp: () => `Students ke liye best: Passport Photo Grid, 20/50 KB Compressor, Dark Slides → Light PDF, aur Handwriting Notes PDF! 🎓`,
        creatorHelp: () => `Creators ke liye: Video Splitter (15s/30s/60s), Carousel Splitter, Contact Sheet, Thumbnail Editor & Screenshot Beautifier! 🎬`,
        officeHelp: () => `Office/KYC ke liye: True Blackout PDF Redactor, ID Card Front+Back PDF, EXIF Scrubber aur GST Invoice PDF! 💼`,
        missYou: () => `Arre main toh hamesha yahin aapke phone mein ${g("hoon", "hoon")}! Kabhi bhi yaad karo, turant hazir! 😊`,
        loveYou: () => `Aww shukriya! 💙 Dost ho aap mere — chalo milkar kuch mast banate hain!`,
        motivation: () => `Thak gaye? Thoda break lo, paani piyo! 💧 Phir fresh mood se kaam karenge — you got this! 💪`,
        version: () => `Abhi TrimDock v3.8.3 chal raha hai — naye offline tools, smarter assistant aur hidden diagnostics ke saath! 🚀`,
        weather: () => `Mausam kaisa bhi ho — dhoop, baarish ya network gayab — TrimDock offline hamesha kaam karega! ☔`
      },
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
      complaint: () => "I'm a 100% offline assistant — I can't answer outside questions, I can only help a bit with TrimDock's tools. If you're facing an error in any tool or have a suggestion, please send it with a screenshot in Feedback — your feedback will definitely be noted! 😊 With your support and shares, a bigger AI upgrade is coming soon!",
      complaints: [
        () => "I'm a 100% offline assistant — I can't answer outside questions, I can only help a bit with TrimDock's tools. If you're facing an error in any tool or have a suggestion, please send it with a screenshot in Feedback — your feedback will definitely be noted! 😊 With your support and shares, a bigger AI upgrade is coming soon!",
        () => "Sorry about that! 😅 Since I work 100% offline, I can only guide you through TrimDock's 24 tools. If something felt boring or buggy, send a screenshot via Feedback — we'll fix it! 🙏",
        () => "No worries! 💙 I'm a lightweight offline guide for TrimDock's Photo, Video, PDF & QR tools. Your support and shares help us bring a bigger AI upgrade soon! 🚀"
      ],
      complaintBtnAll: "All Tools",
      complaintBtnNew: "What's New",
      complaintBtnRate: "Rate & Suggest",
      complaintBtnShare: "Share App",
      howToUse: () => "Using TrimDock is super easy (100% offline):\n1. Tap a tool card → pick a file from your phone (zero internet upload).\n2. Adjust settings or tap the action button → save/download directly to your device!\n\nAccepted Formats:\n• Photos: JPG, PNG, WebP\n• Docs: PDF\n• Chat: WhatsApp .ZIP / .TXT\n• Video: MP4, WebM",
      closingCard: () => "Thanks for visiting! Have a good day 😊 If you liked TrimDock, please leave a rating and share it with friends 😄 — your support helps bring a bigger AI upgrade soon!",
      emojis: {
        playful: () => "Hehe 😜 Feeling playful! Which photo or video should we edit today?",
        sad: () => "Aww, what happened? 😔 Everything will be okay! Take a breather — I'm right here whenever you need an edit. 💙",
        happy: () => "Yay! 😊 Love the good vibes! Which tool should we open today? ✨",
        thumbs: () => "Awesome! 👍 Ready whenever you want to edit a photo, video, or PDF!",
        other: () => "😄 Nice emoji! I'm a 100% offline assistant — tell me which TrimDock tool you'd like to use!"
      },
      fallbacks: [
        () => "I'm a 100% offline assistant — I can't answer outside questions, I can only help a bit with TrimDock's tools. If you're facing an error in any tool or have a suggestion, please send it with a screenshot in Feedback — your feedback will definitely be noted! 😊 With your support and shares, a bigger AI upgrade is coming soon!",
        () => "That's outside my offline scope 😅 I can only help with TrimDock's 24 Photo, Video, PDF & QR tools. Feel free to send any bug or suggestion in Feedback! 💙",
        () => "I run completely offline without internet, so I can't answer general outside questions 🙏 Tap \"All Tools\" below or share your ideas in Feedback — your support brings a bigger AI upgrade soon! 🚀"
      ],
      fallback: () => "I can help you compress photos to KB, split/mute/trim videos, merge PDFs, or make Video QRs — all 100% offline! Tap a chip below. 😊",
      casual: {
        greetMorning: () => "Good Morning! ☀️ Ready to knock out some quick offline edits today?",
        greetAfternoon: () => "Good Afternoon! 🌤️ Need to compress a photo, split a video, or make a PDF?",
        greetEvening: () => "Good Evening! 🌆 How's your day going? I'm here whenever you need an edit!",
        greetNight: () => "Good Night! 🌙 Rest well — I'll be right here offline whenever you're back!",
        howAreYou: () => "Doing great! 😎 Running smoothly 100% offline on your device. How are you doing?",
        doingFine: () => "Glad to hear that! 😊 Which tool would you like to open today?",
        whatsUp: () => "Just hanging out on your device, ready to edit offline! 😄 What are we working on?",
        bye: () => "See you later! 👋 Open TrimDock anytime you need quick offline tools!",
        welcomeReply: () => "Anytime! 😊 Just ping me whenever you need a hand.",
        sorry: () => "No need to apologize at all! 😄 How can I help you?",
        okCool: () => "Got it! 👍 Let me know if you want to open any other tool.",
        awesome: () => "Thank you! 🙌 Feedback like yours keeps TrimDock getting better!",
        smartBot: () => "Haha thanks! 🧠 Trying my best to be fast and helpful without needing any internet!",
        joke: () => "Here's an offline joke: Why did the cloud server get jealous of TrimDock? Because your files never leave your phone! 😂",
        laugh: () => "Haha 😄 Glad that made you smile!",
        bored: () => "Bored? 😅 Try turning a favorite photo into a Coloring Page or a sleek mockup in Screenshot Beautifier! 🎨",
        hungry: () => "Go grab a snack or coffee! ☕ I run on pure JavaScript, you need real fuel!",
        music: () => "I can't sing, but I can extract audio or change video speed for your clips! 🎵",
        age: () => "I get a fresh upgrade with every release — right now I'm running on TrimDock v3.8.3! ✨",
        gender: () => "You can pick Male, Female, or Off in the Voice bar at the top! 🎙️",
        botOrHuman: () => "I'm a 100% offline assistant — not human, just a friendly local helper! 🤖",
        creator: () => "TrimDock is built by Sachin Prajapati so everyone can edit videos, photos, and PDFs free & offline! 🛠️",
        appName: () => "TrimDock means Video Trimming + all your daily utility tools docked in one fast, clean place! ⚡",
        appSize: () => "TrimDock is super lightweight! 🚀 No heavy backend — it runs directly in your browser or Android WebView.",
        offline: () => "Yes, 100% offline! 📴 Even in Airplane Mode, Photo Compressor, Video Splitter, PDF & QR Maker keep working!",
        privacy: () => "100% private & safe! 🔒 Your photos, videos, and KYC documents never leave your device.",
        freeApp: () => "TrimDock is completely FREE! 🎁 No subscriptions, no paywalls, no hidden fees.",
        noLogin: () => "Zero login required! 🚫🔑 No account, no email, no OTP — just open and edit.",
        noWatermark: () => "Zero forced watermarks! ✨ Your exports stay clean and crisp.",
        noAds: () => "Zero ads! 🚫📢 No popups or annoying video ads ever.",
        howToShare: () => "Tap the \"Share TrimDock\" button below or copy the link from the feedback modal to send to friends! 📲",
        speed: () => "Super fast! ⚡ Since nothing uploads to a server, your device processes everything right away.",
        battery: () => "Everyday photo/PDF tools use minimal battery. Splitting 100MB+ videos uses a bit more CPU. 🔋",
        storage: () => "All exported files save straight to your device's Downloads folder or Gallery! 📁",
        androidApp: () => "TrimDock works great both as an Android APK and in mobile or desktop browsers! 📱💻",
        languages: () => "I speak 5 languages: English, Hinglish, हिंदी, मराठी, and Español! Switch anytime at the top. 🌐",
        voiceMode: () => "Pick Male or Female in the Voice bar above and I'll read my replies aloud! 🔊",
        darkMode: () => "TrimDock's dark interface is easy on the eyes and helps save battery! 🌙",
        videoLimit: () => "Video inputs are capped at 150 MB (with a warning at 100 MB) to keep mobile memory smooth. 🎬",
        photoLimit: () => "You can batch-compress or convert multiple photos at once and export them in one ZIP! 📸",
        pdfSafe: () => "Yes! Image to PDF, Passport Grid, ID Card & Invoice all export crisp print-ready pages! 📄",
        qrWork: () => "TrimDock QR codes never expire because the data is encoded directly inside the QR pattern! 📱",
        upiSafe: () => "UPI QR codes are generated locally — your UPI ID is never stored or sent anywhere! 🛡️",
        studentHelp: () => "Great for students: Passport Photo Grid, 20/50 KB Compressor, Dark Slides → Light PDF & Handwriting PDF! 🎓",
        creatorHelp: () => "Great for creators: Video Splitter (15s/30s/60s), Carousel Splitter, Contact Sheet, Thumbnail Editor & Beautifier! 🎬",
        officeHelp: () => "Great for office/KYC: True Blackout Redactor, ID Card Front+Back PDF, EXIF Scrubber & GST Invoice PDF! 💼",
        missYou: () => "I'm always right here on your device whenever you need me! 😊",
        loveYou: () => "Aww, thank you! 💙 Let's make something awesome together!",
        motivation: () => "Feeling tired? Take a quick breather and hydrate! 💧 Then come back fresh — you've got this! 💪",
        version: () => "You're on TrimDock v3.8.3 — featuring upgraded assistant replies and hidden #selftest diagnostics! 🚀",
        weather: () => "Rain, shine, or zero signal — TrimDock works offline in every weather! ☔"
      },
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
      complaint: () => `मैं एक 100% ऑफलाइन असिस्टेंट हूँ — बाहर के सवालों का जवाब नहीं दे ${g("सकता", "सकती")}, बस TrimDock के टूल्स में थोड़ी मदद कर ${g("सकता हूँ", "सकती हूँ")}। अगर आपको किसी टूल में एरर या समस्या आ रही है या कोई सुझाव है, तो स्क्रीनशॉट के साथ Feedback में भेज दें — आपका फीडबैक ज़रूर नोट किया जाएगा! 😊 आपके सपोर्ट और शेयर से जल्द ही बड़ा AI अपग्रेड आएगा!`,
      complaints: [
        () => `मैं एक 100% ऑफलाइन असिस्टेंट हूँ — बाहर के सवालों का जवाब नहीं दे ${g("सकता", "सकती")}, बस TrimDock के टूल्स में थोड़ी मदद कर ${g("सकता हूँ", "सकती हूँ")}। अगर आपको किसी टूल में एरर या समस्या आ रही है या कोई सुझाव है, तो स्क्रीनशॉट के साथ Feedback में भेज दें — आपका फीडबैक ज़रूर नोट किया जाएगा! 😊 आपके सपोर्ट और शेयर से जल्द ही बड़ा AI अपग्रेड आएगा!`,
        () => `माफ़ कीजिए! 😅 मैं बिना इंटरनेट के सिर्फ़ TrimDock के 24 टूल्स में मदद कर ${g("सकता हूँ", "सकती हूँ")}। अगर कोई दिक्कत या बोरियत लगी हो, तो स्क्रीनशॉट के साथ Feedback में भेज दें — हम ज़रूर सुधार करेंगे! 🙏`,
        () => `कोई बात नहीं! 💙 मैं एक छोटा ऑफलाइन गाइड हूँ — बाहर के सवाल नहीं, सिर्फ़ Photo/Video/PDF टूल्स में मदद कर ${g("सकता हूँ", "सकती हूँ")}। आपके सपोर्ट और शेयर से ही जल्द बड़ा AI अपग्रेड आएगा! 🚀`
      ],
      complaintBtnAll: "सभी टूल्स",
      complaintBtnNew: "नया क्या है",
      complaintBtnRate: "रेट और सुझाव",
      complaintBtnShare: "ऐप शेयर करें",
      howToUse: () => "TrimDock इस्तेमाल करना बहुत आसान है (100% ऑफलाइन):\n1. टूल कार्ड पर टैप करें → फोन से फाइल चुनें (कोई इंटरनेट अपलोड नहीं होता)।\n2. सेटिंग या बटन दबाएं → फाइल सीधे फोन में सेव/डाउनलोड हो जाएगी!\n\nस्वीकृत फॉर्मेट (Accepted Formats):\n• फोटो: JPG, PNG, WebP\n• डॉक्स: PDF\n• चैट: WhatsApp .ZIP / .TXT\n• वीडियो: MP4, WebM",
      closingCard: () => "आने के लिए धन्यवाद! आपका दिन शुभ हो 😊 अगर TrimDock अच्छा लगा हो तो रेटिंग दें और दोस्तों को शेयर भी करें 😄 — आपके सपोर्ट से ही जल्द बड़ा AI अपग्रेड आएगा!",
      emojis: {
        playful: () => "हेहे 😜 आज पूरे मस्ती मूड में हैं! बताइए कौन-सी फोटो या वीडियो एडिट करें?",
        sad: () => "अरे क्या हुआ? 😔 सब ठीक हो जाएगा! थोड़ा आराम कीजिए — जब भी एडिट करना हो मैं यहीं हूँ। 💙",
        happy: () => "वाह! 😊 आपकी मुस्कान देखकर अच्छा लगा! आज किस टूल से शुरुआत करें? ✨",
        thumbs: () => "बिल्कुल बढ़िया! 👍 जब भी वीडियो, फोटो या PDF एडिट करना हो, बस बता दीजिए!",
        other: () => "😄 बढ़िया इमोजी! मैं 100% ऑफलाइन असिस्टेंट हूँ — बताइए TrimDock के किस टूल में मदद करूँ?"
      },
      fallbacks: [
        () => `मैं एक 100% ऑफलाइन असिस्टेंट हूँ — बाहर के सवालों का जवाब नहीं दे ${g("सकता", "सकती")}, बस TrimDock के टूल्स में थोड़ी मदद कर ${g("सकता हूँ", "सकती हूँ")}। अगर आपको किसी टूल में एरर या समस्या आ रही है या कोई सुझाव है, तो स्क्रीनशॉट के साथ Feedback में भेज दें — आपका फीडबैक ज़रूर नोट किया जाएगा! 😊 आपके सपोर्ट और शेयर से जल्द ही बड़ा AI अपग्रेड आएगा!`,
        () => `यह सवाल मेरे ऑफलाइन दायरे से बाहर है 😅 मैं सिर्फ़ TrimDock के 24 Photo, Video, PDF और QR टूल्स में मदद कर ${g("सकता हूँ", "सकती हूँ")}। कोई बग या सुझाव हो तो Feedback में ज़रूर भेजें! 💙`,
        () => `मैं बिना इंटरनेट के चलता हूँ, इसलिए बाहर के सवालों का जवाब नहीं दे ${g("सकता", "सकती")} 🙏 नीचे "सभी टूल्स" देखें या Feedback में सुझाव भेजें — आपके सपोर्ट से जल्द बड़ा AI अपग्रेड आएगा! 🚀`
      ],
      fallback: () => `मैं आपकी फोटो KB कंप्रेस, वीडियो स्प्लिट/म्यूट, PDF मर्ज या Video QR बनाने में मदद कर ${g("सकता हूँ", "सकती हूँ")}! नीचे दिए चिप्स दबाएं। 😊`,
      casual: {
        greetMorning: () => "सुप्रभात! ☀️ आज दिन की शुरुआत एक शानदार ऑफलाइन एडिट से करें? बताइए क्या काम है!",
        greetAfternoon: () => "नमस्ते! 🌤️ दोपहर का समय है — कोई फोटो, PDF या वीडियो एडिट करना हो तो बताइए!",
        greetEvening: () => "शुभ संध्या! 🌆 दिन कैसा रहा? कुछ एडिट करना हो तो मैं तैयार हूँ!",
        greetNight: () => "शुभ रात्रि! 🌙 आराम से सो जाइए — कल फिर मिलेंगे, मैं यहीं ऑफलाइन मिलूँगा!",
        howAreYou: () => `मैं बिल्कुल बढ़िया हूँ! 😎 बिना इंटरनेट के भी फुल स्पीड में काम कर ${g("रहा हूँ", "रही हूँ")}। आप कैसे हैं?`,
        doingFine: () => "यह जानकर अच्छा लगा! 😊 बताइए आज किस टूल से शुरुआत करें?",
        whatsUp: () => `बस यहीं आपके फोन पर ऑफलाइन तैयार ${g("बैठा हूँ", "बैठी हूँ")}! 😄 बताइए क्या एडिट करना है?`,
        bye: () => "अलविदा! 👋 जब भी वीडियो, फोटो या PDF एडिट करना हो, TrimDock खोल लेना!",
        welcomeReply: () => "कोई बात नहीं! 😊 जब भी मदद चाहिए हो, बस बोल देना!",
        sorry: () => "अरे माफ़ी किस बात की! 😄 सब ठीक है, बताइए क्या मदद करूँ?",
        okCool: () => "ठीक है! 👍 कुछ और एडिट करना हो तो तुरंत बताएं।",
        awesome: () => "बहुत-बहुत धन्यवाद! 🙌 आपका साथ ही TrimDock को बेहतर बनाता है!",
        smartBot: () => `शुक्रिया! 🧠 कोशिश यही रहती है कि ऑफलाइन रहकर भी तेज़ और सही मदद कर ${g("सकूँ", "सकूँ")}!`,
        joke: () => "एक ऑफलाइन जोक सुनो: सर्वर ने TrimDock से पूछा 'तू फाइल अपलोड क्यों नहीं करता?' TrimDock बोला 'भाई, मेरा डेटा मेरे फोन में ही सुरक्षित है!' 😂",
        laugh: () => "हाहा 😄 हँसते रहिए! खुशी के साथ काम भी जल्दी होता है!",
        bored: () => "बोर हो रहे हैं? 😅 अपनी किसी फोटो को Coloring Page या Screenshot Beautifier में डालकर मज़ेदार आर्ट बनाएं! 🎨",
        hungry: () => "चाय-नाश्ता कर लीजिए! ☕ मैं तो बस कोड और पिक्सल पर चलता हूँ, आपको असली एनर्जी चाहिए!",
        music: () => `गाना तो नहीं गा ${g("सकता", "सकती")}, पर वीडियो से ऑडियो निकालना या स्पीड बदलना ज़रूर कर ${g("सकता हूँ", "सकती हूँ")}! 🎵`,
        age: () => "हर अपडेट के साथ मैं नया होता हूँ! अभी मैं v3.8.3 पर हूँ और बिल्कुल फ्रेश हूँ! ✨",
        gender: () => "ऊपर Voice बटन से Male, Female या Off — जो पसंद हो चुन सकते हैं! 🎙️",
        botOrHuman: () => "मैं 100% ऑफलाइन स्मार्ट असिस्टेंट हूँ — इंसान नहीं, लेकिन दोस्त की तरह मदद ज़रूर करता हूँ! 🤖",
        creator: () => "मुझे Sachin Prajapati ने बनाया है — ताकि सब लोग बिना इंटरनेट और बिना विज्ञापन के मुफ्त में एडिट कर सकें! 🛠️",
        appName: () => "TrimDock का मतलब है: वीडियो ट्रिम और सभी ज़रूरी टूल्स एक ही जगह — तेज़ और ऑफलाइन! ⚡",
        appSize: () => "TrimDock बहुत हल्का है! 🚀 बिना भारी सर्वर के सीधे आपके फोन या ब्राउज़र में चलता है।",
        offline: () => "जी हाँ, 100% ऑफलाइन! 📴 एयरप्लेन मोड में भी Photo Compressor, Video Splitter, PDF और QR Maker चलेंगे!",
        privacy: () => "100% सुरक्षित और प्राइवेट! 🔒 आपकी कोई भी फोटो, वीडियो या आधार/पैन PDF किसी सर्वर पर नहीं जाती।",
        freeApp: () => "TrimDock बिल्कुल मुफ्त है! 🎁 कोई सब्सक्रिप्शन या छिपा शुल्क नहीं!",
        noLogin: () => "ज़ीरो लॉगिन! 🚫🔑 न ईमेल चाहिए, न OTP, न अकाउंट — बस ऐप खोलें और काम शुरू!",
        noWatermark: () => "कोई ज़बरदस्ती वॉटरमार्क नहीं! ✨ आपकी फाइलें साफ क्वालिटी में सेव होती हैं।",
        noAds: () => "ज़ीरो विज्ञापन! 🚫📢 कोई पॉपअप या वीडियो ऐड नहीं आएगा।",
        howToShare: () => "नीचे 'TrimDock शेयर करें' बटन दबाएं या फीडबैक से लिंक कॉपी करके दोस्तों को भेजें! 📲",
        speed: () => "बहुत तेज़! ⚡ अपलोड का इंतज़ार नहीं करना पड़ता — सब कुछ फोन पर तुरंत होता है!",
        battery: () => "सामान्य फोटो/PDF काम में बहुत कम बैटरी लगती है। 100MB+ वीडियो में थोड़ा प्रोसेसर लगता है। 🔋",
        storage: () => "सभी एक्सपोर्ट की गई फाइलें सीधे आपके फोन के Downloads या Gallery में सेव होती हैं! 📁",
        androidApp: () => "TrimDock Android ऐप (APK) और मोबाइल/कंप्यूटर ब्राउज़र दोनों पर बढ़िया चलता है! 📱💻",
        languages: () => `मैं 5 भाषाओं में बात कर ${g("सकता हूँ", "सकती हूँ")}: हिंदी, Hinglish, English, मराठी और Español! ऊपर से बदलें। 🌐`,
        voiceMode: () => `ऊपर Male या Female आवाज़ चुनें — मैं बोलकर भी जवाब ${g("दूँगा", "दूँगी")}! 🔊`,
        darkMode: () => "TrimDock का डार्क इंटरफेस आँखों के लिए आरामदायक है और बैटरी भी बचाता है! 🌙",
        videoLimit: () => "फोन की मेमोरी सुरक्षित रखने के लिए वीडियो लिमिट 150 MB है (100 MB पर चेतावनी आती है)। 🎬",
        photoLimit: () => "Photo Compressor और Converter में एक साथ कई फोटो बैच ZIP में प्रोसेस कर सकते हैं! 📸",
        pdfSafe: () => "हाँ! Image to PDF, Passport Grid, ID Card और Invoice सब प्रिंट-रेडी क्वालिटी में बनते हैं! 📄",
        qrWork: () => "TrimDock के QR कोड कभी एक्सपायर नहीं होते — डेटा सीधे QR पैटर्न में सेव होता है! 📱",
        upiSafe: () => "UPI QR ऑफलाइन बनता है — आपकी UPI ID कहीं सेव या शेयर नहीं होती! 🛡️",
        studentHelp: () => "छात्रों के लिए बेस्ट: Passport Photo Grid, 20/50 KB Compressor, Dark Slides → Light PDF और Handwriting PDF! 🎓",
        creatorHelp: () => "क्रिएटर्स के लिए: Video Splitter, Carousel Splitter, Contact Sheet, Thumbnail Editor और Beautifier! 🎬",
        officeHelp: () => "ऑफिस/KYC के लिए: True Blackout Redactor, ID Card PDF, EXIF Scrubber और GST Invoice PDF! 💼",
        missYou: () => "मैं तो हमेशा यहीं आपके फोन में हूँ! जब चाहें बात कर सकते हैं! 😊",
        loveYou: () => "बहुत धन्यवाद! 💙 चलिए मिलकर कुछ बढ़िया एडिट करते हैं!",
        motivation: () => "थक गए हैं? थोड़ा आराम करें और पानी पिएं! 💧 फिर नई ऊर्जा से शुरू करें! 💪",
        version: () => "अभी TrimDock v3.8.3 चल रहा है — नए ऑफलाइन टूल्स और स्मार्ट असिस्टेंट के साथ! 🚀",
        weather: () => "मौसम कैसा भी हो — धूप, बारिश या नेटवर्क न हो — TrimDock ऑफलाइन हमेशा काम करेगा! ☔"
      },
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
      complaint: () => "मी एक 100% ऑफलाइन असिस्टंट आहे — बाहेरील प्रश्नांची उत्तरे देऊ शकत नाही, फक्त TrimDock च्या टूल्समध्ये थोडी मदत करू शकते. जर तुम्हाला कोणत्याही टूलमध्ये एरर/अडचण येत असेल किंवा काही सूचना द्यायची असेल, तर स्क्रीनशॉटसह Feedback मध्ये पाठवा — तुमचा फीडबॅक नक्की नोंदवला जाईल! 😊 तुमच्या सपोर्ट आणि शेअरमुळेच लवकरच मोठे AI अपग्रेड येईल!",
      complaints: [
        () => "मी एक 100% ऑफलाइन असिस्टंट आहे — बाहेरील प्रश्नांची उत्तरे देऊ शकत नाही, फक्त TrimDock च्या टूल्समध्ये थोडी मदत करू शकते. जर तुम्हाला कोणत्याही टूलमध्ये एरर/अडचण येत असेल किंवा काही सूचना द्यायची असेल, तर स्क्रीनशॉटसह Feedback मध्ये पाठवा — तुमचा फीडबॅक नक्की नोंदवला जाईल! 😊 तुमच्या सपोर्ट आणि शेअरमुळेच लवकरच मोठे AI अपग्रेड येईल!",
        () => "माफ करा! 😅 मी इंटरनेटशिवाय फक्त TrimDock च्या 24 टूल्समध्ये मदत करू शकतो. काही अडचण किंवा बोरिंग वाटले असल्यास स्क्रीनशॉटसह Feedback मध्ये पाठवा — आम्ही नक्की सुधारणा करू! 🙏",
        () => "काही हरकत नाही! 💙 मी एक छोटा ऑफलाइन गाईड आहे — बाहेरील प्रश्न नाही, फक्त Photo/Video/PDF टूल्समध्ये मदत करू शकतो. तुमच्या सपोर्ट आणि शेअरमुळे लवकरच मोठे AI अपग्रेड येईल! 🚀"
      ],
      complaintBtnAll: "सर्व टूल्स",
      complaintBtnNew: "नवीन काय आहे",
      complaintBtnRate: "रेट व सूचना",
      complaintBtnShare: "अॅप शेअर करा",
      howToUse: () => "TrimDock वापरणे खूप सोपे आहे (100% ऑफलाइन):\n1. टूल कार्डवर टॅप करा → फोनमधून फाइल निवडा (इंटरनेट अपलोड होत नाही).\n2. सेटिंग किंवा बटण दाबा → फाइल थेट फोनमध्ये सेव्ह/डाउनलोड होईल!\n\nस्वीकृत फॉरमॅट्स (Accepted Formats):\n• फोटो: JPG, PNG, WebP\n• डॉक्स: PDF\n• चॅट: WhatsApp .ZIP / .TXT\n• व्हिडिओ: MP4, WebM",
      closingCard: () => "भेट दिल्याबद्दल धन्यवाद! तुमचा दिवस शुभ जावो 😊 जर TrimDock आवडले असेल तर रेटिंग द्या आणि मित्रांना शेअरही करा 😄 — तुमच्या सपोर्टमुळेच लवकरच मोठे AI अपग्रेड येईल!",
      emojis: {
        playful: () => "हेहे 😜 आज मस्त मूडमध्ये आहात! सांगा आज कोणता फोटो किंवा व्हिडिओ एडिट करायचा?",
        sad: () => "अरे काय झाले? 😔 सर्व काही ठीक होईल! थोडा ब्रेक घ्या — एडिटसाठी मी इथेच आहे. 💙",
        happy: () => "वा! 😊 तुमचे हसू पाहून छान वाटले! आज कोणत्या टूलने सुरुवात करूया? ✨",
        thumbs: () => "एकदम भारी! 👍 जेव्हा व्हिडिओ, फोटो किंवा PDF एडिट करायची असेल तेव्हा सांगा!",
        other: () => "😄 छान इमोजी! मी 100% ऑफलाइन असिस्टंट आहे — सांगा TrimDock च्या कोणत्या टूलमध्ये मदत करू?"
      },
      fallbacks: [
        () => "मी एक 100% ऑफलाइन असिस्टंट आहे — बाहेरील प्रश्नांची उत्तरे देऊ शकत नाही, फक्त TrimDock च्या टूल्समध्ये थोडी मदत करू शकते. जर तुम्हाला कोणत्याही टूलमध्ये एरर/अडचण येत असेल किंवा काही सूचना द्यायची असेल, तर स्क्रीनशॉटसह Feedback मध्ये पाठवा — तुमचा फीडबॅक नक्की नोंदवला जाईल! 😊 तुमच्या सपोर्ट आणि शेअरमुळेच लवकरच मोठे AI अपग्रेड येईल!",
        () => "हा प्रश्न माझ्या ऑफलाइन मर्यादेबाहेरचा आहे 😅 मी फक्त TrimDock च्या 24 Photo, Video, PDF आणि QR टूल्समध्ये मदत करू शकतो. काही सूचना असल्यास Feedback मध्ये नक्की पाठवा! 💙",
        () => "मी इंटरनेटशिवाय चालतो, त्यामुळे बाहेरील प्रश्नांची उत्तरे देऊ शकत नाही 🙏 खाली \"सर्व टूल्स\" पहा किंवा Feedback मध्ये तुमची सूचना पाठवा — तुमच्या सपोर्टमुळे लवकरच मोठे AI अपग्रेड येईल! 🚀"
      ],
      fallback: () => "मी तुम्हाला फोटो KB कंप्रेस, व्हिडिओ स्प्लिट/म्यूट, PDF मर्ज किंवा Video QR बनवण्यात मदत करू शकतो! खालील चिप्स वापरा. 😊",
      casual: {
        greetMorning: () => "शुभ प्रभात! ☀️ आजच्या दिवसाची सुरुवात एका छान ऑफलाइन एडिटने करूया का?",
        greetAfternoon: () => "नमस्कार! 🌤️ दुपारची वेळ आहे — कोणता फोटो, PDF किंवा व्हिडिओ एडिट करायचा आहे का?",
        greetEvening: () => "शुभ संध्या! 🌆 दिवस कसा गेला? काही एडिट करायचे असल्यास मी तयार आहे!",
        greetNight: () => "शुभ रात्री! 🌙 शांत झोपा — उद्या पुन्हा भेटू, मी इथेच ऑफलाइन तयार असेन!",
        howAreYou: () => "मी एकदम मजेत आहे! 😎 इंटरनेटशिवायही फुल स्पीडने काम करत आहे. तुम्ही कसे आहात?",
        doingFine: () => "छान वाटले ऐकून! 😊 आज कोणत्या टूलने सुरुवात करायची?",
        whatsUp: () => "बस इथेच तुमच्या फोनवर ऑफलाइन तयार आहे! 😄 बोला आज काय एडिट करायचे?",
        bye: () => "बाय! 👋 जेव्हा केव्हा व्हिडिओ, फोटो किंवा PDF एडिट करायची असेल तेव्हा TrimDock नक्की उघडा!",
        welcomeReply: () => "काही हरकत नाही! 😊 कधीही मदत लागली तर सांगा!",
        sorry: () => "अरे माफी कशाला! 😄 सर्व ठीक आहे, बोला काय मदत करू?",
        okCool: () => "ठीक आहे! 👍 आणखी काही एडिट करायचे असल्यास लगेच सांगा.",
        awesome: () => "खूप खूप धन्यवाद! 🙌 तुमच्या प्रतिसादामुळेच TrimDock आणखी चांगले होते!",
        smartBot: () => "धन्यवाद! 🧠 ऑफलाइन राहूनही जलद आणि अचूक मदत करण्याचा माझा प्रयत्न असतो!",
        joke: () => "एक ऑफलाइन जोक ऐका: सर्व्हरने TrimDock ला विचारले 'तू फाइल्स अपलोड का करत नाहीस?' TrimDock म्हणाला 'भावा, माझा डेटा माझ्या फोनमध्येच सुरक्षित आहे!' 😂",
        laugh: () => "हाहा 😄 हसत राहा! आनंदाने कामही पटकन होते!",
        bored: () => "कंटाळा आला आहे का? 😅 तुमचा एखादा फोटो Coloring Page किंवा Screenshot Beautifier मध्ये टाकून मस्त आर्ट बनवा! 🎨",
        hungry: () => "चहा-नाश्ता करून घ्या! ☕ मी फक्त कोडवर चालतो, तुम्हाला खरी ऊर्जा हवी!",
        music: () => "गाणे म्हणता येत नाही, पण व्हिडिओमधून ऑडिओ वेगळा करणे किंवा स्पीड बदलणे नक्की करू शकतो! 🎵",
        age: () => "प्रत्येक अपडेटसोबत मी नवीन होतो! सध्या मी v3.8.3 वर आहे! ✨",
        gender: () => "वरच्या Voice बटनावरून Male, Female किंवा Off निवडू शकता! 🎙️",
        botOrHuman: () => "मी 100% ऑफलाइन स्मार्ट असिस्टंट आहे — माणूस नाही, पण मित्रासारखी मदत नक्की करतो! 🤖",
        creator: () => "मला Sachin Prajapati यांनी बनवले आहे — जेणेकरून सर्वांना इंटरनेट आणि जाहिरातींशिवाय मोफत एडिट करता येईल! 🛠️",
        appName: () => "TrimDock म्हणजे व्हिडिओ ट्रिम आणि सर्व उपयुक्त टूल्स एकाच ठिकाणी — जलद आणि ऑफलाइन! ⚡",
        appSize: () => "TrimDock खूप हलके आहे! 🚀 मोठ्या सर्व्हरशिवाय थेट तुमच्या फोनवर चालते.",
        offline: () => "होय, 100% ऑफलाइन! 📴 एअरप्लेन मोडमध्येही Photo Compressor, Video Splitter, PDF आणि QR Maker चालतात!",
        privacy: () => "100% सुरक्षित आणि खाजगी! 🔒 तुमचे कोणतेही फोटो, व्हिडिओ किंवा आधार/पॅन PDF सर्व्हरवर जात नाहीत.",
        freeApp: () => "TrimDock पूर्णपणे मोफत आहे! 🎁 कोणतेही सबस्क्रिप्शन किंवा छुपे शुल्क नाही!",
        noLogin: () => "झिरो लॉगिन! 🚫🔑 ईमेल नाही, OTP नाही, अकाउंट नाही — फक्त अॅप उघडा आणि काम सुरू करा!",
        noWatermark: () => "कोणताही जबरदस्ती वॉटरमार्क नाही! ✨ तुमच्या फाइल्स स्वच्छ क्वालिटीत सेव्ह होतात.",
        noAds: () => "झिरो जाहिराती! 🚫📢 कोणतेही पॉपअप किंवा व्हिडिओ अॅड्स येणार नाहीत.",
        howToShare: () => "खालील 'TrimDock शेअर करा' बटण दाबा किंवा फीडबॅकमधून लिंक कॉपी करून मित्रांना पाठवा! 📲",
        speed: () => "खूप वेगवान! ⚡ अपलोडची वाट पाहावी लागत नाही — सर्व काही फोनवर लगेच होते!",
        battery: () => "साध्या फोटो/PDF कामात खूप कमी बॅटरी लागते. 100MB+ व्हिडिओसाठी थोडा प्रोसेसर वापरला जातो. 🔋",
        storage: () => "सर्व एक्सपोर्ट केलेल्या फाइल्स थेट तुमच्या फोनच्या Downloads किंवा Gallery मध्ये सेव्ह होतात! 📁",
        androidApp: () => "TrimDock Android अॅप (APK) आणि मोबाइल/डेस्कटॉप ब्राउझर दोन्हीवर छान चालते! 📱💻",
        languages: () => "मी 5 भाषांमध्ये बोलू शकतो: मराठी, Hinglish, हिंदी, English आणि Español! वरून भाषा बदला. 🌐",
        voiceMode: () => "वर Male किंवा Female आवाज निवडा — मी बोलूनही उत्तर देईन! 🔊",
        darkMode: () => "TrimDock चा डार्क इंटरफेस डोळ्यांसाठी आरामदायी आहे आणि बॅटरीही वाचवतो! 🌙",
        videoLimit: () => "फोनची मेमरी सुरक्षित ठेवण्यासाठी व्हिडिओ मर्यादा 150 MB आहे (100 MB वर सूचना येते). 🎬",
        photoLimit: () => "Photo Compressor आणि Converter मध्ये एकाच वेळी अनेक फोटो बॅच ZIP मध्ये प्रोसेस करता येतात! 📸",
        pdfSafe: () => "होय! Image to PDF, Passport Grid, ID Card आणि Invoice सर्व प्रिंट-रेडी क्वालिटीत बनतात! 📄",
        qrWork: () => "TrimDock चे QR कोड कधीही एक्सपायर होत नाहीत — डेटा थेट QR पॅटर्नमध्ये सेव्ह होतो! 📱",
        upiSafe: () => "UPI QR ऑफलाइन बनतो — तुमची UPI ID कुठेही सेव्ह किंवा शेअर होत नाही! 🛡️",
        studentHelp: () => "विद्यार्थ्यांसाठी उत्तम: Passport Photo Grid, 20/50 KB Compressor, Dark Slides → Light PDF आणि Handwriting PDF! 🎓",
        creatorHelp: () => "क्रिएटर्ससाठी: Video Splitter, Carousel Splitter, Contact Sheet, Thumbnail Editor आणि Beautifier! 🎬",
        officeHelp: () => "ऑफिस/KYC साठी: True Blackout Redactor, ID Card PDF, EXIF Scrubber आणि GST Invoice PDF! 💼",
        missYou: () => "मी तर नेहमी इथेच तुमच्या फोनमध्ये आहे! कधीही हाक मारा! 😊",
        loveYou: () => "खूप धन्यवाद! 💙 चला मिळून काहीतरी मस्त बनवूया!",
        motivation: () => "थकला आहात का? थोडा ब्रेक घ्या आणि पाणी प्या! 💧 मग पुन्हा नव्या उत्साहाने काम करूया! 💪",
        version: () => "सध्या TrimDock v3.8.3 सुरू आहे — नवीन ऑफलाइन टूल्स आणि स्मार्ट असिस्टंटसह! 🚀",
        weather: () => "हवामान कसेही असो — ऊन, पाऊस किंवा नेटवर्क नसो — TrimDock ऑफलाइन नेहमी काम करेल! ☔"
      },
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
      complaint: () => "Soy un asistente 100% sin conexión — no puedo responder preguntas externas, solo ayudarte un poco con las herramientas de TrimDock. Si tienes algún error en una herramienta o una sugerencia, envíala con captura de pantalla en Opinar y Sugerir — ¡tu comentario será tomado en cuenta! 😊 ¡Con tu apoyo y al compartir, pronto llegará una gran mejora de IA!",
      complaints: [
        () => "Soy un asistente 100% sin conexión — no puedo responder preguntas externas, solo ayudarte un poco con las herramientas de TrimDock. Si tienes algún error en una herramienta o una sugerencia, envíala con captura de pantalla en Opinar y Sugerir — ¡tu comentario será tomado en cuenta! 😊 ¡Con tu apoyo y al compartir, pronto llegará una gran mejora de IA!",
        () => "¡Disculpa! 😅 Al funcionar 100% sin internet, solo puedo ayudarte con las 24 herramientas de TrimDock. Si algo falló o te pareció aburrido, envía una captura en Opinar y Sugerir — ¡lo mejoraremos! 🙏",
        () => "¡No pasa nada! 💙 Soy una guía ligera sin conexión para las herramientas de Foto, Video, PDF y QR de TrimDock. ¡Tu apoyo nos ayuda a traer una gran mejora de IA pronto! 🚀"
      ],
      complaintBtnAll: "Todas las Herramientas",
      complaintBtnNew: "Novedades",
      complaintBtnRate: "Opinar y Sugerir",
      complaintBtnShare: "Compartir App",
      howToUse: () => "Usar TrimDock es muy fácil (100% sin conexión):\n1. Toca una herramienta → elige un archivo de tu teléfono (sin subir nada a internet).\n2. Ajusta la opción o pulsa el botón → ¡se guarda directo en tu dispositivo!\n\nFormatos aceptados:\n• Fotos: JPG, PNG, WebP\n• Docs: PDF\n• Chat: WhatsApp .ZIP / .TXT\n• Video: MP4, WebM",
      closingCard: () => "¡Gracias por visitarnos! Que tengas un buen día 😊 Si te gustó TrimDock, déjanos una calificación y compártelo con tus amigos 😄 — ¡con tu apoyo pronto llegará una gran mejora de IA!",
      emojis: {
        playful: () => "¡Jeje 😜 Con mucha energía! ¿Qué foto o video editamos hoy?",
        sad: () => "¿Qué pasó? 😔 ¡Todo saldrá bien! Tómate un respiro — aquí estoy cuando quieras editar algo. 💙",
        happy: () => "¡Genial! 😊 ¡Qué buena vibra! ¿Qué herramienta abrimos hoy? ✨",
        thumbs: () => "¡Perfecto! 👍 ¡Listo cuando quieras editar una foto, video o PDF!",
        other: () => "😄 ¡Lindo emoji! Soy un asistente 100% sin conexión — dime qué herramienta de TrimDock quieres usar."
      },
      fallbacks: [
        () => "Soy un asistente 100% sin conexión — no puedo responder preguntas externas, solo ayudarte un poco con las herramientas de TrimDock. Si tienes algún error en una herramienta o una sugerencia, envíala con captura de pantalla en Opinar y Sugerir — ¡tu comentario será tomado en cuenta! 😊 ¡Con tu apoyo y al compartir, pronto llegará una gran mejora de IA!",
        () => "Esa pregunta está fuera de mi alcance sin conexión 😅 Solo puedo ayudarte con las 24 herramientas de TrimDock. ¡Envía tus ideas o errores en Opinar y Sugerir! 💙",
        () => "Funciono completamente sin internet, así que no puedo responder preguntas generales externas 🙏 Toca \"Todas las Herramientas\" abajo o envíanos tu sugerencia. 🚀"
      ],
      fallback: () => "Puedo ayudarte a comprimir fotos a KB, dividir/silenciar videos, unir PDFs o crear QR de video — ¡100% sin conexión! 😊",
      casual: {
        greetMorning: () => "¡Buenos días! ☀️ ¿Listo para hacer unas ediciones rápidas sin conexión hoy?",
        greetAfternoon: () => "¡Buenas tardes! 🌤️ ¿Necesitas comprimir una foto, dividir un video o crear un PDF?",
        greetEvening: () => "¡Buenas noches! 🌆 ¿Qué tal tu día? ¡Aquí estoy listo para ayudarte a editar!",
        greetNight: () => "¡Buenas noches! 🌙 Descansa bien — ¡aquí seguiré sin conexión cuando vuelvas!",
        howAreYou: () => "¡Estoy genial! 😎 Funcionando al 100% sin internet en tu dispositivo. ¿Cómo estás tú?",
        doingFine: () => "¡Qué bueno escuchar eso! 😊 ¿Qué herramienta quieres abrir hoy?",
        whatsUp: () => "¡Aquí en tu teléfono, listo para editar sin conexión! 😄 ¿Qué vamos a hacer hoy?",
        bye: () => "¡Hasta luego! 👋 ¡Abre TrimDock cuando necesites herramientas rápidas sin conexión!",
        welcomeReply: () => "¡De nada! 😊 Avísame cuando necesites una mano.",
        sorry: () => "¡No hay nada que disculpar! 😄 ¿En qué te puedo ayudar?",
        okCool: () => "¡Perfecto! 👍 Dime si quieres abrir otra herramienta.",
        awesome: () => "¡Muchas gracias! 🙌 ¡Tu apoyo hace que TrimDock mejore cada día!",
        smartBot: () => "¡Jaja gracias! 🧠 Hago lo mejor para ayudarte rápido y sin internet.",
        joke: () => "Un chiste offline: ¿Por qué el servidor en la nube envidia a TrimDock? ¡Porque tus archivos nunca salen de tu teléfono! 😂",
        laugh: () => "¡Jaja 😄 Qué bien verte sonreír!",
        bored: () => "¿Aburrido? 😅 ¡Prueba convertir una foto en Página para Colorear o en un diseño con Embellecedor de Capturas! 🎨",
        hungry: () => "¡Ve por un café o algo rico! ☕ Yo funciono con JavaScript, tú necesitas energía real.",
        music: () => "No sé cantar, ¡pero sí puedo extraer el audio o cambiar la velocidad de tus videos! 🎵",
        age: () => "¡Me renuevo con cada actualización — ahora mismo estoy en TrimDock v3.8.3! ✨",
        gender: () => "Puedes elegir voz Masculina, Femenina o Apagada en la barra superior de Voz. 🎙️",
        botOrHuman: () => "Soy un asistente 100% sin conexión — no soy humano, ¡pero ayudo como un buen amigo! 🤖",
        creator: () => "TrimDock fue creado por Sachin Prajapati para que todos puedan editar gratis y sin internet. 🛠️",
        appName: () => "TrimDock significa recortar video y tener todas tus herramientas en un solo lugar rápido y sin conexión. ⚡",
        appSize: () => "¡TrimDock es súper ligero! 🚀 Funciona directo en tu navegador o Android WebView sin servidores pesados.",
        offline: () => "¡Sí, 100% sin conexión! 📴 Incluso en Modo Avión funcionan el Compresor, Divisor de Video, PDF y QR.",
        privacy: () => "¡100% privado y seguro! 🔒 Tus fotos, videos y documentos nunca salen de tu dispositivo.",
        freeApp: () => "¡TrimDock es totalmente GRATIS! 🎁 Sin suscripciones ni pagos ocultos.",
        noLogin: () => "¡Cero inicio de sesión! 🚫🔑 Sin cuenta, correo ni contraseñas — abre y edita al instante.",
        noWatermark: () => "¡Cero marcas de agua forzadas! ✨ Tus archivos se exportan limpios y nítidos.",
        noAds: () => "¡Cero anuncios! 🚫📢 Sin ventanas emergentes ni videos molestos.",
        howToShare: () => "¡Toca el botón \"Compartir TrimDock\" abajo o copia el enlace para enviarlo a tus amigos! 📲",
        speed: () => "¡Súper rápido! ⚡ Como nada se sube a servidores, tu dispositivo lo procesa al momento.",
        battery: () => "Las herramientas de foto y PDF gastan muy poca batería; videos de 100MB+ usan algo más de CPU. 🔋",
        storage: () => "¡Todos los archivos exportados se guardan directo en tu carpeta de Descargas o Galería! 📁",
        androidApp: () => "¡TrimDock funciona genial tanto en Android APK como en navegadores móviles y de escritorio! 📱💻",
        languages: () => "Hablo 5 idiomas: Español, English, Hinglish, हिंदी y मराठी. ¡Cambia arriba cuando quieras! 🌐",
        voiceMode: () => "Elige voz Masculina o Femenina arriba y leeré mis respuestas en voz alta. 🔊",
        darkMode: () => "¡El tema oscuro de TrimDock cuida tu vista y ayuda a ahorrar batería! 🌙",
        videoLimit: () => "El límite de video es 150 MB (con aviso en 100 MB) para mantener fluida la memoria del móvil. 🎬",
        photoLimit: () => "¡Puedes comprimir o convertir varias fotos a la vez y exportarlas en un solo ZIP! 📸",
        pdfSafe: () => "¡Sí! Imagen a PDF, Foto Carnet, ID Card y Facturas se exportan listos para imprimir. 📄",
        qrWork: () => "¡Los códigos QR de TrimDock nunca caducan porque los datos van directo en el patrón QR! 📱",
        upiSafe: () => "Los códigos UPI QR se generan localmente — tu ID nunca se guarda ni se envía. 🛡️",
        studentHelp: () => "Ideal para estudiantes: Foto Carnet, Compresor 20/50 KB, Dark Slides → Light PDF y Notas Manuscritas! 🎓",
        creatorHelp: () => "Ideal para creadores: Divisor de Video, Carrusel, Hoja de Contactos, Miniaturas y Embellecedor! 🎬",
        officeHelp: () => "Ideal para oficina/KYC: Redactor Blackout, ID Card PDF, Limpiador EXIF y Facturas PDF! 💼",
        missYou: () => "¡Siempre estoy aquí en tu dispositivo cuando me necesites! 😊",
        loveYou: () => "¡Muchas gracias! 💙 ¡Hagamos algo genial juntos!",
        motivation: () => "¿Cansado? ¡Toma un respiro y bebe agua! 💧 Luego seguimos con todo — ¡tú puedes! 💪",
        version: () => "Estás en TrimDock v3.8.3 — con asistente mejorado y diagnóstico oculto #selftest. 🚀",
        weather: () => "Llueva, haga sol o no haya señal — ¡TrimDock funciona sin conexión en cualquier clima! ☔"
      },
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
    window.requestAnimationFrame(() => {
      chatMsgs.scrollTo({ top: chatMsgs.scrollHeight, behavior: "smooth" });
    });
    if (sender === "bot" && !options.silent) {
      lastBotText = text;
      speakText(text);
    }
  }

  function showClosingCard() {
    const dict = t();
    addMessage("bot", dict.closingCard(), {
      closing: true,
      silent: true,
      actions: [
        { label: dict.complaintBtnRate, primary: true, onClick: () => openFeedbackModal("General App") },
        { label: dict.complaintBtnShare || "Share App", onClick: () => shareTrimDockApp((m) => addMessage("bot", m, { silent: true })) }
      ]
    });
  }

  function showHonestOfflineReply(text) {
    const dict = t();
    addMessage("bot", text, {
      actions: [
        { label: dict.complaintBtnAll, primary: true, onClick: () => handleUserQuery("all tools", false) },
        { label: dict.complaintBtnRate, onClick: () => openFeedbackModal("General App") },
        { label: dict.complaintBtnShare || "Share App", onClick: () => shareTrimDockApp((m) => addMessage("bot", m, { silent: true })) }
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

  const CASUAL_INTENT_RULES = [
    ["greetMorning", /(\bgood\s*morning\b|\bgm\b|suprabhat|subah\s*ho|buenos\s*d[ií]as|सुप्रभात|शुभ\s*प्रभात)/i],
    ["greetAfternoon", /(\bgood\s*afternoon\b|\bga\b|dopahar|buenas\s*tardes)/i],
    ["greetEvening", /(\bgood\s*evening\b|\bge\b|shubh\s*sandhya|shaam|शुभ\s*संध्या)/i],
    ["greetNight", /(\bgood\s*night\b|\bgn\b|shubh\s*ratri|sone\s*ja|buenas\s*noches|शुभ\s*रात्रि)/i],
    ["howAreYou", /(how\s*are\s*you|how\s*r\s*u|kaise\s*ho|kaisi\s*ho|kya\s*haal|sab\s*badhiya|kasa\s*ahes|kashi\s*ahes|c[oó]mo\s*est[aá]s|कैसे\s*हो|कसे\s*आहात)/i],
    ["doingFine", /(\bi\s*am\s*fine\b|\bi'?m\s*good\b|main\s*theek|mein\s*theek|sab\s*theek|estoy\s*bien|मी\s*ठीक|मैं\s*ठीक)/i],
    ["whatsUp", /(what'?s\s*up|\bwassup\b|\bsup\b|kya\s*chal\s*raha|aur\s*batao|qu[eé]\s*tal)/i],
    ["bye", /(\bbye\b|goodbye|\btata\b|alvida|see\s*you|phir\s*milenge|chalta\s*hoon|chalti\s*hoon|adi[oó]s|hasta\s*luego|अलविदा)/i],
    ["welcomeReply", /(you'?re\s*welcome|no\s*problem|koi\s*baat\s*nahi|mention\s*not|de\s*nada|काही\s*हरकत\s*नाही)/i],
    ["sorry", /(\bsorry\b|maaf\s*kar|maafi|perd[oó]n|lo\s*siento|माफ\s*कर)/i],
    ["awesome", /(\bawesome\b|\bamazing\b|\bmast\b|zabardast|superb|love\s*it|bahut\s*accha|bahut\s*achha|badiya|badhiya|ekdum\s*bhari|genial|incre[ií]ble|मस्त|जबरदस्त|छान)/i],
    ["smartBot", /(you\s*are\s*smart|\bsmart\b|intelligent|clever|bahut\s*tez|tez\s*ho|muy\s*listo)/i],
    ["joke", /(\bjoke\b|funny|chutkula|hasao|comedy|chiste|जोक|चुटकुला)/i],
    ["laugh", /(\bhaha+\b|\bhehe+\b|\blol\b|\blmao\b|😂|🤣|hasi\s*aa)/i],
    ["bored", /(\bbored\b|bore\s*ho|timepass|aburrido|कंटाळा)/i],
    ["hungry", /(\bhungry\b|bhook|khana\s*kha|chai|coffee|samosa|pizza|comida)/i],
    ["music", /(\bsong\b|\bmusic\b|gaana|gana|m[uú]sica|गाना)/i],
    ["age", /(how\s*old|tumhari\s*umar|kitne\s*saal|\bage\b|cu[aá]ntos\s*a[ñn]os)/i],
    ["gender", /(boy\s*or\s*girl|ladka\s*ya\s*ladki|male\s*or\s*female|ladki\s*ho|ladka\s*ho)/i],
    ["botOrHuman", /(are\s*you\s*human|robot|insaan\s*ho|\bbot\b|\bai\s*ho\b|eres\s*humano)/i],
    ["creator", /(who\s*made\s*you|kisne\s*banaya|developer|owner|sachin|qui[eé]n\s*te\s*cre[oó]|किसने\s*बनाया|कोणी\s*बनवले)/i],
    ["appName", /(why\s*trimdock|trimdock\s*meaning|naam\s*kya\s*hai|what\s*is\s*trimdock)/i],
    ["appSize", /(app\s*size|kitne\s*mb|kitna\s*bada|lightweight|heavy|tama[ñn]o)/i],
    ["offline", /(\boffline\b|bina\s*internet|without\s*internet|net\s*nahi|no\s*internet|sin\s*conexi[oó]n|ऑफलाइन|इंटरनेट\s*शिवाय)/i],
    ["privacy", /(\bprivacy\b|safe\s*hai|data\s*leak|server\s*upload|secure|kahan\s*jata|seguro|privacidad|सुरक्षित)/i],
    ["freeApp", /(\bfree\b|\bprice\b|\bpaise\b|subscription|\bpaid\b|\bpremium\b|\bgratis\b|मुफ्त|मोफत)/i],
    ["noLogin", /(\blogin\b|sign\s*up|\baccount\b|register|password|\botp\b|लॉगिन)/i],
    ["noWatermark", /(no\s*watermark|bina\s*watermark|watermark\s*aayega|marca\s*de\s*agua)/i],
    ["noAds", /(\bno\s*ads\b|ad.?free|advertisement|prachar|anuncios|विज्ञापन|जाहिरात)/i],
    ["howToShare", /(how\s*to\s*share|share\s*kaise|dost\s*ko\s*bhej|compartir|शेयर\s*कैसे|शेअर\s*कसे)/i],
    ["speed", /(how\s*fast|kitna\s*time|jaldi\s*hota|\bslow\b|\bspeed\b|r[aá]pido)/i],
    ["battery", /(\bbattery\b|\bhang\b|\blag\b|garam|phone\s*slow|bater[ií]a)/i],
    ["storage", /(kahan\s*save|where.*save|downloads\s*folder|gallery\s*mein|almacenamiento)/i],
    ["androidApp", /(\bandroid\b|\bapk\b|play\s*store|\bios\b|iphone|laptop|\bdesktop\b)/i],
    ["languages", /(\blanguage\b|bhasha|kaunsi\s*bhasha|idiomas|भाषा)/i],
    ["voiceMode", /(bolti\s*ho|bolte\s*ho|aawaz|\bvoice\b|\bspeak\b|\bvoz\b)/i],
    ["darkMode", /(dark\s*mode|light\s*mode|\btheme\b|oscuro)/i],
    ["videoLimit", /(max\s*video|150\s*mb|kitna\s*bada\s*video|size\s*limit)/i],
    ["photoLimit", /(max\s*photo|kitne\s*photo|batch\s*limit)/i],
    ["pdfSafe", /(print\s*quality|a4\s*size|\bdpi\b|pdf\s*quality)/i],
    ["qrWork", /(qr\s*expire|qr\s*lifetime|qr\s*kaam)/i],
    ["upiSafe", /(upi\s*safe|bank\s*details\s*safe|upi\s*secure)/i],
    ["studentHelp", /(\bstudent\b|\bexam\b|\bcollege\b|assignment|form\s*bharna|छात्र|विद्यार्थी)/i],
    ["creatorHelp", /(\byoutube\b|\binstagram\b|\breels\b|\bshorts\b|\bcreator\b|creadores)/i],
    ["officeHelp", /(\boffice\b|\bkyc\b|oficina)/i],
    ["missYou", /(miss\s*you|yaad\s*aayi|kahan\s*thi|kahan\s*the|extra[ñn]o)/i],
    ["loveYou", /(love\s*you|pyaar|\bdost\b|\bbestie\b|te\s*quiero)/i],
    ["motivation", /(\bmotivate\b|\btired\b|thak\s*gaya|thak\s*gayi|\bsad\b|udaas|cansado)/i],
    ["version", /(\bversion\b|kaunsa\s*version|3\.8\.[23]|update\s*kab|versi[oó]n)/i],
    ["weather", /(mausam|weather|barish|baaris|garmi|clima)/i],
    ["okCool", /^(\bok+\b|\bokay\b|theek\s*hai|achha|accha|sahi\s*hai|\bvale\b|\bbueno\b|ठीक\s*है)$/i]
  ];

  function normalizeVoiceQuery(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/\b(vedio|vdo|bideo|vidio)\b/g, "video")
      .replace(/\b(fotu|foto|phuto)\b/g, "photo")
      .replace(/\b(kompress|kampress|kompres)\b/g, "compress")
      .replace(/\b(watsap|whatsap|whtsapp|whatapp)\b/g, "whatsapp")
      .replace(/\b(pasport|paasport)\b/g, "passport")
      .replace(/\b(screenshort|skrinshot)\b/g, "screenshot")
      .replace(/\b(invois)\b/g, "invoice")
      .replace(/\b(bakwaas|bakwas)\b/g, "bakwas")
      .replace(/\b(bekaar|bekar)\b/g, "bekar")
      .replace(/\b(samaj|smjh)\b/g, "samajh")
      .replace(/\b(nhi|nai|nahee)\b/g, "nahi")
      .replace(/\b(q\s*r|cue\s*r)\b/g, "qr")
      .replace(/\b(ficher|phicher|featur|feachers)\b/g, "features")
      .replace(/\b(pichur|pikchar)\b/g, "picture")
      .replace(/\b(splate|spliting)\b/g, "split");
  }

  function isEmojiOnly(str) {
    const trimmed = String(str || "").trim();
    if (!trimmed) return false;
    if (/[a-zA-Z0-9\u0900-\u097F]/.test(trimmed)) return false;
    return /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(trimmed);
  }

  function handleUserQuery(raw, fromDirectTap) {
    const q = String(raw || "").trim();
    if (!q) return;
    addMessage("user", q);
    const low = normalizeVoiceQuery(q);
    const dict = t();

    // 0. Friendly, non-defensive Complaint / Frustration handler (3 rotating replies)
    if (/(bakwas|bekar|ghatiya|kharab|useless|boring|achcha\s*nahi\s*laga|accha\s*nahi\s*laga|acha\s*nahi\s*laga|repeat\s*mat\s*kar|same\s*reply|ek\s*hi\s*baat|bar\s*bar|galat\s*jawab|wrong\s*answer|kuch\s*samajh\s*nahi\s*aaya|samajh\s*nahi\s*aaya|kya\s*bol\s*rah[ia]|kya\s*bak|nonsense|terrible|worst|no\s*sirve|malo|गलत\s*जवाब|बकवास|बेकार|समझ\s*नहीं\s*आया)/i.test(low)) {
      const cList = dict.complaints && dict.complaints.length ? dict.complaints : [dict.complaint];
      const cLine = cList[complaintIdx % cList.length]();
      complaintIdx += 1;
      showHonestOfflineReply(cLine);
      return;
    }

    // 0a. Emoji-only messages
    if (isEmojiOnly(q) && dict.emojis) {
      if (/[😈😜😝🤪😏🔥😎]/u.test(q)) { addMessage("bot", dict.emojis.playful()); return; }
      if (/[😔😢😭😞💔😩😫🥺]/u.test(q)) { addMessage("bot", dict.emojis.sad()); return; }
      if (/[😊😄😁❤️💙🥰😍✨🙏]/u.test(q)) { addMessage("bot", dict.emojis.happy()); return; }
      if (/[👍👌✌️🙌👏🤝]/u.test(q)) { addMessage("bot", dict.emojis.thumbs()); return; }
      addMessage("bot", dict.emojis.other());
      return;
    }

    // 1. Background remover
    if (/(background|\bbg\b|remove bg|eraser|backdrop)/i.test(low)) {
      addMessage("bot", dict.bg());
      return;
    }

    // 2. Priority for Privacy / Offline Q&A & What's New (including compound questions)
    const asksWhatsNew = /(what'?s\s*new|new\s*feature|naya\s*kya|\bfuture\b|\bfeatures\b|(?:new|naya|naye|app|kya|latest|all)\s+picture|picture\s+hai|latest|update|naya\s*tool|new\s*tool|naye\s*feature|नया\s*क्या|नए\s*फीचर|नवीन\s*काय|novedades|lo\s*nuevo)/i.test(low) && !/(compress|\bkb\b)/i.test(low);
    const asksOffline = /(\boffline\b|bina\s*internet|without\s*internet|net\s*nahi|no\s*internet|offline\s*chalta|sin\s*conexi[oó]n|ऑफलाइन|इंटरनेट\s*शिवाय)/i.test(low) && !/\bqr\b/i.test(low);
    const asksPrivacy = /(privacy\s*save|data\s*safe|safe\s*hai|data\s*leak|server\s*upload|kahan\s*jata|\bprivacy\b|\bprivacidad\b|सुरक्षित)/i.test(low) && !/(exif|scrub|redact|blackout)/i.test(low);

    if (asksWhatsNew && (asksOffline || asksPrivacy)) {
      const part1 = asksPrivacy ? dict.casual.privacy() : dict.casual.offline();
      addMessage("bot", `${part1}\n\n${dict.whatsNew()}`, {
        actions: [
          { label: "EXIF Scrubber", primary: true, onClick: () => openToolById("exif") },
          { label: "WhatsApp PDF", onClick: () => openToolById("whatsapp") },
          { label: "Invoice PDF", onClick: () => openToolById("invoice") },
          { label: "Contact Sheet", onClick: () => openToolById("contactsheet") }
        ]
      });
      return;
    }
    if (asksOffline && asksPrivacy) {
      addMessage("bot", `${dict.casual.offline()}\n${dict.casual.privacy()}`);
      return;
    }
    if (asksPrivacy) {
      addMessage("bot", dict.casual.privacy());
      return;
    }
    if (asksOffline) {
      addMessage("bot", dict.casual.offline());
      return;
    }
    if (asksWhatsNew) {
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

    // 2a. Tool Step-by-Step Guide & Accepted Formats intent (never auto-opens folder)
    const asksGuideOrFormat = /(kaise\s*use|use\s*kaise|how\s*to\s*use|how\s*to\s*upload|kaise\s*upload|upload\s*kaise|file\s*upload|kaun\s*sa\s*format|kaunsa\s*format|which\s*format|\bformats?\b|kaise\s*chalaye|chalate\s*kaise|how\s*does\s*it\s*work|kaise\s*kaam|step\s*by\s*step|guide|tutorial|कैसे\s*यूज़|कैसे\s*अपलोड|कौन\s*सा\s*फॉर्मेट|फॉर्मेट|कसे\s*वापरावे|cómo\s*usar|cómo\s*subir|formato)/i.test(low);
    const asksToolHelp = /\b(help|madad|ayuda)\b/i.test(low) && /\b(photo|video|pdf|qr|exif|redact|idcard|id\s*card|passport|whatsapp|invoice|notes|splitter|compress|trim|crop|convert|gif|beautify|coloring|carousel|contact\s*sheet|dark\s*slide)\b/i.test(low);
    if (asksGuideOrFormat || asksToolHelp) {
      addMessage("bot", dict.howToUse(), {
        actions: [
          { label: dict.complaintBtnAll, primary: true, onClick: () => handleUserQuery("all tools", false) }
        ]
      });
      return;
    }

    // 2a. All Tools list (exact verified 24 active tools)
    if (/(all\s*tools|kya\s*kya\s*tools|tool\s*list|sabhi\s*tools|kitne\s*tools|list\s*tools|सभी\s*टूल|कितने\s*टूल|सर्व\s*टूल्स|todos\s*los\s*tools|lista\s*de\s*herramientas|todas\s*las\s*herramientas)/i.test(low)) {
      addMessage("bot", dict.allTools());
      return;
    }

    // 2b. Feedback / Suggestion (strict explicit intent words only)
    if (/(\b(feedback|suggest|suggestion|sujhav|review|rate|bug|report|problem|issue|complain)\b|change\s+app)/i.test(low)) {
      addMessage("bot", dict.feedback());
      openFeedbackModal("General App");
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
      return;
    }
    if (/(handwrit|notes pdf|notebook|ruled paper|assignment pdf|text to hand)/i.test(low)) {
      openToolById("notes");
      addMessage("bot", dict.notes());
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

    // 5. Photo Compressor (KB) — word-boundary protected so "picture" / "future" never misfires
    if (/\b(photo|image|pic|pics|compress|kb|reduce|20|50|100|200)\b/i.test(low) && !/(passport|crop|convert|watermark|thumbnail|feature|future|picture)/i.test(low)) {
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

    // 9. Natural Casual Chat Intents (Identity, 50+ Casual Intents, Confusion, Thanks, Greeting)
    if (/(who\s+are\s+you|kaun\s+ho|kya\s+kar\s+sakt|what\s+can\s+you\s+do|tum\s+kaun|aap\s+kaun|कौन\s*हो|क्या\s*कर\s*सकते|कोण\s*आहेस|quien\s+eres|qué\s+puedes\s+hacer)/i.test(low)) {
      addMessage("bot", dict.identity());
      return;
    }

    for (const [key, pattern] of CASUAL_INTENT_RULES) {
      if (pattern.test(low) && dict.casual && typeof dict.casual[key] === "function") {
        addMessage("bot", dict.casual[key]());
        if (key === "bye" || key === "greetNight") {
          showClosingCard();
        }
        return;
      }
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

    if (/(\bthanks\b|thank\s*you|\bthx\b|\bty\b|shukriya|dhanyavad|dhanyavaad|gracias|शुक्रिया|धन्यवाद|धन्यवाद!|\bexit\b)/i.test(low)) {
      addMessage("bot", dict.thanks());
      showClosingCard();
      return;
    }

    if (/^(hi+|hello+|hey+|namaste|namaskar|bhai|bro|yo|hola|नमस्ते|नमस्कार)[\s!.,?]*$/i.test(low)) {
      addMessage("bot", dict.greeting());
      return;
    }

    // 10. Rotating 3-line Honest Offline Fallback (never repeats the same line consecutively)
    const fbList = dict.fallbacks && dict.fallbacks.length ? dict.fallbacks : [dict.fallback];
    const fbLine = fbList[fallbackIdx % fbList.length]();
    fallbackIdx += 1;
    showHonestOfflineReply(fbLine);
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
