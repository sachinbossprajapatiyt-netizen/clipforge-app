(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const toolStage = $("tool-stage");
  const lobbyNodes = document.querySelectorAll(".lobby-intro, .tool-group, .info-section");
  const scriptLoads = new Map();
  const mediaUrls = new WeakMap();
  const imageUrls = new WeakMap();
  const activeUrls = new Set();
  const framePreviewUrls = [];
  const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
  const WARN_VIDEO_BYTES = 100 * 1024 * 1024;
  const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
  const TOOL_IDS = ["splitter", "trim", "audio", "frames", "resize", "gif", "compress", "convert", "crop", "editor", "pdf", "passport", "exif", "redact", "beautify", "idcard", "darkslides", "coloring", "carousel", "contactsheet", "background", "qr"];
  const IMAGE_PASTE_TARGETS = {
    compress: "compress-file",
    convert: "convert-file",
    crop: "crop-file",
    editor: "editor-file",
    pdf: "pdf-files",
    passport: "passport-file",
    exif: "exif-file",
    redact: "redact-file",
    beautify: "beautify-file",
    idcard: "idcard-front-file",
    darkslides: "darkslides-file",
    coloring: "coloring-file",
    carousel: "carousel-file",
    background: "bg-file"
  };

  let activeTool = null;
  let frameBlobs = [];
  let bgForeground = null;
  let bgSourceImage = null;
  let bgReplacementImage = null;
  let cropSourceImage = null;
  let editorSourceImage = null;
  let passportSourceImage = null;
  let pdfItems = []; // [{ id, file, url }]
  let pdfIdCounter = 1;

  function status(id, message, error) {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error", Boolean(error));
  }

  function bytes(size) {
    return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1048576).toFixed(2)} MB`;
  }

  function savePref(key, value) {
    try { localStorage.setItem(`cf_${key}`, String(value)); } catch (_e) {}
  }

  function loadPref(key, fallback) {
    try {
      const val = localStorage.getItem(`cf_${key}`);
      return val !== null ? val : fallback;
    } catch (_e) { return fallback; }
  }

  function createObjectUrl(blob) {
    const url = URL.createObjectURL(blob);
    activeUrls.add(url);
    return url;
  }

  function revokeUrl(url) {
    if (!url) return;
    try { URL.revokeObjectURL(url); } catch (_e) {}
    activeUrls.delete(url);
  }

  function isCapacitorNative() {
    return Boolean(
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === "function" &&
      window.Capacitor.isNativePlatform()
    );
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const commaIndex = result.indexOf(",");
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      };
      reader.onerror = () => reject(new Error("Could not encode exported file for device saving."));
      reader.readAsDataURL(blob);
    });
  }

  function sanitizeFilename(filename) {
    return String(filename || "trimdock-export")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
      .replace(/^\.+/, "")
      .trim() || "trimdock-export";
  }

  function webDownloadFallback(blob, filename) {
    const url = createObjectUrl(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => revokeUrl(url), 1800);
    return { mode: "web", filename };
  }

  // Recent Activity Log (localStorage only, metadata only, max 10 items)
  const ACTIVITY_KEY = "cf_recent_activity";
  const ACTIVITY_MAX = 10;

  function loadActivity() {
    try {
      const raw = localStorage.getItem(ACTIVITY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, ACTIVITY_MAX) : [];
    } catch (_e) {
      return [];
    }
  }

  function formatActivityTime(ts) {
    if (!ts) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    try {
      return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch (_e) {
      return "";
    }
  }

  function renderActivity() {
    const list = $("activity-list");
    const empty = $("activity-empty");
    const clearBtn = $("activity-clear");
    if (!list || !empty) return;
    const items = loadActivity();
    list.replaceChildren();
    empty.hidden = items.length > 0;
    if (clearBtn) clearBtn.disabled = items.length === 0;
    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "activity-item";
      const main = document.createElement("div");
      main.className = "activity-main";
      const toolBadge = document.createElement("span");
      toolBadge.className = "activity-tool";
      toolBadge.textContent = item.tool || "TrimDock";
      const nameSpan = document.createElement("span");
      nameSpan.className = "activity-name";
      nameSpan.textContent = item.filename || "export";
      nameSpan.title = item.filename || "";
      main.append(toolBadge, nameSpan);

      const meta = document.createElement("div");
      meta.className = "activity-meta";
      const sizeLine = document.createElement("div");
      sizeLine.textContent = item.size || "";
      if (typeof item.savedPct === "number" && item.savedPct > 0) {
        const saved = document.createElement("span");
        saved.className = "activity-saved";
        saved.textContent = `-${item.savedPct}%`;
        sizeLine.append(saved);
      }
      const timeLine = document.createElement("div");
      timeLine.textContent = formatActivityTime(item.ts);
      timeLine.style.marginTop = "2px";
      meta.append(sizeLine, timeLine);

      li.append(main, meta);
      list.append(li);
    });
  }

  function logActivity(entry) {
    try {
      const items = loadActivity();
      items.unshift({
        tool: String(entry.tool || "TrimDock").slice(0, 48),
        filename: String(entry.filename || "export").slice(0, 120),
        size: String(entry.size || ""),
        savedPct: typeof entry.savedPct === "number" && Number.isFinite(entry.savedPct) ? Math.round(entry.savedPct) : null,
        ts: Date.now()
      });
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(items.slice(0, ACTIVITY_MAX)));
      renderActivity();
    } catch (_e) {}
  }
  window.TrimDockLogActivity = logActivity;

  const activityClearBtn = $("activity-clear");
  if (activityClearBtn) {
    activityClearBtn.addEventListener("click", () => {
      try { localStorage.removeItem(ACTIVITY_KEY); } catch (_e) {}
      renderActivity();
    });
  }
  renderActivity();

  window.TrimDockSave = async function TrimDockSave(blob, filename, meta) {
    if (!blob || !blob.size) {
      throw new Error("The browser could not create an export. Try a different file or format.");
    }
    const cleanName = sanitizeFilename(filename);
    const activeTitleEl = $("active-tool-title");
    const toolLabel = (meta && meta.tool) || (activeTitleEl && !toolStage.hidden ? activeTitleEl.textContent : "") || "TrimDock";
    const origSize = meta && typeof meta.origSize === "number" ? meta.origSize : 0;
    const savedPct = origSize > blob.size && origSize > 0 ? Math.round(((origSize - blob.size) / origSize) * 100) : null;
    const recordExport = () => {
      logActivity({ tool: toolLabel, filename: cleanName, size: bytes(blob.size), savedPct });
    };
    const plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
    const Filesystem = plugins.Filesystem;
    const Share = plugins.Share;

    if (isCapacitorNative() && Filesystem && typeof Filesystem.writeFile === "function") {
      const base64Data = await blobToBase64(blob);
      let savedResult = null;
      let locationLabel = "Documents/TrimDock";

      try {
        savedResult = await Filesystem.writeFile({
          path: `TrimDock/${cleanName}`,
          data: base64Data,
          directory: "DOCUMENTS",
          recursive: true
        });
      } catch (_docError) {
        locationLabel = "App Cache";
        savedResult = await Filesystem.writeFile({
          path: cleanName,
          data: base64Data,
          directory: "CACHE",
          recursive: true
        });
      }

      const savedUri = savedResult && savedResult.uri ? savedResult.uri : "";
      let shared = false;

      if (Share && typeof Share.share === "function" && savedUri) {
        try {
          await Share.share({
            title: cleanName,
            url: savedUri,
            dialogTitle: `Save or share ${cleanName}`
          });
          shared = true;
        } catch (shareError) {
          const msg = String((shareError && shareError.message) || shareError || "").toLowerCase();
          if (msg.includes("cancel") || msg.includes("dismiss") || msg.includes("abort")) {
            shared = false;
          } else if (locationLabel === "Documents/TrimDock") {
            // Fallback: copy to CACHE so Android FileProvider can expose URI to Share sheet
            try {
              const cacheWrite = await Filesystem.writeFile({
                path: cleanName,
                data: base64Data,
                directory: "CACHE",
                recursive: true
              });
              if (cacheWrite && cacheWrite.uri) {
                await Share.share({
                  title: cleanName,
                  url: cacheWrite.uri,
                  dialogTitle: `Save or share ${cleanName}`
                });
                shared = true;
              }
            } catch (_cacheShareError) {
              shared = false;
            }
          }
        }
      }

      recordExport();
      return { mode: "native", uri: savedUri, location: locationLabel, filename: cleanName, shared };
    }

    const webRes = webDownloadFallback(blob, cleanName);
    recordExport();
    return webRes;
  };

  async function download(blob, filename, meta) {
    return window.TrimDockSave(blob, filename, meta);
  }

  let toastTimer = null;
  function showToast(message) {
    if (!message) return;
    let el = document.getElementById("trimdock-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "trimdock-toast";
      el.className = "trimdock-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.append(el);
    }
    el.textContent = message;
    el.classList.add("visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.classList.remove("visible");
    }, 3200);
  }
  window.TrimDockToast = showToast;

  function stripMimeParams(mime) {
    return String(mime || "").split(";")[0].trim().toLowerCase();
  }

  function matchFilenameExtension(filename, cleanMime) {
    const extMap = {
      "video/webm": "webm",
      "video/mp4": "mp4",
      "image/jpeg": "jpg",
      "image/png": "png",
      "application/pdf": "pdf",
      "image/webp": "webp",
      "image/gif": "gif",
      "video/quicktime": "mov",
      "audio/wav": "wav",
      "application/zip": "zip"
    };
    const desiredExt = extMap[cleanMime];
    if (!desiredExt) return filename;
    const dotIdx = filename.lastIndexOf(".");
    if (dotIdx > 0) {
      const currentExt = filename.slice(dotIdx + 1).toLowerCase();
      if (currentExt === desiredExt) return filename;
      return `${filename.slice(0, dotIdx)}.${desiredExt}`;
    }
    return `${filename}.${desiredExt}`;
  }

  function guessMimeType(filename, blobType) {
    const cleanBlobType = stripMimeParams(blobType);
    if (cleanBlobType && cleanBlobType !== "application/octet-stream") return cleanBlobType;
    const ext = String(filename || "").toLowerCase().split(".").pop();
    const map = {
      mp4: "video/mp4",
      webm: "video/webm",
      mov: "video/quicktime",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      gif: "image/gif",
      pdf: "application/pdf",
      wav: "audio/wav",
      zip: "application/zip"
    };
    return map[ext] || cleanBlobType || "application/octet-stream";
  }

  async function shareExportBlob(blob, filename, title) {
    if (!blob || !blob.size) {
      showToast("No file ready to share yet.");
      return { shared: false, empty: true };
    }
    const cleanName = sanitizeFilename(filename);
    const cleanMime = stripMimeParams(guessMimeType(cleanName, blob.type)) || "application/octet-stream";
    const matchedFilename = matchFilenameExtension(cleanName, cleanMime);
    const shareTitle = title || matchedFilename;
    const rawBlobType = String(blob.type || "").toLowerCase();
    const isMp4Compatible =
      cleanMime === "video/mp4" ||
      rawBlobType.includes("mp4") ||
      rawBlobType.includes("avc1") ||
      rawBlobType.includes("h264") ||
      /\.mp4$/i.test(cleanName);
    let activeFilename = matchedFilename;
    let activeMime = cleanMime;
    try {
      const cleanBlob = new Blob([blob], { type: cleanMime });
      let file = new File([cleanBlob], matchedFilename, { type: cleanMime });
      if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
        showToast("File sharing isn't supported on this device — use Download.");
        return { shared: false, unsupported: true, filename: matchedFilename, mime: cleanMime };
      }
      let shareData = { files: [file], title: shareTitle };
      if (typeof navigator.canShare === "function" && navigator.canShare(shareData) === false) {
        if (cleanMime.startsWith("video/") && cleanMime !== "video/mp4" && isMp4Compatible) {
          const mp4Filename = matchFilenameExtension(cleanName, "video/mp4");
          const mp4Blob = new Blob([blob], { type: "video/mp4" });
          const mp4File = new File([mp4Blob], mp4Filename, { type: "video/mp4" });
          const mp4ShareData = { files: [mp4File], title: shareTitle };
          if (navigator.canShare(mp4ShareData) !== false) {
            activeFilename = mp4Filename;
            activeMime = "video/mp4";
            shareData = mp4ShareData;
          } else {
            console.warn("TrimDock share skipped: navigator.canShare returned false for video/mp4 fallback", {
              filename: matchedFilename,
              mime: cleanMime,
              originalType: blob.type,
              size: cleanBlob.size
            });
            showToast(`Sharing ${cleanMime} isn't supported on this browser — use Download.`);
            return { shared: false, unsupported: true, filename: matchedFilename, mime: cleanMime };
          }
        } else {
          console.warn("TrimDock share skipped: navigator.canShare returned false", {
            filename: matchedFilename,
            mime: cleanMime,
            originalType: blob.type,
            size: cleanBlob.size
          });
          showToast(`Sharing ${cleanMime} isn't supported on this browser — use Download.`);
          return { shared: false, unsupported: true, filename: matchedFilename, mime: cleanMime };
        }
      }
      await navigator.share(shareData);
      return { shared: true, filename: activeFilename, mime: activeMime };
    } catch (error) {
      if (error && error.name === "AbortError") {
        return { shared: false, cancelled: true, filename: activeFilename, mime: activeMime };
      }
      console.error("TrimDock share failed:", error, {
        filename: activeFilename,
        mime: activeMime,
        originalType: blob.type
      });
      const detail = (error && (error.name || error.message)) ? `${error.name || error.message}` : "Unknown error";
      showToast(`Share blocked (${activeMime}): ${detail}`);
      return { shared: false, error: true, filename: activeFilename, mime: activeMime };
    }
  }
  window.shareExportBlob = shareExportBlob;

  function safeName(file, suffix, extension) {
    const base = (file && file.name ? file.name : "trimdock").replace(/\.[^.]+$/, "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
    return `${base}-${suffix}.${extension}`;
  }

  function setPickedLabel(inputId, files) {
    const labelMap = {
      "trim-file": "trim-picked",
      "audio-file": "audio-picked",
      "frame-file": "frame-picked",
      "resize-file": "resize-picked",
      "gif-file": "gif-picked",
      "compress-file": "compress-picked",
      "convert-file": "convert-picked",
      "crop-file": "crop-picked",
      "editor-file": "editor-picked",
      "pdf-files": "pdf-picked",
      "passport-file": "passport-picked",
      "exif-file": "exif-picked",
      "redact-file": "redact-picked",
      "beautify-file": "beautify-picked",
      "idcard-front-file": "idcard-front-picked",
      "idcard-back-file": "idcard-back-picked",
      "bg-file": "bg-picked"
    };
    const el = $(labelMap[inputId]);
    if (!el) return;
    if (!files || !files.length) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = files.length === 1
      ? `Selected: ${files[0].name} (${bytes(files[0].size)})`
      : `Selected: ${files.length} files`;
  }

  function withTimeout(promise, ms, message) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(message)), ms);
      })
    ]).finally(() => window.clearTimeout(timer));
  }

  function loadScript(src, test, timeoutMs = 15000) {
    if (test()) return Promise.resolve();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return Promise.reject(new Error("You appear to be offline. Connect to the internet to load this optional library."));
    }
    if (scriptLoads.has(src)) return scriptLoads.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (error) {
          scriptLoads.delete(src);
          script.remove();
          reject(error);
        } else {
          resolve();
        }
      };
      const timer = window.setTimeout(() => {
        finish(new Error("Loading the optional library timed out. Check your internet connection and retry."));
      }, timeoutMs);
      script.src = src;
      script.async = true;
      script.onload = () => test() ? finish(null) : finish(new Error("The optional library did not initialize correctly."));
      script.onerror = () => finish(new Error("Could not load the optional library. Check your internet connection and retry."));
      document.head.append(script);
    });
    scriptLoads.set(src, promise);
    return promise;
  }

  function bindCompareSlider(rangeId, afterLayerId, dividerId) {
    const range = $(rangeId);
    const layer = $(afterLayerId);
    const divider = $(dividerId);
    if (!range || !layer || !divider) return;
    const apply = () => {
      const v = Number(range.value);
      layer.style.clipPath = `inset(0 0 0 ${v}%)`;
      divider.style.left = `${v}%`;
    };
    range.addEventListener("input", apply);
    apply();
  }
  bindCompareSlider("compress-compare-range", "compress-after-layer", "compress-divider");
  bindCompareSlider("bg-compare-range", "bg-after-layer", "bg-divider");

  // Drag-and-drop wiring for all upload-drop zones
  document.querySelectorAll(".upload-drop[data-drop-for]").forEach((zone) => {
    const input = $(zone.dataset.dropFor);
    if (!input) return;
    ["dragenter", "dragover"].forEach((name) => {
      zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.add("is-dragging"); });
    });
    ["dragleave", "drop"].forEach((name) => {
      zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.remove("is-dragging"); });
    });
    zone.addEventListener("drop", (e) => {
      const dropped = e.dataTransfer && e.dataTransfer.files;
      if (!dropped || !dropped.length) return;
      const transfer = new DataTransfer();
      Array.from(input.multiple ? dropped : [dropped[0]]).forEach((f) => transfer.items.add(f));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });

  // Ctrl+V Clipboard image paste into active image tool
  window.addEventListener("paste", (event) => {
    if (!activeTool || !IMAGE_PASTE_TARGETS[activeTool]) return;
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return;
    const imageFiles = [];
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].type && items[i].type.startsWith("image/")) {
        const f = items[i].getAsFile();
        if (f) imageFiles.push(new File([f], `pasted-image-${Date.now()}.png`, { type: f.type || "image/png" }));
      }
    }
    if (!imageFiles.length) return;
    const input = $(IMAGE_PASTE_TARGETS[activeTool]);
    if (!input) return;
    const transfer = new DataTransfer();
    if (input.multiple && input.files) {
      Array.from(input.files).forEach((existing) => transfer.items.add(existing));
    }
    (input.multiple ? imageFiles : [imageFiles[0]]).forEach((f) => transfer.items.add(f));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  function loadVideo(input, video, messageId, onMetadata) {
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      setPickedLabel(input.id, input.files);
      if (!file) return;
      if (file.size > MAX_VIDEO_BYTES) {
        status(messageId, "This video is larger than 150 MB. Choose a shorter or smaller file to protect your device's memory.", true);
        input.value = "";
        setPickedLabel(input.id, null);
        return;
      }
      if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
        status(messageId, "Choose a supported video file (MP4, WebM or MOV).", true);
        input.value = "";
        setPickedLabel(input.id, null);
        return;
      }
      const isLargeVideo = file.size >= WARN_VIDEO_BYTES;
      const largeWarning = isLargeVideo ? `Large video (${bytes(file.size)}). Processing may be slow on mobile devices (max 150 MB).` : "";
      const oldUrl = mediaUrls.get(video);
      if (oldUrl) revokeUrl(oldUrl);
      const url = createObjectUrl(file);
      mediaUrls.set(video, url);
      video.src = url;
      video.load();
      video.hidden = false;
      status(messageId, largeWarning || "Loading video metadata…");
      video.onloadedmetadata = () => {
        if (!Number.isFinite(video.duration) || !video.videoWidth || !video.videoHeight) {
          status(messageId, "This video has unavailable metadata. Try a supported MP4 or WebM file.", true);
          return;
        }
        status(messageId, largeWarning);
        if (onMetadata) onMetadata(file);
      };
      video.onerror = () => status(messageId, "This video codec is not supported by your browser. Try a recent Chrome, Edge or Firefox with an MP4 or WebM file.", true);
    });
  }

  function loadImageFile(file) {
    if (!file) return Promise.reject(new Error("Choose an image first."));
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
      return Promise.reject(new Error("Choose a supported image file."));
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return Promise.reject(new Error("This image is larger than 50 MB. Choose a smaller image for a smooth edit."));
    }
    const url = createObjectUrl(file);
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth * image.naturalHeight > 60000000) {
          revokeUrl(url);
          reject(new Error("This image has too many pixels for a safe browser edit. Resize it and try again."));
          return;
        }
        revokeUrl(url);
        resolve({ image, file });
      };
      image.onerror = () => {
        revokeUrl(url);
        reject(new Error("The image could not be decoded by this browser."));
      };
      image.src = url;
    });
  }

  function loadImage(input) {
    const file = input.files && input.files[0];
    return loadImageFile(file);
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("This browser cannot export that image format.")), type, quality);
    });
  }

  function seek(video, time) {
    if (Math.abs(video.currentTime - time) < 0.02) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const done = () => { cleanup(); resolve(); };
      const fail = () => { cleanup(); reject(new Error("The video could not seek to that time. Try a different file.")); };
      const cleanup = () => {
        video.removeEventListener("seeked", done);
        video.removeEventListener("error", fail);
      };
      video.addEventListener("seeked", done, { once: true });
      video.addEventListener("error", fail, { once: true });
      video.currentTime = Math.max(0, Math.min(time, video.duration));
    });
  }

  function recorderType(kind) {
    if (typeof MediaRecorder === "undefined") throw new Error("This browser does not support media recording. Try a recent Chrome, Edge or Firefox.");
    const preferred = kind === "audio"
      ? ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
      : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const type = preferred.find((mime) => MediaRecorder.isTypeSupported(mime));
    if (!type && MediaRecorder.isTypeSupported) throw new Error("Your browser cannot export this recording format. Try a recent browser with WebM codec support.");
    return type ? { mimeType: type } : {};
  }

  function recordRange(video, start, end, mute, audioOnly, playbackRate) {
    const capture = video.captureStream || video.mozCaptureStream;
    if (!capture) return Promise.reject(new Error("This browser cannot capture video. Try a recent Chrome, Edge or Firefox."));
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > video.duration) {
      return Promise.reject(new Error("Choose a valid start and end within the video's duration."));
    }
    return seek(video, start).then(() => new Promise(async (resolve, reject) => {
      let stream;
      const wasMuted = video.muted;
      const previousRate = video.playbackRate;
      const chunks = [];
      try {
        video.muted = Boolean(mute);
        video.playbackRate = playbackRate || 1;
        const source = capture.call(video);
        stream = audioOnly ? new MediaStream(source.getAudioTracks()) : source;
        if (!stream.getTracks().length) throw new Error(audioOnly ? "This video has no audio track to extract." : "The browser could not capture this video.");
        const recorder = new MediaRecorder(stream, recorderType(audioOnly ? "audio" : "video"));
        recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
        recorder.onerror = () => {
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
          reject(new Error("The browser could not encode this media. Try another supported codec."));
        };
        recorder.onstop = () => {
          video.pause();
          video.muted = wasMuted;
          video.playbackRate = previousRate;
          stream.getTracks().forEach((track) => track.stop());
          resolve(new Blob(chunks, { type: recorder.mimeType || (audioOnly ? "audio/webm" : "video/webm") }));
        };
        recorder.start();
        await video.play();
        const tick = () => {
          if (video.error) { video.pause(); if (recorder.state !== "inactive") recorder.stop(); return; }
          if (video.ended || video.currentTime >= end) { video.pause(); if (recorder.state !== "inactive") recorder.stop(); }
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      } catch (error) {
        video.pause();
        video.muted = wasMuted;
        video.playbackRate = previousRate;
        if (stream) stream.getTracks().forEach((track) => track.stop());
        reject(error);
      }
    }));
  }

  // Hash routing + Lobby switching
  function resetToLobby(updateHash = true) {
    activeTool = null;
    toolStage.hidden = true;
    lobbyNodes.forEach((node) => { node.hidden = false; });
    if (updateHash && location.hash && TOOL_IDS.includes(location.hash.slice(1))) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openTool(name, updateHash = true) {
    const panel = $(`panel-${name}`);
    if (!panel) return;
    activeTool = name;
    lobbyNodes.forEach((node) => { node.hidden = true; });
    document.querySelectorAll(".tool-panel").forEach((node) => { node.hidden = node !== panel; });
    toolStage.hidden = false;
    $("active-tool-title").textContent = panel.dataset.title || "TrimDock Tool";
    if (updateHash && location.hash !== `#${name}`) {
      history.replaceState(null, "", `#${name}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.openTrimDockTool = openTool;

  function handleHashRoute() {
    const id = location.hash ? location.hash.slice(1) : "";
    if (TOOL_IDS.includes(id)) {
      openTool(id, false);
    } else if (!id && activeTool) {
      resetToLobby(false);
    }
  }
  window.addEventListener("hashchange", handleHashRoute);
  handleHashRoute();

  // Hardware back button support via @capacitor/app on native Android
  function initHardwareBackButton() {
    const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!isCapacitorNative() || !appPlugin || typeof appPlugin.addListener !== "function") return;
    appPlugin.addListener("backButton", () => {
      if (activeTool || !toolStage.hidden) {
        resetToLobby(true);
      } else if (typeof appPlugin.exitApp === "function") {
        appPlugin.exitApp();
      }
    });
  }
  initHardwareBackButton();

  document.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => openTool(button.dataset.tool));
  });
  $("back-home").addEventListener("click", () => {
    resetToLobby(true);
    history.replaceState(null, "", location.pathname + location.search);
  });
  document.querySelectorAll(".tool-nav a").forEach((link) => {
    link.addEventListener("click", () => {
      resetToLobby(false);
    });
  });

  // Copy shareable Tool Link button
  const copyLinkBtn = $("copy-tool-link");
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", async () => {
      const shareUrl = activeTool ? `${location.origin}${location.pathname}#${activeTool}` : location.href;
      const oldText = copyLinkBtn.innerHTML;
      try {
        await navigator.clipboard.writeText(shareUrl);
        copyLinkBtn.textContent = "Link copied!";
      } catch (_e) {
        const temp = document.createElement("input");
        temp.value = shareUrl;
        document.body.append(temp);
        temp.select();
        try { document.execCommand("copy"); copyLinkBtn.textContent = "Link copied!"; } catch (_e2) { copyLinkBtn.textContent = "Copy failed"; }
        temp.remove();
      }
      window.setTimeout(() => { copyLinkBtn.innerHTML = oldText; }, 1800);
    });
  }

  // 2. Custom Range Cut
  const trimVideo = $("trim-video");
  loadVideo($("trim-file"), trimVideo, "trim-status", () => {
    const hint = $("trim-hint");
    if (hint) hint.hidden = true;
    $("trim-export").disabled = false;
    const D = trimVideo.duration;
    const maxFloor = Math.floor(D);
    const maxAttr = Math.max(1, maxFloor);
    $("trim-start-range").max = maxAttr;
    $("trim-start").max = maxAttr;
    $("trim-end").max = maxAttr;
    $("trim-end-range").max = maxAttr;

    // Set custom input max and auto-adjust value when presets are disabled
    const customInput = $("trim-custom");
    if (customInput) {
      customInput.max = maxAttr;
      // If presets are disabled and UI auto-switches to Custom, adjust value
      if (!$("trim-start").disabled && !$("trim-end").disabled) {
        const autoValue = Math.max(1, Math.floor(D / 2));
        customInput.value = autoValue > maxAttr ? maxAttr : autoValue;
      }
    }

    $("trim-end").value = Math.min(maxFloor, 6).toFixed(1);
    $("trim-end-range").value = $("trim-end").value;
  });
  [["trim-start", "trim-start-range"], ["trim-end", "trim-end-range"]].forEach(([numberId, rangeId]) => {
    $(numberId).addEventListener("input", () => {
      $(rangeId).value = $(numberId).value;
      const start = Number($("trim-start").value);
      const end = Number($("trim-end").value);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start && trimVideo.src) {
        trimVideo.currentTime = start;
        status("trim-status", `Preview range ${start.toFixed(1)}–${end.toFixed(1)} seconds.`);
      }
    });
    $(rangeId).addEventListener("input", () => {
      $(numberId).value = $(rangeId).value;
      $(numberId).dispatchEvent(new Event("input"));
    });
  });
  trimVideo.addEventListener("timeupdate", () => {
    const end = Number($("trim-end").value);
    if (!trimVideo.paused && trimVideo.currentTime >= end) {
      trimVideo.pause();
      trimVideo.currentTime = Number($("trim-start").value);
    }
  });
  function clampCustomValue() {
    const customInput = $("trim-custom");
    const trimStart = Number($("trim-start").value);
    const trimEnd = Number($("trim-end").value);
    const maxAllowed = Math.max(1, Math.floor(trimVideo.duration));
    if (!customInput) return;

    let value = Number(customInput.value);
    if (!Number.isFinite(value)) value = 15;

    // Clamp to max allowed
    if (value > maxAllowed) {
      value = maxAllowed;
      showToast(`Max length is ${maxAllowed}s for this video.`);
    }

    // Ensure value is at least 1
    value = Math.max(1, value);

    // If custom value would produce only 1 clip (end - start <= custom), adjust
    if (Number.isFinite(trimStart) && Number.isFinite(value) && value <= trimEnd - trimStart) {
      // Keep the value but show warning
    }

    customInput.value = value;
  }

  $("trim-custom").addEventListener("input", clampCustomValue);
  $("trim-custom").addEventListener("change", clampCustomValue);

  $("trim-export").addEventListener("click", async () => {
    const button = $("trim-export");
    button.disabled = true;
    try {
      const start = Number($("trim-start").value);
      const end = Number($("trim-end").value);
      const customInput = $("trim-custom");
      const customValue = customInput ? Number(customInput.value) : null;
      const maxAllowed = Math.max(1, Math.floor(trimVideo.duration));

      // Validate: ensure we produce at least 2 clips
      if (customValue !== null && Number.isFinite(customValue)) {
        // If custom length is set, ensure end - start produces at least 2 clips
        const clipsCount = Math.max(2, Math.ceil((end - start) / customValue));
        if (clipsCount < 2) {
          showToast(`Custom length too long for selected range. Need at least 2 clips.`);
          button.disabled = !trimVideo.src;
          return;
        }
      }

      const blob = await recordRange(trimVideo, start, end, $("trim-mute").checked, false);
      const trimOut = safeName($("trim-file").files[0], `trim-${start}-${end}`, blob.type.includes("mp4") ? "mp4" : "webm");
      const saved = await download(blob, trimOut);
      status("trim-status", saved && saved.mode === "native" ? `Saved ${trimOut} to ${saved.location} · ${bytes(blob.size)}.` : `Exported ${blob.type.split(";")[0]} · ${bytes(blob.size)}.`);
    } catch (error) {
      status("trim-status", error.message || "Could not export this range.", true);
    } finally {
      button.disabled = !trimVideo.src;
    }
  });

  // 3. Speed, Mute & Audio
  const audioVideo = $("audio-video");
  loadVideo($("audio-file"), audioVideo, "audio-status", () => {
    $("audio-video-export").disabled = false;
    $("audio-export").disabled = false;
  });
  $("audio-speed").addEventListener("change", () => { audioVideo.playbackRate = Number($("audio-speed").value); });
  $("audio-mute").addEventListener("change", () => { audioVideo.muted = $("audio-mute").checked; });
  $("audio-video-export").addEventListener("click", async () => {
    const button = $("audio-video-export");
    button.disabled = true;
    try {
      if (!audioVideo.src || !Number.isFinite(audioVideo.duration)) throw new Error("Choose a video first.");
      const file = $("audio-file").files[0];
      if (file.size > MAX_VIDEO_BYTES || audioVideo.duration > 180) throw new Error("Speed export is limited to videos under 150 MB and 3 minutes for mobile memory safety.");
      const rate = Number($("audio-speed").value);
      const blob = await recordRange(audioVideo, 0, audioVideo.duration, $("audio-mute").checked, false, rate);
      await download(blob, safeName(file, `speed-${rate}x`, "webm"));
      status("audio-status", `Video exported at ${rate}× speed · ${bytes(blob.size)}.`);
    } catch (error) {
      status("audio-status", error.message || "Could not export this video at the selected speed.", true);
    } finally {
      button.disabled = !audioVideo.src;
    }
  });
  $("audio-export").addEventListener("click", async () => {
    const button = $("audio-export");
    button.disabled = true;
    try {
      if (!audioVideo.src || !Number.isFinite(audioVideo.duration)) throw new Error("Choose a video first.");
      const file = $("audio-file").files[0];
      if (file.size > 100 * 1024 * 1024 || audioVideo.duration > 180) throw new Error("Audio extraction is limited to videos under 100 MB and 3 minutes for mobile memory safety.");
      const format = $("audio-format").value;
      let blob;
      if (format === "wav") {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error("WAV conversion is not supported in this browser.");
        const context = new AudioContextClass();
        const decoded = await context.decodeAudioData(await file.arrayBuffer());
        const channels = Math.min(decoded.numberOfChannels, 2);
        const frames = decoded.length;
        const buffer = new ArrayBuffer(44 + frames * channels * 2);
        const view = new DataView(buffer);
        const write = (offset, text) => { for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i)); };
        write(0, "RIFF"); view.setUint32(4, buffer.byteLength - 8, true); write(8, "WAVEfmt "); view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, decoded.sampleRate, true);
        view.setUint32(28, decoded.sampleRate * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, frames * channels * 2, true);
        const channelData = Array.from({ length: channels }, (_, index) => decoded.getChannelData(index));
        let offset = 44;
        for (let frame = 0; frame < frames; frame += 1) {
          for (let channel = 0; channel < channels; channel += 1) {
            const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
            view.setInt16(offset, sample < 0 ? sample * 32768 : sample * 32767, true);
            offset += 2;
          }
        }
        blob = new Blob([buffer], { type: "audio/wav" });
        await context.close();
      } else {
        blob = await recordRange(audioVideo, 0, audioVideo.duration, false, true);
      }
      await download(blob, safeName(file, "audio", format === "wav" ? "wav" : "webm"));
      status("audio-status", `Audio exported · ${bytes(blob.size)}.`);
    } catch (error) {
      status("audio-status", error.message || "Could not extract audio from this video.", true);
    } finally {
      button.disabled = !audioVideo.src;
    }
  });

  // 4. Frame Grabber
  const frameVideo = $("frame-video");
  loadVideo($("frame-file"), frameVideo, "frame-status", () => {
    $("frame-time").max = frameVideo.duration;
    $("frame-save").disabled = false;
    $("frame-zip").disabled = true;
    frameBlobs = [];
    $("frame-list").replaceChildren();
    framePreviewUrls.forEach((url) => revokeUrl(url));
    framePreviewUrls.length = 0;
  });
  $("frame-time").addEventListener("input", () => { if (frameVideo.src) frameVideo.currentTime = Number($("frame-time").value); });
  frameVideo.addEventListener("timeupdate", () => { $("frame-time").value = frameVideo.currentTime; });
  $("frame-save").addEventListener("click", async () => {
    try {
      if (!frameVideo.videoWidth) throw new Error("Choose a video first.");
      const canvas = document.createElement("canvas");
      canvas.width = frameVideo.videoWidth;
      canvas.height = frameVideo.videoHeight;
      canvas.getContext("2d").drawImage(frameVideo, 0, 0);
      const type = $("frame-format").value;
      const blob = await canvasBlob(canvas, type, 0.95);
      const ext = type === "image/png" ? "png" : "jpg";
      const filename = `frame-${String(frameBlobs.length + 1).padStart(3, "0")}.${ext}`;
      frameBlobs.push({ blob, filename });
      $("frame-zip").disabled = false;
      await download(blob, filename);
      const image = document.createElement("img");
      image.alt = `Captured frame ${frameBlobs.length}`;
      const previewUrl = createObjectUrl(blob);
      framePreviewUrls.push(previewUrl);
      image.src = previewUrl;
      $("frame-list").append(image);
      status("frame-status", `Captured frame ${frameBlobs.length} · ${bytes(blob.size)}.`);
    } catch (error) {
      status("frame-status", error.message || "Could not capture this frame.", true);
    }
  });
  $("frame-zip").addEventListener("click", async () => {
    try {
      if (!frameBlobs.length) throw new Error("Capture at least one frame first.");
      status("frame-status", "Loading ZIP support…");
      await loadScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", () => typeof window.JSZip === "function");
      const zip = new window.JSZip();
      frameBlobs.forEach(({ blob, filename }) => zip.file(filename, blob));
      await download(await zip.generateAsync({ type: "blob", compression: "STORE" }), "trimdock-frames.zip");
      status("frame-status", `Downloaded ${frameBlobs.length} frame${frameBlobs.length === 1 ? "" : "s"} in a ZIP.`);
    } catch (error) {
      status("frame-status", error.message || "Could not create the ZIP archive.", true);
    }
  });

  // 5. Resize, Rotate & Compress
  const resizeVideo = $("resize-video");
  const resizeCanvas = document.createElement("canvas");
  loadVideo($("resize-file"), resizeVideo, "resize-status", (file) => {
    $("resize-export").disabled = false;
    $("resize-meta").textContent = `${resizeVideo.videoWidth}×${resizeVideo.videoHeight} · ${resizeVideo.duration.toFixed(1)} sec · ${bytes(file.size)} · ${file.type || "video"}`;
  });
  $("resize-export").addEventListener("click", async () => {
    const button = $("resize-export");
    button.disabled = true;
    let recorder;
    let combined;
    try {
      if (!resizeVideo.videoWidth) throw new Error("Choose a video first.");
      if (resizeVideo.duration > 180 || $("resize-file").files[0].size > MAX_VIDEO_BYTES) throw new Error("For device safety, resize export is limited to videos under 150 MB and 3 minutes.");
      const limit = $("resize-size").value === "original" ? Infinity : Number($("resize-size").value);
      const scale = Number.isFinite(limit) && resizeVideo.videoHeight > limit ? limit / resizeVideo.videoHeight : 1;
      const baseWidth = Math.max(1, Math.round(resizeVideo.videoWidth * scale));
      const baseHeight = Math.max(1, Math.round(resizeVideo.videoHeight * scale));
      const angle = Number($("resize-rotation").value);
      const rotated = angle % 180 !== 0;
      resizeCanvas.width = rotated ? baseHeight : baseWidth;
      resizeCanvas.height = rotated ? baseWidth : baseHeight;
      const ctx = resizeCanvas.getContext("2d");
      const canvasStream = resizeCanvas.captureStream(24);
      const capture = resizeVideo.captureStream || resizeVideo.mozCaptureStream;
      if (capture) capture.call(resizeVideo).getAudioTracks().forEach((track) => canvasStream.addTrack(track));
      combined = canvasStream;
      const chunks = [];
      recorder = new MediaRecorder(combined, recorderType("video"));
      recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
      const completed = new Promise((resolve, reject) => {
        recorder.onerror = () => reject(new Error("The browser could not encode this video. Try another codec."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
      });
      await seek(resizeVideo, 0);
      recorder.start();
      await resizeVideo.play();
      const draw = () => {
        ctx.clearRect(0, 0, resizeCanvas.width, resizeCanvas.height);
        ctx.save();
        ctx.translate(resizeCanvas.width / 2, resizeCanvas.height / 2);
        ctx.rotate(angle * Math.PI / 180);
        ctx.scale($("resize-flip").checked ? -1 : 1, 1);
        ctx.drawImage(resizeVideo, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
        ctx.restore();
        status("resize-status", `Processing ${resizeVideo.currentTime.toFixed(1)} / ${resizeVideo.duration.toFixed(1)} sec…`);
        if (!resizeVideo.ended && resizeVideo.currentTime < resizeVideo.duration) requestAnimationFrame(draw);
        else if (recorder.state !== "inactive") recorder.stop();
      };
      requestAnimationFrame(draw);
      const blob = await completed;
      await download(blob, safeName($("resize-file").files[0], "edited", "webm"));
      status("resize-status", `Video exported · ${bytes(blob.size)}.`);
    } catch (error) {
      status("resize-status", error.message || "Could not transform this video.", true);
    } finally {
      resizeVideo.pause();
      if (recorder && recorder.state !== "inactive") recorder.stop();
      if (combined) combined.getTracks().forEach((track) => track.stop());
      button.disabled = !resizeVideo.src;
    }
  });

  // 6. Short Video to GIF
  const gifVideo = $("gif-video");
  loadVideo($("gif-file"), gifVideo, "gif-status", () => {
    $("gif-export").disabled = false;
  });
  $("gif-export").addEventListener("click", async () => {
    const button = $("gif-export");
    button.disabled = true;
    let workerUrl;
    try {
      if (!gifVideo.videoWidth) throw new Error("Choose a video first.");
      const start = Number($("gif-start").value);
      const duration = Number($("gif-length").value);
      if (!Number.isFinite(start) || start < 0 || start + duration > gifVideo.duration) throw new Error("Choose a start time that leaves at least the selected 2–5 seconds in the video.");
      if ($("gif-file").files[0].size > 100 * 1024 * 1024) throw new Error("GIF conversion is limited to source videos under 100 MB for mobile memory safety.");
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("You appear to be offline. Connect to the internet to load the GIF encoder.");
      }
      status("gif-status", "Loading GIF encoder…");
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js", () => typeof window.GIF === "function");
      const factor = Math.min(1, 320 / gifVideo.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(gifVideo.videoWidth * factor));
      canvas.height = Math.max(1, Math.round(gifVideo.videoHeight * factor));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const workerController = typeof AbortController === "function" ? new AbortController() : null;
      const workerTimer = workerController ? window.setTimeout(() => workerController.abort(), 15000) : null;
      let workerResponse;
      try {
        workerResponse = await fetch("https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js", workerController ? { signal: workerController.signal } : undefined);
      } catch (_fetchErr) {
        throw new Error("Loading the GIF encoder worker timed out or failed. Check your connection and retry.");
      } finally {
        if (workerTimer !== null) window.clearTimeout(workerTimer);
      }
      if (!workerResponse.ok) throw new Error("Could not load the GIF encoder worker.");
      workerUrl = createObjectUrl(new Blob([await workerResponse.text()], { type: "application/javascript" }));
      const gif = new window.GIF({ workers: 2, quality: 15, width: canvas.width, height: canvas.height, workerScript: workerUrl });
      const frames = Math.round(duration * 8);
      for (let index = 0; index < frames; index += 1) {
        await seek(gifVideo, start + index / 8);
        ctx.drawImage(gifVideo, 0, 0, canvas.width, canvas.height);
        gif.addFrame(ctx, { copy: true, delay: 125 });
        status("gif-status", `Preparing frame ${index + 1} of ${frames}…`);
      }
      const blob = await new Promise((resolve, reject) => {
        gif.on("progress", (progress) => status("gif-status", `Encoding GIF ${Math.round(progress * 100)}%…`));
        gif.on("finished", resolve);
        try { gif.render(); } catch (error) { reject(error); }
      });
      await download(blob, safeName($("gif-file").files[0], `${duration}-second`, "gif"));
      status("gif-status", `GIF exported · ${bytes(blob.size)}.`);
    } catch (error) {
      status("gif-status", error.message || "Could not create a GIF from this video.", true);
    } finally {
      gifVideo.pause();
      if (workerUrl) revokeUrl(workerUrl);
      button.disabled = !gifVideo.src;
    }
  });

  // 7. Photo Compressor (Exact KB target + Format + Before/After Slider + Batch ZIP)
  $("compress-quality").value = loadPref("compress_quality", "80");
  $("compress-quality-label").textContent = `${$("compress-quality").value}%`;
  $("compress-format").value = loadPref("compress_format", "image/jpeg");
  $("compress-quality").addEventListener("input", () => {
    $("compress-quality-label").textContent = `${$("compress-quality").value}%`;
    savePref("compress_quality", $("compress-quality").value);
  });
  $("compress-format").addEventListener("change", () => savePref("compress_format", $("compress-format").value));
  const clearExamChips = () => document.querySelectorAll(".exam-chip").forEach((c) => c.classList.remove("active"));
  document.querySelectorAll(".exam-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      clearExamChips();
      document.querySelectorAll(".kb-chip").forEach((c) => c.classList.remove("active"));
      const kb = chip.dataset.examKb || "";
      const label = chip.dataset.examLabel || "Exam preset";
      $("compress-target").value = kb;
      chip.classList.add("active");
      document.querySelectorAll(`.kb-chip[data-kb="${kb}"]`).forEach((c) => c.classList.add("active"));
      status("compress-status", `Preset applied: ${label} → target set to ${kb} KB.`);
    });
  });
  document.querySelectorAll(".kb-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      clearExamChips();
      document.querySelectorAll(".kb-chip").forEach((c) => c.classList.remove("active"));
      $("compress-target").value = chip.dataset.kb;
      if (chip.dataset.kb) chip.classList.add("active");
    });
  });
  $("compress-target").addEventListener("input", () => {
    clearExamChips();
    document.querySelectorAll(".kb-chip").forEach((c) => c.classList.remove("active"));
  });
  let lastCompressExport = null;
  $("compress-file").addEventListener("change", () => {
    const files = $("compress-file").files;
    setPickedLabel("compress-file", files);
    $("compress-export").disabled = !files || !files.length;
    $("compress-compare-box").hidden = true;
    lastCompressExport = null;
    const compressShareBtn = $("compress-share");
    if (compressShareBtn) {
      compressShareBtn.hidden = true;
      compressShareBtn.disabled = true;
    }
    const maxW = Number($("compress-max-width") ? $("compress-max-width").value : 0) || 0;
    const maxMsg = maxW > 0 ? ` (max ${maxW}px)` : "";
    status("compress-status", files && files.length > 1 ? `${Math.min(files.length, 30)} photos ready for batch compression${maxMsg} (ZIP).` : (files && files.length ? "Photo ready. Click Compress & download." : ""));
  });

  async function compressOneFile(file, quality, mimeType, targetKb, maxWidth = 0) {
    const { image } = await loadImageFile(file);
    const canvas = $("compress-canvas");
    let w = image.naturalWidth;
    let h = image.naturalHeight;
    if (maxWidth > 0 && w > maxWidth) {
      h = Math.max(1, Math.round(h * (maxWidth / w)));
      w = maxWidth;
    }
    const drawToCanvas = (cw, ch) => {
      canvas.width = Math.max(1, Math.round(cw));
      canvas.height = Math.max(1, Math.round(ch));
      const ctx = canvas.getContext("2d");
      if (mimeType === "image/jpeg") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    };

    const targetBytes = targetKb > 0 ? targetKb * 1024 : 0;
    const encodeType = targetBytes > 0 ? "image/jpeg" : mimeType;
    const drawToCanvasType = (cw, ch) => {
      canvas.width = Math.max(1, Math.round(cw));
      canvas.height = Math.max(1, Math.round(ch));
      const ctx = canvas.getContext("2d");
      if (encodeType === "image/jpeg") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    };

    drawToCanvasType(w, h);
    let q = targetBytes > 0 ? 0.92 : quality;
    let blob = await canvasBlob(canvas, encodeType, q);

    if (targetBytes > 0 && blob.size > targetBytes) {
      // Binary-search JPEG quality in [0.15, 0.92] to get as close as possible <= targetBytes
      let low = 0.15;
      let high = 0.92;
      let bestBlob = null;
      let bestQ = 0.15;

      for (let i = 0; i < 7; i += 1) {
        const mid = Number(((low + high) / 2).toFixed(3));
        const candidate = await canvasBlob(canvas, "image/jpeg", mid);
        if (candidate.size <= targetBytes) {
          bestBlob = candidate;
          bestQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }

      if (bestBlob) {
        blob = bestBlob;
        q = bestQ;
      } else {
        // Even lowest JPEG quality (0.15) exceeded target: step down dimensions 0.85x per pass (up to 6 passes)
        q = 0.15;
        blob = await canvasBlob(canvas, "image/jpeg", 0.15);
        for (let pass = 1; pass <= 6 && blob.size > targetBytes; pass += 1) {
          const scale = Math.pow(0.85, pass);
          drawToCanvasType(w * scale, h * scale);
          const minQBlob = await canvasBlob(canvas, "image/jpeg", 0.15);
          if (minQBlob.size < blob.size) blob = minQBlob;
          if (minQBlob.size <= targetBytes) {
            // Refine quality slightly upward at this smaller dimension to stay close under target
            let sLow = 0.15;
            let sHigh = 0.75;
            let sBest = minQBlob;
            let sBestQ = 0.15;
            for (let j = 0; j < 4; j += 1) {
              const sMid = Number(((sLow + sHigh) / 2).toFixed(3));
              const sCand = await canvasBlob(canvas, "image/jpeg", sMid);
              if (sCand.size <= targetBytes) {
                sBest = sCand;
                sBestQ = sMid;
                sLow = sMid;
              } else {
                sHigh = sMid;
              }
            }
            blob = sBest;
            q = sBestQ;
            break;
          }
        }
      }
    }
    const ext = encodeType.split("/")[1].replace("jpeg", "jpg");
    return { blob, ext, usedQuality: Math.round(q * 100), originalUrl: createObjectUrl(file) };
  }

  $("compress-export").addEventListener("click", async () => {
    const button = $("compress-export");
    const files = Array.from($("compress-file").files || []);
    if (!files.length) return;
    button.disabled = true;
    try {
      const quality = Number($("compress-quality").value) / 100;
      const mimeType = $("compress-format").value;
      const maxWidth = Number($("compress-max-width") ? $("compress-max-width").value : 0) || 0;
      const rawTarget = Number($("compress-target").value);
      const targetKb = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.min(2000, Math.max(5, Math.round(rawTarget))) : 0;
      if (targetKb > 0 && String(targetKb) !== $("compress-target").value) {
        $("compress-target").value = String(targetKb);
      }
      if (files.length === 1) {
        const res = await compressOneFile(files[0], quality, mimeType, targetKb, maxWidth);
        const afterUrl = createObjectUrl(res.blob);
        $("compress-before-img").src = res.originalUrl;
        $("compress-after-img").src = afterUrl;
        $("compress-compare-box").hidden = false;
        const compressFilename = safeName(files[0], targetKb ? `${targetKb}kb` : "compressed", res.ext);
        lastCompressExport = { blob: res.blob, filename: compressFilename };
        const compressShareBtn = $("compress-share");
        if (compressShareBtn) {
          compressShareBtn.hidden = false;
          compressShareBtn.disabled = false;
        }
        await download(res.blob, compressFilename, { tool: "Photo Compressor", origSize: files[0].size });
        const targetMsg = targetKb ? ` · target ${targetKb} KB ${res.blob.size <= targetKb * 1024 ? "met ✓" : "(closest possible)"}` : "";
        status("compress-status", `Original: ${bytes(files[0].size)} → Compressed: ${bytes(res.blob.size)} (${res.usedQuality}% quality${targetMsg}).`);
      } else {
        const batchFiles = files.slice(0, 30);
        const progWrap = $("compress-batch-progress-wrap");
        const progBar = $("compress-batch-progress");
        if (progWrap && progBar) {
          progWrap.hidden = false;
          progBar.max = batchFiles.length;
          progBar.value = 0;
        }
        const entries = [];
        let totalOrig = 0;
        let totalComp = 0;
        for (let i = 0; i < batchFiles.length; i += 1) {
          totalOrig += batchFiles[i].size;
          status("compress-status", `Processing ${i + 1}/${batchFiles.length}…`);
          const res = await compressOneFile(batchFiles[i], quality, mimeType, targetKb, maxWidth);
          totalComp += res.blob.size;
          entries.push({ filename: safeName(batchFiles[i], targetKb ? `${targetKb}kb` : "compressed", res.ext), blob: res.blob });
          revokeUrl(res.originalUrl);
          if (progBar) progBar.value = i + 1;
        }
        const zipBlob = await buildOfflineZipBlob(entries);
        lastCompressExport = { blob: zipBlob, filename: "trimdock-batch-compressed.zip" };
        const compressShareBtn = $("compress-share");
        if (compressShareBtn) {
          compressShareBtn.hidden = false;
          compressShareBtn.disabled = false;
        }
        await download(zipBlob, "trimdock-batch-compressed.zip", { tool: "Photo Compressor", origSize: totalOrig });
        const savedBytes = Math.max(0, totalOrig - totalComp);
        const savedPct = totalOrig > 0 ? Math.round((savedBytes / totalOrig) * 100) : 0;
        const limitNote = files.length > 30 ? " (capped at 30)" : "";
        status("compress-status", `Processed ${batchFiles.length} images${limitNote}: ${bytes(totalOrig)} → ${bytes(totalComp)} (Saved ${bytes(savedBytes)} / ${savedPct}%).`);
      }
    } catch (error) {
      status("compress-status", error.message || "Could not compress this image.", true);
    } finally {
      button.disabled = !files.length;
    }
  });
  const compressShareBtn = $("compress-share");
  if (compressShareBtn) {
    compressShareBtn.addEventListener("click", async () => {
      if (!lastCompressExport) return;
      compressShareBtn.disabled = true;
      try {
        await shareExportBlob(lastCompressExport.blob, lastCompressExport.filename, "Compressed Photo");
      } finally {
        compressShareBtn.disabled = !lastCompressExport;
      }
    });
  }

  // 8. Photo Format Converter (Single + Batch ZIP)
  $("convert-format").value = loadPref("convert_format", "image/jpeg");
  $("convert-format").addEventListener("change", () => savePref("convert_format", $("convert-format").value));
  $("convert-file").addEventListener("change", () => {
    const files = $("convert-file").files;
    setPickedLabel("convert-file", files);
    $("convert-export").disabled = !files || !files.length;
    status("convert-status", files && files.length > 1 ? `${files.length} photos ready for batch ZIP conversion.` : (files && files.length ? "Photo ready." : ""));
  });
  $("convert-export").addEventListener("click", async () => {
    const button = $("convert-export");
    const files = Array.from($("convert-file").files || []);
    if (!files.length) return;
    button.disabled = true;
    try {
      const type = $("convert-format").value;
      const ext = type.split("/")[1].replace("jpeg", "jpg");
      const convertOne = async (file) => {
        const { image } = await loadImageFile(file);
        const canvas = $("convert-canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        else ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
        const blob = await canvasBlob(canvas, type, 0.92);
        return blob;
      };
      if (files.length === 1) {
        const blob = await convertOne(files[0]);
        await download(blob, safeName(files[0], "converted", ext));
        status("convert-status", `Converted to ${ext.toUpperCase()} · ${bytes(blob.size)}.`);
      } else {
        status("convert-status", "Loading ZIP support…");
        await loadScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", () => typeof window.JSZip === "function");
        const zip = new window.JSZip();
        for (let i = 0; i < files.length; i += 1) {
          status("convert-status", `Converting ${i + 1} of ${files.length}…`);
          const blob = await convertOne(files[i]);
          zip.file(safeName(files[i], "converted", ext), blob);
        }
        await download(await zip.generateAsync({ type: "blob", compression: "STORE" }), `trimdock-converted-${ext}.zip`);
        status("convert-status", `Converted ${files.length} photos to ${ext.toUpperCase()} (ZIP).`);
      }
    } catch (error) {
      status("convert-status", error.message || "Could not convert this image.", true);
    } finally {
      button.disabled = !files.length;
    }
  });

  // 9. Social & DP Cropper (Zoom + Offset + Reels/Shorts Safe Zone Guide)
  $("crop-preset").value = loadPref("crop_preset", "9:16");
  function renderCropPreview() {
    if (!cropSourceImage) return;
    const [ratioW, ratioH] = $("crop-preset").value.split(":").map(Number);
    const ratio = ratioW / ratioH;
    const zoom = Number($("crop-zoom").value);
    const ox = Number($("crop-ox").value) / 100;
    const oy = Number($("crop-oy").value) / 100;
    $("crop-zoom-label").textContent = `${zoom.toFixed(2)}×`;
    $("crop-ox-label").textContent = `${Math.round(ox * 100)}%`;
    $("crop-oy-label").textContent = `${Math.round(oy * 100)}%`;

    const iw = cropSourceImage.naturalWidth;
    const ih = cropSourceImage.naturalHeight;
    let baseW = iw, baseH = ih;
    if (iw / ih > ratio) baseW = ih * ratio;
    else baseH = iw / ratio;
    const sw = baseW / zoom;
    const sh = baseH / zoom;
    const maxShiftX = (iw - sw) / 2;
    const maxShiftY = (ih - sh) / 2;
    const sx = Math.max(0, Math.min(iw - sw, (iw - sw) / 2 + maxShiftX * ox * 2));
    const sy = Math.max(0, Math.min(ih - sh, (ih - sh) / 2 + maxShiftY * oy * 2));

    const max = 1400;
    const scale = Math.min(1, max / Math.max(sw, sh));
    const canvas = $("crop-canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    canvas.getContext("2d").drawImage(cropSourceImage, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    $("crop-preview-wrap").hidden = false;
    $("crop-safe-svg").hidden = !$("crop-safe-zone").checked;
  }
  $("crop-file").addEventListener("change", async () => {
    setPickedLabel("crop-file", $("crop-file").files);
    try {
      const { image } = await loadImage($("crop-file"));
      cropSourceImage = image;
      $("crop-export").disabled = false;
      renderCropPreview();
      status("crop-status", "Adjust zoom or position, then click Crop & download.");
    } catch (error) {
      status("crop-status", error.message || "Could not open this photo.", true);
    }
  });
  ["crop-preset", "crop-zoom", "crop-ox", "crop-oy", "crop-safe-zone"].forEach((id) => {
    $(id).addEventListener("input", () => {
      if (id === "crop-preset") savePref("crop_preset", $(id).value);
      renderCropPreview();
    });
    $(id).addEventListener("change", renderCropPreview);
  });
  $("crop-export").addEventListener("click", async () => {
    try {
      if (!cropSourceImage) throw new Error("Choose a photo first.");
      renderCropPreview();
      const [rw, rh] = $("crop-preset").value.split(":").map(Number);
      const blob = await canvasBlob($("crop-canvas"), "image/jpeg", 0.94);
      await download(blob, safeName($("crop-file").files[0], `crop-${rw}x${rh}`, "jpg"));
      status("crop-status", `Cropped to ${rw}:${rh} · ${bytes(blob.size)}.`);
    } catch (error) {
      status("crop-status", error.message || "Could not crop this image.", true);
    }
  });

  // 10. Thumbnail & Watermark Editor
  $("editor-color").value = loadPref("editor_color", "#ffffff");
  $("editor-color-hex").textContent = $("editor-color").value;
  $("editor-outline").value = loadPref("editor_outline", "2");
  $("editor-pill").checked = loadPref("editor_pill", "true") === "true";

  $("editor-color").addEventListener("input", () => {
    $("editor-color-hex").textContent = $("editor-color").value;
    savePref("editor_color", $("editor-color").value);
  });
  $("editor-size").addEventListener("input", () => { $("editor-size-label").textContent = `${$("editor-size").value}%`; });
  $("editor-opacity").addEventListener("input", () => { $("editor-opacity-label").textContent = `${$("editor-opacity").value}%`; });
  $("editor-outline").addEventListener("change", () => savePref("editor_outline", $("editor-outline").value));
  $("editor-pill").addEventListener("change", () => savePref("editor_pill", $("editor-pill").checked));
  $("editor-safe-zone").addEventListener("change", () => { $("editor-safe-svg").hidden = !$("editor-safe-zone").checked; });

  $("editor-file").addEventListener("change", async () => {
    setPickedLabel("editor-file", $("editor-file").files);
    try {
      const { image } = await loadImage($("editor-file"));
      editorSourceImage = image;
      $("editor-preview").disabled = false;
      $("editor-export").disabled = false;
      await drawEditor();
      status("editor-status", "Ready! Edit text, size, color or position and preview anytime.");
    } catch (error) {
      status("editor-status", error.message || "Could not load this image.", true);
    }
  });

  async function drawEditor() {
    if (!editorSourceImage) throw new Error("Choose a photo or captured frame first.");
    const canvas = $("editor-canvas");
    const scale = Math.min(1, 1800 / Math.max(editorSourceImage.naturalWidth, editorSourceImage.naturalHeight));
    canvas.width = Math.round(editorSourceImage.naturalWidth * scale);
    canvas.height = Math.round(editorSourceImage.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(editorSourceImage, 0, 0, canvas.width, canvas.height);
    const text = $("editor-text").value.trim();
    const logoFile = $("editor-logo").files[0];
    const opacity = Number($("editor-opacity").value) / 100;
    if (text) {
      const sizePct = Number($("editor-size").value) / 100;
      const fontSize = Math.max(18, Math.round(canvas.width * sizePct));
      const pos = $("editor-position").value;
      const x = canvas.width * 0.06;
      const y = pos === "top" ? canvas.height * 0.14 : (pos === "center" ? canvas.height * 0.5 : canvas.height * 0.86);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.font = `700 ${fontSize}px sans-serif`;
      ctx.textBaseline = "middle";
      const width = Math.min(ctx.measureText(text).width, canvas.width - x * 2);
      if ($("editor-pill").checked) {
        ctx.fillStyle = "rgba(10, 10, 18, .74)";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - 12, y - fontSize * 0.75, width + 24, fontSize * 1.5, 10);
        else ctx.rect(x - 12, y - fontSize * 0.75, width + 24, fontSize * 1.5);
        ctx.fill();
      }
      const outline = Number($("editor-outline").value);
      if (outline) {
        ctx.lineWidth = outline * Math.max(1, scale * 1.2);
        ctx.strokeStyle = "rgba(0, 0, 0, .9)";
        ctx.strokeText(text, x, y, canvas.width - 2 * x);
      }
      ctx.fillStyle = $("editor-color").value;
      ctx.fillText(text, x, y, canvas.width - 2 * x);
      ctx.restore();
    }
    if (logoFile) {
      const { image: logo } = await loadImageFile(logoFile);
      const limit = Math.min(canvas.width * 0.18, canvas.height * 0.18);
      const logoScale = Math.min(limit / logo.naturalWidth, limit / logo.naturalHeight, 1);
      const width = logo.naturalWidth * logoScale;
      const height = logo.naturalHeight * logoScale;
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.drawImage(logo, canvas.width - width - canvas.width * 0.05, canvas.height - height - canvas.height * 0.05, width, height);
      ctx.restore();
    }
    $("editor-preview-wrap").hidden = false;
    $("editor-safe-svg").hidden = !$("editor-safe-zone").checked;
    return canvas;
  }
  $("editor-preview").addEventListener("click", async () => {
    try { await drawEditor(); status("editor-status", "Preview updated."); }
    catch (error) { status("editor-status", error.message || "Could not preview this image.", true); }
  });
  $("editor-use-frame").addEventListener("click", () => {
    if (!frameBlobs.length) { status("editor-status", "Capture a video frame first, then use it here.", true); return; }
    const latest = frameBlobs[frameBlobs.length - 1];
    const transfer = new DataTransfer();
    transfer.items.add(new File([latest.blob], latest.filename, { type: latest.blob.type }));
    $("editor-file").files = transfer.files;
    $("editor-file").dispatchEvent(new Event("change", { bubbles: true }));
  });
  $("editor-export").addEventListener("click", async () => {
    try {
      const canvas = await drawEditor();
      const blob = await canvasBlob(canvas, "image/png");
      await download(blob, safeName($("editor-file").files[0], "text-edit", "png"));
      status("editor-status", `Image downloaded · ${bytes(blob.size)}.`);
    } catch (error) {
      status("editor-status", error.message || "Could not export this image.", true);
    }
  });

  // 11. Image to PDF (Page Size, Orientation, Margins, Reorder)
  $("pdf-size").value = loadPref("pdf_size", "a4");
  $("pdf-orientation").value = loadPref("pdf_orientation", "portrait");
  $("pdf-margin").value = loadPref("pdf_margin", "18");
  ["pdf-size", "pdf-orientation", "pdf-margin"].forEach((id) => {
    $(id).addEventListener("change", () => savePref(id.replace("-", "_"), $(id).value));
  });

  function renderPdfList() {
    const list = $("pdf-list");
    list.replaceChildren();
    $("pdf-export").disabled = pdfItems.length === 0;
    pdfItems.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "pdf-item";
      const img = document.createElement("img");
      img.src = item.url;
      img.alt = item.file.name;
      const name = document.createElement("span");
      name.className = "pdf-item-name";
      name.textContent = `${index + 1}. ${item.file.name}`;
      const btns = document.createElement("div");
      btns.className = "pdf-item-btns";
      const up = document.createElement("button");
      up.type = "button"; up.textContent = "↑"; up.title = "Move up"; up.disabled = index === 0;
      up.addEventListener("click", () => {
        const tmp = pdfItems[index - 1];
        pdfItems[index - 1] = pdfItems[index];
        pdfItems[index] = tmp;
        renderPdfList();
      });
      const down = document.createElement("button");
      down.type = "button"; down.textContent = "↓"; down.title = "Move down"; down.disabled = index === pdfItems.length - 1;
      down.addEventListener("click", () => {
        const tmp = pdfItems[index + 1];
        pdfItems[index + 1] = pdfItems[index];
        pdfItems[index] = tmp;
        renderPdfList();
      });
      const remove = document.createElement("button");
      remove.type = "button"; remove.textContent = "✕"; remove.title = "Remove";
      remove.addEventListener("click", () => {
        revokeUrl(item.url);
        pdfItems.splice(index, 1);
        renderPdfList();
      });
      btns.append(up, down, remove);
      row.append(img, name, btns);
      list.append(row);
    });
  }
  let lastPdfBlob = null;
  $("pdf-files").addEventListener("change", () => {
    const files = Array.from($("pdf-files").files || []);
    setPickedLabel("pdf-files", files);
    pdfItems.forEach((it) => revokeUrl(it.url));
    pdfItems = files.filter((f) => f.type.startsWith("image/") && f.size <= MAX_IMAGE_BYTES).map((file) => ({
      id: pdfIdCounter++,
      file,
      url: createObjectUrl(file)
    }));
    lastPdfBlob = null;
    const pdfShareBtn = $("pdf-share");
    if (pdfShareBtn) {
      pdfShareBtn.hidden = true;
      pdfShareBtn.disabled = true;
    }
    renderPdfList();
    status("pdf-status", pdfItems.length ? `${pdfItems.length} image(s) ready. Reorder if needed, then click Create PDF.` : "");
  });
  $("pdf-export").addEventListener("click", async () => {
    const button = $("pdf-export");
    button.disabled = true;
    try {
      if (!pdfItems.length) throw new Error("Select at least one image first.");
      status("pdf-status", "Loading PDF library…");
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", () => Boolean(window.jspdf && window.jspdf.jsPDF));
      const { jsPDF } = window.jspdf;
      const sizeOpt = $("pdf-size").value;
      const orientOpt = $("pdf-orientation").value;
      const margin = Number($("pdf-margin").value) || 0;
      let pdf;
      for (let i = 0; i < pdfItems.length; i += 1) {
        const { image } = await loadImageFile(pdfItems[i].file);
        const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = await canvasBlob(canvas, "image/jpeg", 0.92);
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Could not read one of the selected images."));
          reader.readAsDataURL(data);
        });
        if (sizeOpt === "fit") {
          const w = 595.28;
          const h = w * canvas.height / canvas.width;
          if (!pdf) pdf = new jsPDF({ orientation: w > h ? "landscape" : "portrait", unit: "pt", format: [w, h], compress: true });
          else pdf.addPage([w, h], w > h ? "landscape" : "portrait");
          pdf.addImage(dataUrl, "JPEG", margin, margin, Math.max(10, w - margin * 2), Math.max(10, h - margin * 2), undefined, "FAST");
        } else {
          if (!pdf) pdf = new jsPDF({ orientation: orientOpt, unit: "pt", format: sizeOpt, compress: true });
          else pdf.addPage(sizeOpt, orientOpt);
          const pw = pdf.internal.pageSize.getWidth();
          const ph = pdf.internal.pageSize.getHeight();
          const availW = Math.max(10, pw - margin * 2);
          const availH = Math.max(10, ph - margin * 2);
          const fit = Math.min(availW / canvas.width, availH / canvas.height);
          const iw = canvas.width * fit;
          const ih = canvas.height * fit;
          pdf.addImage(dataUrl, "JPEG", (pw - iw) / 2, (ph - ih) / 2, iw, ih, undefined, "FAST");
        }
        status("pdf-status", `Adding image ${i + 1} of ${pdfItems.length}…`);
      }
      const blob = pdf.output("blob");
      lastPdfBlob = blob;
      const pdfShareBtn = $("pdf-share");
      if (pdfShareBtn) {
        pdfShareBtn.hidden = false;
        pdfShareBtn.disabled = false;
      }
      await download(blob, "trimdock-images.pdf");
      status("pdf-status", `PDF created with ${pdfItems.length} image(s) · ${bytes(blob.size)}.`);
    } catch (error) {
      status("pdf-status", error.message || "Could not create the PDF.", true);
    } finally {
      button.disabled = pdfItems.length === 0;
    }
  });
  const pdfShareBtn = $("pdf-share");
  if (pdfShareBtn) {
    pdfShareBtn.addEventListener("click", async () => {
      if (!lastPdfBlob) return;
      pdfShareBtn.disabled = true;
      try {
        await shareExportBlob(lastPdfBlob, "trimdock-images.pdf", "TrimDock PDF");
      } finally {
        pdfShareBtn.disabled = !lastPdfBlob;
      }
    });
  }

  // Pure-JS 100% offline PDF 1.4 builder for JPEG-encoded canvases (zero CDN)
  function buildJpegPdfBlob(pages) {
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];
    const pushStr = (s) => {
      const b = enc.encode(s);
      chunks.push(b);
      offset += b.length;
    };
    const pushBytes = (b) => {
      chunks.push(b);
      offset += b.length;
    };
    const dataUrlToBytes = (dataUrl) => {
      const b64 = dataUrl.split(",")[1] || "";
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
      return arr;
    };

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    const pageObjIds = [];
    let nextId = 3; // 1 = Catalog, 2 = Pages

    const prepared = pages.map((p) => {
      const jpegBytes = dataUrlToBytes(p.canvas.toDataURL("image/jpeg", 0.92));
      const imgId = nextId++;
      const contentId = nextId++;
      const pageId = nextId++;
      pageObjIds.push(pageId);
      return { ...p, jpegBytes, imgId, contentId, pageId };
    });

    offsets[1] = offset;
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    offsets[2] = offset;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`);

    for (const p of prepared) {
      const wPt = Number(p.pageWidthPt.toFixed(2));
      const hPt = Number(p.pageHeightPt.toFixed(2));
      offsets[p.imgId] = offset;
      pushStr(`${p.imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.canvas.width} /Height ${p.canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`);
      pushBytes(p.jpegBytes);
      pushStr("\nendstream\nendobj\n");

      const contentStream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets[p.contentId] = offset;
      pushStr(`${p.contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

      offsets[p.pageId] = offset;
      pushStr(`${p.pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${p.imgId} 0 R >> >> /Contents ${p.contentId} 0 R >>\nendobj\n`);
    }

    const xrefOffset = offset;
    const totalObjs = nextId;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i += 1) {
      pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  // 12. Passport / Visa Photo + Print Grid Sheet (US 2x2", India 35x45mm, Exam Strip, Face Guide)
  const PASSPORT_PRESETS = {
    us: { label: "US 2x2 in", wPx: 600, hPx: 600, ratio: 1, exam: false },
    in: { label: "India 35x45 mm", wPx: 413, hPx: 531, ratio: 35 / 45, exam: false },
    exam: { label: "Exam Form", wPx: 413, hPx: 531, ratio: 35 / 45, exam: true }
  };
  let passportZoom = 1;
  let passportPanX = 0;
  let passportPanY = 0;
  let passportDragging = false;
  let passportDragStart = null;

  $("passport-preset").value = loadPref("passport_preset", "in");
  $("passport-layout").value = loadPref("passport_layout", "4x6-8");

  function syncPassportExamFields() {
    const preset = $("passport-preset").value;
    $("passport-exam-fields").hidden = preset !== "exam";
  }
  syncPassportExamFields();

  function getPassportCropBox() {
    const preset = PASSPORT_PRESETS[$("passport-preset").value] || PASSPORT_PRESETS.in;
    const iw = passportSourceImage.naturalWidth;
    const ih = passportSourceImage.naturalHeight;
    const photoRatio = preset.exam ? (35 / 38) : preset.ratio;
    let baseW = iw;
    let baseH = iw / photoRatio;
    if (baseH > ih) {
      baseH = ih;
      baseW = ih * photoRatio;
    }
    const sw = baseW / passportZoom;
    const sh = baseH / passportZoom;
    const maxOffsetX = Math.max(0, (iw - sw) / 2);
    const maxOffsetY = Math.max(0, (ih - sh) / 2);
    passportPanX = Math.max(-maxOffsetX, Math.min(maxOffsetX, passportPanX));
    passportPanY = Math.max(-maxOffsetY, Math.min(maxOffsetY, passportPanY));
    const sx = (iw - sw) / 2 + passportPanX;
    const sy = (ih - sh) * 0.35 + passportPanY;
    return {
      sx: Math.max(0, Math.min(iw - sw, sx)),
      sy: Math.max(0, Math.min(ih - sh, sy)),
      sw,
      sh,
      preset
    };
  }

  function renderPassportCropPreview() {
    if (!passportSourceImage) return;
    const cropCanvas = $("passport-crop-canvas");
    const { sx, sy, sw, sh, preset } = getPassportCropBox();
    const cw = 280;
    const ch = Math.round(cw / preset.ratio);
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    const ctx = cropCanvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);

    const stripH = preset.exam ? Math.round(ch * 0.16) : 0;
    const imgH = ch - stripH;
    ctx.drawImage(passportSourceImage, sx, sy, sw, sh, 0, 0, cw, imgH);

    if (preset.exam) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, imgH, cw, stripH);
      const name = ($("passport-exam-name").value || "").trim();
      const dt = ($("passport-exam-date").value || "").trim();
      ctx.fillStyle = "#111111";
      ctx.textAlign = "center";
      ctx.font = `bold ${Math.max(10, Math.round(stripH * 0.34))}px sans-serif`;
      if (name && dt) {
        ctx.fillText(name.slice(0, 26), cw / 2, imgH + stripH * 0.44);
        ctx.fillText(dt.slice(0, 20), cw / 2, imgH + stripH * 0.84);
      } else {
        ctx.fillText((name || dt || "NAME & DATE STRIP").slice(0, 28), cw / 2, imgH + stripH * 0.64);
      }
    }

    // Translucent face-guide overlay (preview only, never baked into export)
    ctx.save();
    ctx.strokeStyle = "rgba(165, 119, 255, 0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cw / 2, imgH * 0.46, cw * 0.25, imgH * 0.31, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(110, 231, 183, 0.65)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cw * 0.2, imgH * 0.43);
    ctx.lineTo(cw * 0.8, imgH * 0.43);
    ctx.stroke();
    ctx.restore();
  }

  function drawSinglePassportTile(ctx, x, y, w, h) {
    const { sx, sy, sw, sh, preset } = getPassportCropBox();
    const stripH = preset.exam ? Math.round(h * 0.16) : 0;
    const imgH = h - stripH;
    ctx.drawImage(passportSourceImage, sx, sy, sw, sh, x, y, w, imgH);
    if (preset.exam) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y + imgH, w, stripH);
      const name = ($("passport-exam-name").value || "").trim();
      const dt = ($("passport-exam-date").value || "").trim();
      if (name || dt) {
        ctx.fillStyle = "#111111";
        ctx.textAlign = "center";
        ctx.font = `bold ${Math.max(12, Math.round(stripH * 0.36))}px sans-serif`;
        if (name && dt) {
          ctx.fillText(name.slice(0, 28), x + w / 2, y + imgH + stripH * 0.45);
          ctx.fillText(dt.slice(0, 22), x + w / 2, y + imgH + stripH * 0.86);
        } else {
          ctx.fillText((name || dt).slice(0, 28), x + w / 2, y + imgH + stripH * 0.65);
        }
      }
    }
  }

  function renderPassportSheet() {
    if (!passportSourceImage) return;
    renderPassportCropPreview();
    const layout = $("passport-layout").value;
    const preset = PASSPORT_PRESETS[$("passport-preset").value] || PASSPORT_PRESETS.in;
    const drawBorder = $("passport-border").checked;
    const canvas = $("passport-canvas");
    const ctx = canvas.getContext("2d");

    if (layout === "single") {
      canvas.width = preset.wPx;
      canvas.height = preset.hPx;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawSinglePassportTile(ctx, 0, 0, canvas.width, canvas.height);
      if (drawBorder) {
        ctx.strokeStyle = "#999999";
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
      }
      canvas.hidden = false;
      return;
    }

    const [sheet, copiesStr] = layout.split("-");
    const copies = Number(copiesStr);
    const sheetW = sheet === "a4" ? 2480 : 1800;
    const sheetH = sheet === "a4" ? 3508 : 1200;
    canvas.width = sheetW;
    canvas.height = sheetH;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sheetW, sheetH);

    let cols = 4, rows = 2;
    if (sheet === "4x6" && copies === 4) { cols = preset.ratio === 1 ? 2 : 4; rows = preset.ratio === 1 ? 2 : 1; }
    else if (sheet === "4x6" && copies === 8) { cols = 4; rows = 2; }
    else if (sheet === "a4" && copies === 8) { cols = 4; rows = 2; }
    else if (sheet === "a4" && copies === 12) { cols = 4; rows = 3; }

    const gap = Math.round(sheetW * 0.02);
    const padX = Math.round(sheetW * 0.04);
    const padY = Math.round(sheetH * 0.05);
    const maxCellW = (sheetW - padX * 2 - gap * (cols - 1)) / cols;
    const maxCellH = (sheetH - padY * 2 - gap * (rows - 1)) / rows;
    let cellW = maxCellW;
    let cellH = cellW / preset.ratio;
    if (cellH > maxCellH) { cellH = maxCellH; cellW = cellH * preset.ratio; }
    const totalW = cols * cellW + (cols - 1) * gap;
    const totalH = rows * cellH + (rows - 1) * gap;
    const startX = (sheetW - totalW) / 2;
    const startY = (sheetH - totalH) / 2;

    let drawn = 0;
    for (let r = 0; r < rows && drawn < copies; r += 1) {
      for (let c = 0; c < cols && drawn < copies; c += 1) {
        const x = startX + c * (cellW + gap);
        const y = startY + r * (cellH + gap);
        drawSinglePassportTile(ctx, x, y, cellW, cellH);
        if (drawBorder) {
          ctx.strokeStyle = "#888888";
          ctx.lineWidth = Math.max(2, Math.round(sheetW * 0.0018));
          ctx.strokeRect(x, y, cellW, cellH);
        }
        drawn += 1;
      }
    }
    canvas.hidden = false;
  }

  const passportCropCanvas = $("passport-crop-canvas");
  if (passportCropCanvas) {
    passportCropCanvas.addEventListener("pointerdown", (e) => {
      if (!passportSourceImage) return;
      passportDragging = true;
      passportDragStart = { x: e.clientX, y: e.clientY, panX: passportPanX, panY: passportPanY };
      passportCropCanvas.setPointerCapture(e.pointerId);
    });
    passportCropCanvas.addEventListener("pointermove", (e) => {
      if (!passportDragging || !passportDragStart || !passportSourceImage) return;
      const scale = Math.max(1, passportSourceImage.naturalWidth / 280) / passportZoom;
      passportPanX = passportDragStart.panX - (e.clientX - passportDragStart.x) * scale;
      passportPanY = passportDragStart.panY - (e.clientY - passportDragStart.y) * scale;
      renderPassportSheet();
    });
    const endDrag = () => { passportDragging = false; passportDragStart = null; };
    passportCropCanvas.addEventListener("pointerup", endDrag);
    passportCropCanvas.addEventListener("pointercancel", endDrag);
  }
  $("passport-zoom").addEventListener("input", () => {
    passportZoom = Number($("passport-zoom").value) || 1;
    $("passport-zoom-val").textContent = `${passportZoom.toFixed(2).replace(/\.00$/, ".0")}×`;
    renderPassportSheet();
  });
  $("passport-reset-crop").addEventListener("click", () => {
    passportZoom = 1;
    passportPanX = 0;
    passportPanY = 0;
    $("passport-zoom").value = "1";
    $("passport-zoom-val").textContent = "1.0×";
    renderPassportSheet();
  });

  $("passport-file").addEventListener("change", async () => {
    setPickedLabel("passport-file", $("passport-file").files);
    try {
      const { image } = await loadImage($("passport-file"));
      passportSourceImage = image;
      passportZoom = 1;
      passportPanX = 0;
      passportPanY = 0;
      $("passport-zoom").value = "1";
      $("passport-zoom-val").textContent = "1.0×";
      $("passport-crop-wrap").hidden = false;
      $("passport-export-png").disabled = false;
      $("passport-export-pdf").disabled = false;
      if ($("passport-share")) $("passport-share").disabled = false;
      renderPassportSheet();
      status("passport-status", "Passport preview ready! Drag to center face, then export PNG or PDF.");
    } catch (error) {
      status("passport-status", error.message || "Could not load this photo.", true);
    }
  });
  ["passport-preset", "passport-layout", "passport-border"].forEach((id) => {
    $(id).addEventListener("change", () => {
      if (id === "passport-preset") { savePref("passport_preset", $(id).value); syncPassportExamFields(); }
      if (id === "passport-layout") savePref("passport_layout", $(id).value);
      renderPassportSheet();
    });
  });
  ["passport-exam-name", "passport-exam-date"].forEach((id) => {
    $(id).addEventListener("input", () => renderPassportSheet());
  });
  $("passport-export-png").addEventListener("click", async () => {
    try {
      if (!passportSourceImage) throw new Error("Choose a portrait photo first.");
      renderPassportSheet();
      const blob = await canvasBlob($("passport-canvas"), "image/png");
      await download(blob, `passport-${$("passport-preset").value}-${$("passport-layout").value}.png`);
      status("passport-status", `PNG exported · ${bytes(blob.size)}.`);
    } catch (error) {
      status("passport-status", error.message || "Could not export PNG.", true);
    }
  });
  $("passport-export-pdf").addEventListener("click", async () => {
    const button = $("passport-export-pdf");
    button.disabled = true;
    try {
      if (!passportSourceImage) throw new Error("Choose a portrait photo first.");
      renderPassportSheet();
      const layout = $("passport-layout").value;
      const canvas = $("passport-canvas");
      let pageWidthPt = 432;
      let pageHeightPt = 288;
      if (layout.startsWith("a4")) {
        pageWidthPt = 595.28;
        pageHeightPt = 841.89;
      } else if (layout === "single") {
        pageWidthPt = (canvas.width / 300) * 72;
        pageHeightPt = (canvas.height / 300) * 72;
      }
      const pdfBlob = buildJpegPdfBlob([{ canvas, pageWidthPt, pageHeightPt }]);
      await download(pdfBlob, `passport-${$("passport-preset").value}-${layout}.pdf`);
      status("passport-status", `PDF exported · ${bytes(pdfBlob.size)} (100% offline)!`);
    } catch (error) {
      status("passport-status", error.message || "Could not export PDF.", true);
    } finally {
      button.disabled = !passportSourceImage;
    }
  });
  const passportShareBtn = $("passport-share");
  if (passportShareBtn) {
    passportShareBtn.addEventListener("click", async () => {
      passportShareBtn.disabled = true;
      try {
        if (!passportSourceImage) throw new Error("Choose a portrait photo first.");
        renderPassportSheet();
        const blob = await canvasBlob($("passport-canvas"), "image/png");
        const filename = `passport-${$("passport-preset").value}-${$("passport-layout").value}.png`;
        await shareExportBlob(blob, filename, "Passport Photo");
      } catch (error) {
        status("passport-status", error.message || "Could not share passport photo.", true);
      } finally {
        passportShareBtn.disabled = !passportSourceImage;
      }
    });
  }

  // 13. AI Background Remover & Changer (Strict conditional hiding + Live Compare Slider)
  function updateBgFields() {
    const mode = $("bg-mode").value;
    const solidField = $("bg-solid-field");
    const imageField = $("bg-image-field");
    const showSolid = mode === "solid";
    const showImage = mode === "image";
    solidField.hidden = !showSolid;
    solidField.style.display = showSolid ? "grid" : "none";
    solidField.classList.toggle("visible", showSolid);
    imageField.hidden = !showImage;
    imageField.style.display = showImage ? "grid" : "none";
    imageField.classList.toggle("visible", showImage);
  }
  updateBgFields();

  $("bg-color").addEventListener("input", () => {
    $("bg-color-hex").textContent = $("bg-color").value;
    renderBackground();
  });
  $("bg-mode").addEventListener("change", () => {
    updateBgFields();
    renderBackground();
  });

  $("bg-file").addEventListener("change", async () => {
    setPickedLabel("bg-file", $("bg-file").files);
    try {
      const { image } = await loadImage($("bg-file"));
      bgSourceImage = image;
      if (bgForeground && bgForeground.src.startsWith("blob:")) revokeUrl(bgForeground.src);
      bgForeground = null;
      $("bg-remove").disabled = false;
      $("bg-export").disabled = true;
      $("bg-compare-box").hidden = true;
      const canvas = $("bg-canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d").drawImage(image, 0, 0);
      canvas.hidden = false;
      status("bg-status", "Photo ready. Click Remove background to process locally.");
    } catch (error) {
      status("bg-status", error.message || "Could not open this photo.", true);
    }
  });

  $("bg-image").addEventListener("change", async () => {
    try {
      const { image } = await loadImage($("bg-image"));
      bgReplacementImage = image;
      renderBackground();
      status("bg-status", "Custom background ready.");
    } catch (error) {
      status("bg-status", error.message || "Could not open the background photo.", true);
    }
  });

  $("bg-remove").addEventListener("click", async () => {
    const button = $("bg-remove");
    const progress = $("bg-progress");
    button.disabled = true;
    progress.hidden = false;
    progress.value = 0;
    try {
      const file = $("bg-file").files[0];
      if (!bgSourceImage || !file) throw new Error("Choose a photo first.");
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("You appear to be offline. First-time AI background removal needs an internet connection to download the model.");
      }
      status("bg-status", "Loading the AI engine and model. The first download may take a little while…");
      const moduleUrl = "https://esm.sh/@imgly/background-removal@1.4.5";
      const module = await withTimeout(
        import(moduleUrl),
        25000,
        "Loading the AI engine timed out. Check your internet connection and retry."
      );
      if (typeof module.removeBackground !== "function") throw new Error("The AI background-removal engine is not available in this browser.");
      const foreground = await withTimeout(
        module.removeBackground(file, {
          progress: (_key, current, total) => {
            if (Number.isFinite(current) && Number.isFinite(total) && total > 0) progress.value = Math.max(0, Math.min(1, current / total));
            status("bg-status", "Removing the background locally…");
          }
        }),
        120000,
        "AI background removal timed out while downloading or running the model. Please retry on a faster connection or smaller photo."
      );
      bgForeground = new Image();
      bgForeground.src = createObjectUrl(foreground);
      await bgForeground.decode();
      $("bg-export").disabled = false;
      renderBackground();
      // Update live Before/After compare slider
      $("bg-before-img").src = createObjectUrl(file);
      $("bg-after-img").src = $("bg-canvas").toDataURL("image/png");
      $("bg-compare-box").hidden = false;
      $("bg-canvas").hidden = true;
      status("bg-status", "Background removed! Drag the slider to compare, pick a background, or export PNG.");
    } catch (error) {
      status("bg-status", `Could not run AI background removal. Check your connection and retry. ${error.message || ""}`.trim(), true);
    } finally {
      button.disabled = !bgSourceImage;
      progress.hidden = true;
    }
  });

  function renderBackground() {
    if (!bgForeground) return;
    const canvas = $("bg-canvas");
    canvas.width = bgForeground.naturalWidth;
    canvas.height = bgForeground.naturalHeight;
    const ctx = canvas.getContext("2d");
    const mode = $("bg-mode").value;
    if (mode === "solid") {
      ctx.fillStyle = $("bg-color").value;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (mode === "gradient") {
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, "#8b5cf6");
      gradient.addColorStop(1, "#11111b");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (mode === "image") {
      if (!bgReplacementImage) {
        status("bg-status", "Choose a custom background image first.", true);
        return;
      }
      const scale = Math.max(canvas.width / bgReplacementImage.naturalWidth, canvas.height / bgReplacementImage.naturalHeight);
      const width = bgReplacementImage.naturalWidth * scale;
      const height = bgReplacementImage.naturalHeight * scale;
      ctx.drawImage(bgReplacementImage, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }
    ctx.drawImage(bgForeground, 0, 0, canvas.width, canvas.height);
    if (!$("bg-compare-box").hidden) {
      $("bg-after-img").src = canvas.toDataURL("image/png");
    } else {
      canvas.hidden = false;
    }
  }

  $("bg-export").addEventListener("click", async () => {
    try {
      if (!bgForeground) throw new Error("Remove a background first.");
      renderBackground();
      const blob = await canvasBlob($("bg-canvas"), "image/png");
      await download(blob, safeName($("bg-file").files[0], "background-edited", "png"));
      status("bg-status", `PNG exported · ${bytes(blob.size)}.`);
    } catch (error) {
      status("bg-status", error.message || "Could not export this image.", true);
    }
  });

  // 14. Offline QR Code Maker (Self-contained ISO/IEC 18004 V1-V10 Level M Byte Mode)
  (() => {
    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    {
      let x = 1;
      for (let i = 0; i < 255; i += 1) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
    }
    const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

    function rsGenerator(degree) {
      let poly = [1];
      for (let i = 0; i < degree; i += 1) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j += 1) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
      }
      return poly;
    }

    function rsEncode(data, ecCount) {
      const gen = rsGenerator(ecCount);
      const rem = new Uint8Array(data.length + ecCount);
      rem.set(data, 0);
      for (let i = 0; i < data.length; i += 1) {
        const coef = rem[i];
        if (coef === 0) continue;
        for (let j = 0; j < gen.length; j += 1) {
          rem[i + j] ^= gfMul(gen[j], coef);
        }
      }
      return rem.slice(data.length);
    }

    // Version 1..10 Error Correction Level M block tables:
    // [totalDataBytes, ecPerBlock, g1Blocks, g1DataBytes, g2Blocks, g2DataBytes, alignCenters]
    const QR_V_TABLE = [
      null,
      [16, 10, 1, 16, 0, 0, []],
      [28, 16, 1, 28, 0, 0, [6, 18]],
      [44, 26, 1, 44, 0, 0, [6, 22]],
      [64, 18, 2, 32, 0, 0, [6, 26]],
      [86, 24, 2, 43, 0, 0, [6, 30]],
      [108, 16, 4, 27, 0, 0, [6, 34]],
      [124, 18, 4, 31, 0, 0, [6, 22, 38]],
      [154, 22, 2, 38, 2, 39, [6, 24, 42]],
      [182, 22, 3, 36, 2, 37, [6, 26, 46]],
      [216, 26, 4, 43, 1, 44, [6, 28, 50]]
    ];

    function bchFormatInfo(mask) {
      // ECC Level M = 00
      const data = mask & 7;
      let val = data << 10;
      for (let i = 14; i >= 10; i -= 1) {
        if ((val >>> i) & 1) val ^= 0x537 << (i - 10);
      }
      return (((data << 10) | val) ^ 0x5412) & 0x7fff;
    }

    function bchVersionInfo(ver) {
      let val = ver << 12;
      for (let i = 17; i >= 12; i -= 1) {
        if ((val >>> i) & 1) val ^= 0x1f25 << (i - 12);
      }
      return ((ver << 12) | val) & 0x3ffff;
    }

    function maskFn(mask, r, c) {
      if (mask === 0) return (r + c) % 2 === 0;
      if (mask === 1) return r % 2 === 0;
      if (mask === 2) return c % 3 === 0;
      if (mask === 3) return (r + c) % 3 === 0;
      if (mask === 4) return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      if (mask === 5) return ((r * c) % 2) + ((r * c) % 3) === 0;
      if (mask === 6) return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }

    function penaltyScore(grid, n) {
      let score = 0;
      // Rule 1: runs of 5+
      for (let r = 0; r < n; r += 1) {
        let run = 1;
        for (let c = 1; c < n; c += 1) {
          if (grid[r][c] === grid[r][c - 1]) {
            run += 1;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else run = 1;
        }
      }
      for (let c = 0; c < n; c += 1) {
        let run = 1;
        for (let r = 1; r < n; r += 1) {
          if (grid[r][c] === grid[r - 1][c]) {
            run += 1;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else run = 1;
        }
      }
      // Rule 2: 2x2 blocks
      for (let r = 0; r < n - 1; r += 1) {
        for (let c = 0; c < n - 1; c += 1) {
          const v = grid[r][c];
          if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
        }
      }
      // Rule 4: dark ratio
      let dark = 0;
      for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (grid[r][c]) dark += 1;
      const pct = (dark * 100) / (n * n);
      score += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return score;
    }

    function encodeQRMatrix(text) {
      const encoder = new TextEncoder();
      const utf8 = encoder.encode(text);
      let ver = 0;
      for (let v = 1; v <= 10; v += 1) {
        const countBits = v <= 9 ? 8 : 16;
        const maxBits = QR_V_TABLE[v][0] * 8;
        if (4 + countBits + utf8.length * 8 <= maxBits) {
          ver = v;
          break;
        }
      }
      if (!ver) throw new Error("Text is too long for offline QR generation (max ~210 UTF-8 bytes).");

      const [totalData, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, align] = QR_V_TABLE[ver];
      const countBits = ver <= 9 ? 8 : 16;
      const bits = [];
      const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
      };
      pushBits(0b0100, 4); // Byte mode
      pushBits(utf8.length, countBits);
      for (let i = 0; i < utf8.length; i += 1) pushBits(utf8[i], 8);
      const maxBits = totalData * 8;
      const term = Math.min(4, maxBits - bits.length);
      for (let i = 0; i < term; i += 1) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);

      const dataBytes = new Uint8Array(totalData);
      for (let i = 0; i < bits.length / 8; i += 1) {
        let b = 0;
        for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i * 8 + j];
        dataBytes[i] = b;
      }
      let padIdx = 0;
      for (let i = bits.length / 8; i < totalData; i += 1) {
        dataBytes[i] = padIdx % 2 === 0 ? 0xec : 0x11;
        padIdx += 1;
      }

      // Split into blocks and compute RS EC codewords
      const dataBlocks = [];
      const ecBlocks = [];
      let offset = 0;
      for (let b = 0; b < g1Blocks; b += 1) {
        const blk = dataBytes.slice(offset, offset + g1Data);
        offset += g1Data;
        dataBlocks.push(blk);
        ecBlocks.push(rsEncode(blk, ecPerBlock));
      }
      for (let b = 0; b < g2Blocks; b += 1) {
        const blk = dataBytes.slice(offset, offset + g2Data);
        offset += g2Data;
        dataBlocks.push(blk);
        ecBlocks.push(rsEncode(blk, ecPerBlock));
      }

      // Interleave codewords
      const stream = [];
      const maxDataLen = Math.max(g1Data, g2Data);
      for (let i = 0; i < maxDataLen; i += 1) {
        for (let b = 0; b < dataBlocks.length; b += 1) {
          if (i < dataBlocks[b].length) stream.push(dataBlocks[b][i]);
        }
      }
      for (let i = 0; i < ecPerBlock; i += 1) {
        for (let b = 0; b < ecBlocks.length; b += 1) stream.push(ecBlocks[b][i]);
      }

      const n = ver * 4 + 17;
      const base = Array.from({ length: n }, () => new Array(n).fill(null));
      const reserved = Array.from({ length: n }, () => new Array(n).fill(false));

      const setMod = (r, c, v, isRes = true) => {
        if (r < 0 || r >= n || c < 0 || c >= n) return;
        base[r][c] = v ? 1 : 0;
        if (isRes) reserved[r][c] = true;
      };

      const drawFinder = (top, left) => {
        for (let dr = -1; dr <= 7; dr += 1) {
          for (let dc = -1; dc <= 7; dc += 1) {
            const rr = top + dr;
            const cc = left + dc;
            if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
            const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = inOuter && (
              dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
            );
            setMod(rr, cc, dark, true);
          }
        }
      };

      drawFinder(0, 0);
      drawFinder(0, n - 7);
      drawFinder(n - 7, 0);

      for (let i = 8; i < n - 8; i += 1) {
        setMod(6, i, i % 2 === 0, true);
        setMod(i, 6, i % 2 === 0, true);
      }

      // Alignment patterns
      if (align.length) {
        for (let i = 0; i < align.length; i += 1) {
          for (let j = 0; j < align.length; j += 1) {
            const ar = align[i];
            const ac = align[j];
            if (reserved[ar][ac]) continue;
            for (let dr = -2; dr <= 2; dr += 1) {
              for (let dc = -2; dc <= 2; dc += 1) {
                const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
                setMod(ar + dr, ac + dc, dark, true);
              }
            }
          }
        }
      }

      // Dark module & reserve format info areas
      setMod(n - 8, 8, 1, true);
      for (let i = 0; i <= 8; i += 1) {
        if (!reserved[8][i]) reserved[8][i] = true;
        if (!reserved[i][8]) reserved[i][8] = true;
      }
      for (let i = n - 8; i < n; i += 1) {
        if (!reserved[8][i]) reserved[8][i] = true;
        if (!reserved[i][8]) reserved[i][8] = true;
      }

      // Version info (V7-V10)
      if (ver >= 7) {
        const vi = bchVersionInfo(ver);
        for (let i = 0; i < 18; i += 1) {
          const bit = (vi >>> i) & 1;
          const a = Math.floor(i / 3);
          const b = n - 11 + (i % 3);
          setMod(b, a, bit, true);
          setMod(a, b, bit, true);
        }
      }

      // Place data bits in zig-zag
      const bitStream = [];
      for (let i = 0; i < stream.length; i += 1) {
        for (let b = 7; b >= 0; b -= 1) bitStream.push((stream[i] >>> b) & 1);
      }
      let bi = 0;
      let upward = true;
      for (let col = n - 1; col > 0; col -= 2) {
        if (col === 6) col -= 1;
        for (let step = 0; step < n; step += 1) {
          const r = upward ? n - 1 - step : step;
          for (let d = 0; d < 2; d += 1) {
            const c = col - d;
            if (reserved[r][c]) continue;
            base[r][c] = bi < bitStream.length ? bitStream[bi] : 0;
            bi += 1;
          }
        }
        upward = !upward;
      }

      // Evaluate all 8 masks and choose lowest penalty
      let bestGrid = null;
      let bestScore = Infinity;
      for (let mask = 0; mask < 8; mask += 1) {
        const g = base.map((row) => row.slice());
        for (let r = 0; r < n; r += 1) {
          for (let c = 0; c < n; c += 1) {
            if (!reserved[r][c] && maskFn(mask, r, c)) g[r][c] ^= 1;
          }
        }
        const fmt = bchFormatInfo(mask);
        const fBit = (k) => (fmt >>> k) & 1;
        // Top-left copy
        for (let i = 0; i <= 5; i += 1) g[8][i] = fBit(14 - i);
        g[8][7] = fBit(8);
        g[8][8] = fBit(7);
        g[7][8] = fBit(6);
        for (let i = 0; i <= 5; i += 1) g[5 - i][8] = fBit(5 - i);
        // Bottom-left & top-right copy
        for (let i = 0; i < 7; i += 1) g[n - 1 - i][8] = fBit(14 - i);
        for (let i = 0; i < 8; i += 1) g[8][n - 8 + i] = fBit(7 - i);

        const s = penaltyScore(g, n);
        if (s < bestScore) {
          bestScore = s;
          bestGrid = g;
        }
      }
      return bestGrid;
    }

    const qrMode = $("qr-mode");
    if (!qrMode) return;
    let lastQrPayload = "";
    let lastQrBlob = null;
    const qrTabs = document.querySelectorAll("#qr-tabs .qr-tab");

    function syncQrFields() {
      const m = qrMode.value;
      $("qr-url-field").hidden = m !== "url";
      $("qr-video-field").hidden = m !== "video";
      if ($("qr-wifi-field")) $("qr-wifi-field").hidden = m !== "wifi";
      if ($("qr-vcard-field")) $("qr-vcard-field").hidden = m !== "vcard";
      $("qr-upi-field").hidden = m !== "upi";
      $("qr-wa-field").hidden = m !== "whatsapp";
      $("qr-text-field").hidden = m !== "text";
      qrTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.qrMode === m));
    }
    qrMode.addEventListener("change", syncQrFields);
    qrTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        qrMode.value = tab.dataset.qrMode;
        syncQrFields();
      });
    });
    syncQrFields();

    $("qr-fg").addEventListener("input", () => {
      $("qr-fg-hex").textContent = $("qr-fg").value;
    });

    function escapeWifiField(val) {
      return String(val || "").replace(/([\\;,:])/g, "\\$1");
    }

    function buildQrPayload() {
      const m = qrMode.value;
      if (m === "url") {
        let u = ($("qr-url").value || "").trim();
        if (!u) throw new Error("Enter a website URL.");
        if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
        return u;
      }
      if (m === "video") {
        const v = ($("qr-video-url").value || "").trim();
        if (!/^https?:\/\/\S+/i.test(v)) throw new Error("Paste a valid video link starting with http:// or https://.");
        return v;
      }
      if (m === "wifi") {
        const ssid = ($("qr-wifi-ssid").value || "").trim();
        if (!ssid) throw new Error("Enter your Wi-Fi network name (SSID).");
        const enc = ($("qr-wifi-enc").value || "WPA").trim();
        const pass = ($("qr-wifi-pass").value || "").trim();
        if (enc !== "nopass" && !pass) throw new Error("Enter the Wi-Fi password or choose None (Open).");
        return `WIFI:T:${enc};S:${escapeWifiField(ssid)};P:${enc === "nopass" ? "" : escapeWifiField(pass)};;`;
      }
      if (m === "vcard") {
        const name = ($("qr-vcard-name").value || "").trim();
        const phone = ($("qr-vcard-phone").value || "").trim();
        const email = ($("qr-vcard-email").value || "").trim();
        if (!name && !phone) throw new Error("Enter at least a Name or Phone number for the contact QR.");
        const lines = ["BEGIN:VCARD", "VERSION:3.0"];
        if (name) lines.push(`FN:${name}`);
        if (phone) lines.push(`TEL:${phone}`);
        if (email) lines.push(`EMAIL:${email}`);
        lines.push("END:VCARD");
        return lines.join("\n");
      }
      if (m === "upi") {
        const pa = ($("qr-upi-id").value || "").trim();
        if (!pa || !pa.includes("@")) throw new Error("Enter a valid UPI ID (e.g. name@okaxis).");
        const pn = ($("qr-upi-name").value || "").trim();
        const am = ($("qr-upi-amount").value || "").trim();
        let uri = `upi://pay?pa=${encodeURIComponent(pa)}&cu=INR`;
        if (pn) uri += `&pn=${encodeURIComponent(pn)}`;
        if (am && Number(am) > 0) uri += `&am=${encodeURIComponent(am)}`;
        return uri;
      }
      if (m === "whatsapp") {
        const phone = ($("qr-wa-phone").value || "").replace(/[^\d]/g, "");
        if (phone.length < 7) throw new Error("Enter a valid WhatsApp number with country code.");
        const txt = ($("qr-wa-text").value || "").trim();
        return `https://wa.me/${phone}${txt ? `?text=${encodeURIComponent(txt)}` : ""}`;
      }
      const txt = ($("qr-text").value || "").trim();
      if (!txt) throw new Error("Enter text to encode.");
      return txt;
    }

    async function generateQr() {
      try {
        const payload = buildQrPayload();
        const matrix = encodeQRMatrix(payload);
        const n = matrix.length;
        const quiet = 4;
        const total = n + quiet * 2;
        const scale = Math.max(8, Math.floor(600 / total));
        const size = total * scale;
        const canvas = $("qr-canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = $("qr-fg").value || "#11111b";
        for (let r = 0; r < n; r += 1) {
          for (let c = 0; c < n; c += 1) {
            if (matrix[r][c]) {
              ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
            }
          }
        }
        lastQrPayload = payload;
        lastQrBlob = await canvasBlob(canvas, "image/png");
        $("qr-preview-wrap").hidden = false;
        $("qr-payload").textContent = payload;
        $("qr-payload").hidden = false;
        $("qr-download").disabled = false;
        if ($("qr-share")) $("qr-share").disabled = false;
        $("qr-copy-img").disabled = false;
        $("qr-copy-text").disabled = false;
        status("qr-status", `QR code ready (${size}×${size} px PNG · 100% offline).`);
      } catch (error) {
        status("qr-status", error.message || "Could not generate QR code.", true);
      }
    }

    $("qr-generate").addEventListener("click", generateQr);
    $("qr-download").addEventListener("click", async () => {
      if (!lastQrBlob) return;
      try {
        const filename = `trimdock-qr-${qrMode.value}.png`;
        await download(lastQrBlob, filename, { tool: "QR Code Maker" });
        status("qr-status", `Saved ${filename} (${bytes(lastQrBlob.size)}).`);
      } catch (error) {
        status("qr-status", error.message || "Could not save QR PNG.", true);
      }
    });
    const qrShareBtn = $("qr-share");
    if (qrShareBtn) {
      qrShareBtn.addEventListener("click", async () => {
        if (!lastQrBlob) return;
        qrShareBtn.disabled = true;
        try {
          const filename = `trimdock-qr-${qrMode.value}.png`;
          await shareExportBlob(lastQrBlob, filename, "TrimDock QR Code");
        } finally {
          qrShareBtn.disabled = !lastQrBlob;
        }
      });
    }
    $("qr-copy-img").addEventListener("click", async () => {
      if (!lastQrBlob) return;
      try {
        if (navigator.clipboard && typeof window.ClipboardItem === "function") {
          await navigator.clipboard.write([new window.ClipboardItem({ "image/png": lastQrBlob })]);
          status("qr-status", "QR PNG copied to clipboard!");
          return;
        }
        throw new Error("Clipboard image API unavailable");
      } catch (_e) {
        try {
          await navigator.clipboard.writeText(lastQrPayload);
          status("qr-status", "Image copy unavailable on this browser; copied QR text instead.");
        } catch (_e2) {
          status("qr-status", "Use Download PNG to save your QR code.", true);
        }
      }
    });
    $("qr-copy-text").addEventListener("click", async () => {
      if (!lastQrPayload) return;
      try {
        await navigator.clipboard.writeText(lastQrPayload);
        status("qr-status", "Encoded text/link copied!");
      } catch (_e) {
        status("qr-status", "Could not copy text automatically.", true);
      }
    });
  })();

  // 15. EXIF / GPS Privacy Scrubber + Risk Score
  (() => {
    let exifSourceImage = null;
    let exifSourceFile = null;
    let lastExifExport = null;

    function readAscii(view, start, len) {
      let out = "";
      for (let i = 0; i < len && start + i < view.byteLength; i += 1) {
        const c = view.getUint8(start + i);
        if (c === 0) break;
        if (c >= 32 && c < 127) out += String.fromCharCode(c);
      }
      return out.trim();
    }

    function parseIfd(view, tiffStart, ifdOffset, le) {
      const tags = new Map();
      const pos = tiffStart + ifdOffset;
      if (pos + 2 > view.byteLength) return tags;
      const count = view.getUint16(pos, le);
      for (let i = 0; i < count; i += 1) {
        const entry = pos + 2 + i * 12;
        if (entry + 12 > view.byteLength) break;
        const tag = view.getUint16(entry, le);
        const type = view.getUint16(entry + 2, le);
        const num = view.getUint32(entry + 4, le);
        const valOff = entry + 8;
        const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
        const byteLen = (typeSizes[type] || 1) * num;
        const dataPos = byteLen <= 4 ? valOff : tiffStart + view.getUint32(valOff, le);
        if (dataPos < 0 || dataPos + byteLen > view.byteLength) continue;
        if (type === 2) {
          tags.set(tag, readAscii(view, dataPos, num));
        } else if (type === 4 && num === 1) {
          tags.set(tag, view.getUint32(valOff, le));
        } else if (type === 3 && num === 1) {
          tags.set(tag, view.getUint16(valOff, le));
        } else if (type === 5 && num >= 3) {
          const vals = [];
          for (let j = 0; j < 3; j += 1) {
            const n = view.getUint32(dataPos + j * 8, le);
            const d = view.getUint32(dataPos + j * 8 + 4, le) || 1;
            vals.push(n / d);
          }
          tags.set(tag, vals);
        }
      }
      return tags;
    }

    function analyzeImageMetadata(buffer) {
      const view = new DataView(buffer);
      const findings = [];
      let score = 0;
      let hasGps = false;
      let camera = "";
      let software = "";
      let timestamp = "";
      let hasXmp = false;

      // JPEG check
      if (view.byteLength >= 4 && view.getUint16(0, false) === 0xFFD8) {
        let offset = 2;
        while (offset + 4 <= view.byteLength) {
          const marker = view.getUint16(offset, false);
          offset += 2;
          if (marker === 0xFFDA || marker === 0xFFD9) break;
          if ((marker & 0xFF00) !== 0xFF00) break;
          const segLen = view.getUint16(offset, false);
          if (segLen < 2 || offset + segLen > view.byteLength) break;
          if (marker === 0xFFE1) {
            const header = readAscii(view, offset + 2, 6);
            if (header === "Exif") {
              const tiffStart = offset + 8;
              if (tiffStart + 8 <= view.byteLength) {
                const endian = readAscii(view, tiffStart, 2);
                const le = endian === "II";
                if (endian === "II" || endian === "MM") {
                  const ifd0Offset = view.getUint32(tiffStart + 4, le);
                  const ifd0 = parseIfd(view, tiffStart, ifd0Offset, le);
                  const make = ifd0.get(0x010F) || "";
                  const model = ifd0.get(0x0110) || "";
                  camera = [make, model].filter(Boolean).join(" ").trim();
                  software = ifd0.get(0x0131) || "";
                  timestamp = ifd0.get(0x0132) || "";
                  const exifPtr = ifd0.get(0x8769);
                  if (typeof exifPtr === "number") {
                    const exifIfd = parseIfd(view, tiffStart, exifPtr, le);
                    timestamp = exifIfd.get(0x9003) || exifIfd.get(0x9004) || timestamp;
                  }
                  const gpsPtr = ifd0.get(0x8825);
                  if (typeof gpsPtr === "number") {
                    const gpsIfd = parseIfd(view, tiffStart, gpsPtr, le);
                    if (gpsIfd.size > 0) hasGps = true;
                  }
                }
              }
            } else {
              const xmpSig = readAscii(view, offset + 2, 29);
              if (xmpSig.includes("ns.adobe.com/xap")) hasXmp = true;
            }
          }
          offset += segLen;
        }
      } else if (view.byteLength >= 16 && view.getUint32(0, false) === 0x89504E47) {
        // PNG text/eXIf chunks
        let pos = 8;
        while (pos + 12 <= view.byteLength) {
          const len = view.getUint32(pos, false);
          const type = readAscii(view, pos + 4, 4);
          if (type === "eXIf" || type === "tEXt" || type === "iTXt") hasXmp = true;
          if (type === "IEND") break;
          pos += 12 + len;
        }
      }

      if (hasGps) {
        score += 50;
        findings.push("<strong>GPS location detected</strong> — exact coordinates embedded in file.");
      }
      if (camera) {
        score += 20;
        findings.push(`<strong>Camera info detected:</strong> ${camera}`);
      }
      if (timestamp) {
        score += 15;
        findings.push(`<strong>Timestamp detected:</strong> ${timestamp}`);
      }
      if (software || hasXmp) {
        score += 15;
        findings.push(`<strong>Software / XMP metadata detected:</strong> ${software || "Embedded XMP/text tags"}`);
      }
      score = Math.min(100, score);
      if (score === 0) {
        findings.push("<strong>Clean:</strong> No GPS, camera, or EXIF metadata found.");
      }
      return { score, findings };
    }

    $("exif-file").addEventListener("change", async () => {
      const files = $("exif-file").files;
      setPickedLabel("exif-file", files);
      lastExifExport = null;
      if ($("exif-share")) $("exif-share").disabled = true;
      try {
        const file = files && files[0];
        if (!file) return;
        exifSourceFile = file;
        const buf = await file.arrayBuffer();
        const { score, findings } = analyzeImageMetadata(buf);
        const { image } = await loadImage($("exif-file"));
        exifSourceImage = image;

        $("exif-risk-card").hidden = false;
        const pill = $("exif-risk-pill");
        const bar = $("exif-risk-bar");
        pill.classList.remove("low", "med", "high");
        if (score >= 60) {
          pill.classList.add("high");
          pill.textContent = `${score} / 100 · High Risk`;
          bar.style.background = "#ef4444";
        } else if (score >= 21) {
          pill.classList.add("med");
          pill.textContent = `${score} / 100 · Medium Risk`;
          bar.style.background = "#f59e0b";
        } else {
          pill.classList.add("low");
          pill.textContent = `${score} / 100 · ${score === 0 ? "Clean" : "Low Risk"}`;
          bar.style.background = "#22c55e";
        }
        bar.style.width = `${Math.max(4, score)}%`;
        const list = $("exif-findings");
        list.innerHTML = "";
        findings.forEach((f) => {
          const li = document.createElement("li");
          li.innerHTML = f;
          list.append(li);
        });

        const canvas = $("exif-canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext("2d").drawImage(image, 0, 0);
        canvas.hidden = false;
        $("exif-clean-export").disabled = false;
        status("exif-status", score > 0 ? "Metadata found! Tap Clean & Export to strip all EXIF/GPS." : "Image is already clean. You can still re-encode if needed.");
      } catch (error) {
        status("exif-status", error.message || "Could not inspect this image.", true);
      }
    });

    $("exif-clean-export").addEventListener("click", async () => {
      try {
        if (!exifSourceImage) throw new Error("Choose a photo first.");
        const mime = $("exif-format").value || "image/jpeg";
        const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
        const canvas = $("exif-canvas");
        canvas.width = exifSourceImage.naturalWidth;
        canvas.height = exifSourceImage.naturalHeight;
        canvas.getContext("2d").drawImage(exifSourceImage, 0, 0);
        const blob = await canvasBlob(canvas, mime, 0.92);
        const base = (exifSourceFile && exifSourceFile.name ? exifSourceFile.name.replace(/\.[^.]+$/, "") : "photo");
        const filename = `${base}-clean.${ext}`;
        lastExifExport = { blob, filename };
        if ($("exif-share")) $("exif-share").disabled = false;
        await download(blob, filename);
        status("exif-status", `Clean photo exported (${bytes(blob.size)}) · 0/100 Risk (All EXIF/GPS stripped)!`);
      } catch (error) {
        status("exif-status", error.message || "Could not clean & export.", true);
      }
    });

    if ($("exif-share")) {
      $("exif-share").addEventListener("click", async () => {
        if (!lastExifExport) return;
        $("exif-share").disabled = true;
        try {
          await shareExportBlob(lastExifExport.blob, lastExifExport.filename, "Cleaned Photo");
        } finally {
          $("exif-share").disabled = !lastExifExport;
        }
      });
    }
  })();

  // Shared offline PDF JPEG extractor & pure-JS STORE ZIP builder
  function extractPdfJpegBlobs(buffer) {
    const data = new Uint8Array(buffer);
    const blobs = [];
    let i = 0;
    while (i < data.length - 4) {
      if (data[i] === 0xFF && data[i + 1] === 0xD8 && data[i + 2] === 0xFF && (data[i + 3] >= 0xC0 && data[i + 3] <= 0xFE)) {
        let end = i + 4;
        let foundEoi = false;
        while (end < data.length - 1) {
          if (data[end] === 0xFF && data[end + 1] === 0xD9) {
            end += 2;
            foundEoi = true;
            break;
          }
          end += 1;
        }
        if (foundEoi && end - i > 512) {
          blobs.push(new Blob([data.subarray(i, end)], { type: "image/jpeg" }));
          i = end;
          continue;
        }
      }
      i += 1;
    }
    return blobs;
  }

  function blobToImage(blob) {
    return new Promise((resolve, reject) => {
      const url = createObjectUrl(blob);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode page image."));
      img.src = url;
    });
  }

  async function buildOfflineZipBlob(entries) {
    if (typeof window.JSZip === "function") {
      const zip = new window.JSZip();
      entries.forEach(({ filename, blob }) => zip.file(filename, blob));
      return zip.generateAsync({ type: "blob", compression: "STORE" });
    }
    const crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[i] = c >>> 0;
    }
    const crc32 = (u8) => {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < u8.length; i += 1) c = crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    };
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    for (const entry of entries) {
      const nameBytes = enc.encode(entry.filename);
      const data = new Uint8Array(await entry.blob.arrayBuffer());
      const crc = crc32(data);
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      parts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + data.length;
    }
    const centralSize = central.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...parts, ...central, eocd], { type: "application/zip" });
  }

  // 16. True Blackout PDF / KYC Redactor
  (() => {
    let redactPages = []; // Array of HTMLImageElement
    let redactPageIdx = 0;
    let redactRects = []; // Array of arrays of { x, y, w, h }
    let drawingRect = null;
    let lastRedactExport = null;

    function renderRedactCanvas() {
      const img = redactPages[redactPageIdx];
      if (!img) return;
      const canvas = $("redact-canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const pageRects = redactRects[redactPageIdx] || [];
      ctx.fillStyle = "#000000";
      pageRects.forEach((r) => ctx.fillRect(r.x, r.y, r.w, r.h));
      if (drawingRect) {
        ctx.fillStyle = "rgba(0,0,0,0.88)";
        ctx.fillRect(drawingRect.x, drawingRect.y, drawingRect.w, drawingRect.h);
        ctx.strokeStyle = "#a577ff";
        ctx.lineWidth = Math.max(2, Math.round(canvas.width * 0.002));
        ctx.strokeRect(drawingRect.x, drawingRect.y, drawingRect.w, drawingRect.h);
      }
      canvas.hidden = false;
      $("redact-undo").disabled = pageRects.length === 0;
      $("redact-clear").disabled = pageRects.length === 0;
    }

    function syncPageBar() {
      const total = redactPages.length;
      $("redact-page-bar").hidden = total <= 1;
      $("redact-page-label").textContent = `Page ${redactPageIdx + 1} of ${total}`;
      $("redact-prev-page").disabled = redactPageIdx <= 0;
      $("redact-next-page").disabled = redactPageIdx >= total - 1;
    }

    const rCanvas = $("redact-canvas");
    function getCanvasPt(e) {
      const rect = rCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * rCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * rCanvas.height
      };
    }
    let dragOrigin = null;
    rCanvas.addEventListener("pointerdown", (e) => {
      if (!redactPages[redactPageIdx]) return;
      dragOrigin = getCanvasPt(e);
      drawingRect = { x: dragOrigin.x, y: dragOrigin.y, w: 0, h: 0 };
      rCanvas.setPointerCapture(e.pointerId);
    });
    rCanvas.addEventListener("pointermove", (e) => {
      if (!dragOrigin) return;
      const pt = getCanvasPt(e);
      drawingRect = {
        x: Math.min(dragOrigin.x, pt.x),
        y: Math.min(dragOrigin.y, pt.y),
        w: Math.abs(pt.x - dragOrigin.x),
        h: Math.abs(pt.y - dragOrigin.y)
      };
      renderRedactCanvas();
    });
    const finishBox = () => {
      if (!dragOrigin || !drawingRect) return;
      if (drawingRect.w > 4 && drawingRect.h > 4) {
        if (!redactRects[redactPageIdx]) redactRects[redactPageIdx] = [];
        redactRects[redactPageIdx].push(drawingRect);
      }
      dragOrigin = null;
      drawingRect = null;
      renderRedactCanvas();
    };
    rCanvas.addEventListener("pointerup", finishBox);
    rCanvas.addEventListener("pointercancel", finishBox);

    $("redact-file").addEventListener("change", async () => {
      const files = $("redact-file").files;
      setPickedLabel("redact-file", files);
      lastRedactExport = null;
      if ($("redact-share")) $("redact-share").disabled = true;
      try {
        const file = files && files[0];
        if (!file) return;
        redactPages = [];
        redactRects = [];
        redactPageIdx = 0;

        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          status("redact-status", "Scanning PDF pages offline…");
          const buf = await file.arrayBuffer();
          const jpegBlobs = extractPdfJpegBlobs(buf);
          if (!jpegBlobs.length) {
            throw new Error("This PDF uses vector/compressed text. Take a screenshot or export page as PNG/JPG and drop it here for 100% offline blackout redaction.");
          }
          for (const b of jpegBlobs.slice(0, 20)) {
            redactPages.push(await blobToImage(b));
            redactRects.push([]);
          }
        } else {
          const { image } = await loadImage($("redact-file"));
          redactPages = [image];
          redactRects = [[]];
        }

        syncPageBar();
        renderRedactCanvas();
        $("redact-export-pdf").disabled = false;
        $("redact-export-png").disabled = false;
        status("redact-status", "Drag across sensitive text to draw permanent black boxes.");
      } catch (error) {
        status("redact-status", error.message || "Could not load document.", true);
      }
    });

    $("redact-prev-page").addEventListener("click", () => {
      if (redactPageIdx > 0) { redactPageIdx -= 1; syncPageBar(); renderRedactCanvas(); }
    });
    $("redact-next-page").addEventListener("click", () => {
      if (redactPageIdx < redactPages.length - 1) { redactPageIdx += 1; syncPageBar(); renderRedactCanvas(); }
    });
    $("redact-undo").addEventListener("click", () => {
      const arr = redactRects[redactPageIdx];
      if (arr && arr.length) { arr.pop(); renderRedactCanvas(); }
    });
    $("redact-clear").addEventListener("click", () => {
      redactRects[redactPageIdx] = [];
      renderRedactCanvas();
    });

    $("redact-export-png").addEventListener("click", async () => {
      try {
        if (!redactPages[redactPageIdx]) throw new Error("Load a document first.");
        renderRedactCanvas();
        const blob = await canvasBlob(rCanvas, "image/png");
        const filename = `redacted-page-${redactPageIdx + 1}.png`;
        lastRedactExport = { blob, filename };
        if ($("redact-share")) $("redact-share").disabled = false;
        await download(blob, filename);
        status("redact-status", `Flattened PNG exported (${bytes(blob.size)}) · Text underneath removed.`);
      } catch (error) {
        status("redact-status", error.message || "Could not export PNG.", true);
      }
    });

    $("redact-export-pdf").addEventListener("click", async () => {
      try {
        if (!redactPages.length) throw new Error("Load a document first.");
        const pagesForPdf = redactPages.map((img, idx) => {
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          ctx.fillStyle = "#000000";
          (redactRects[idx] || []).forEach((r) => ctx.fillRect(r.x, r.y, r.w, r.h));
          const maxPt = 595.28;
          const scale = maxPt / c.width;
          return { canvas: c, pageWidthPt: maxPt, pageHeightPt: c.height * scale };
        });
        const pdfBlob = buildJpegPdfBlob(pagesForPdf);
        const filename = "redacted-document.pdf";
        lastRedactExport = { blob: pdfBlob, filename };
        if ($("redact-share")) $("redact-share").disabled = false;
        await download(pdfBlob, filename);
        status("redact-status", `Flattened PDF exported (${bytes(pdfBlob.size)}) · Non-recoverable blackout!`);
      } catch (error) {
        status("redact-status", error.message || "Could not export PDF.", true);
      }
    });

    if ($("redact-share")) {
      $("redact-share").addEventListener("click", async () => {
        if (!lastRedactExport) return;
        $("redact-share").disabled = true;
        try {
          await shareExportBlob(lastRedactExport.blob, lastRedactExport.filename, "Redacted Document");
        } finally {
          $("redact-share").disabled = !lastRedactExport;
        }
      });
    }
  })();

  // 17. Screenshot Beautifier
  (() => {
    const GRADIENTS = [
      ["#667eea", "#764ba2"],
      ["#ff758c", "#ff7eb3"],
      ["#2193b0", "#6dd5ed"],
      ["#11998e", "#38ef7d"],
      ["#f7971e", "#ffd200"],
      ["#141e30", "#243b55"],
      ["#e0eafc", "#cfdef3"]
    ];
    let beautifyImg = null;
    let gradIdx = 0;

    function drawRoundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function renderBeautify() {
      if (!beautifyImg) return;
      const pad = Number($("beautify-pad").value);
      const radius = Number($("beautify-radius").value);
      const shadowMode = $("beautify-shadow").value;
      const showDots = $("beautify-dots").checked;
      $("beautify-pad-val").textContent = String(pad);
      $("beautify-radius-val").textContent = String(radius);

      const iw = beautifyImg.naturalWidth;
      const ih = beautifyImg.naturalHeight;
      const barH = showDots ? Math.max(28, Math.round(Math.min(iw, ih) * 0.045)) : 0;
      const cardW = iw;
      const cardH = ih + barH;
      const canvas = $("beautify-canvas");
      canvas.width = cardW + pad * 2;
      canvas.height = cardH + pad * 2;
      const ctx = canvas.getContext("2d");

      const [c1, c2] = GRADIENTS[gradIdx] || GRADIENTS[0];
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      if (shadowMode !== "none") {
        ctx.shadowColor = shadowMode === "deep" ? "rgba(0, 0, 0, 0.45)" : "rgba(0, 0, 0, 0.24)";
        ctx.shadowBlur = shadowMode === "deep" ? 42 : 20;
        ctx.shadowOffsetY = shadowMode === "deep" ? 20 : 10;
      }
      drawRoundRect(ctx, pad, pad, cardW, cardH, radius);
      ctx.fillStyle = "#1a1b26";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundRect(ctx, pad, pad, cardW, cardH, radius);
      ctx.clip();
      if (showDots) {
        ctx.fillStyle = "#1f2230";
        ctx.fillRect(pad, pad, cardW, barH);
        const dotR = Math.max(4, Math.round(barH * 0.19));
        const dotY = pad + barH / 2;
        const dotStart = pad + Math.max(16, Math.round(barH * 0.55));
        const gap = Math.round(dotR * 3.1);
        ["#ff5f56", "#ffbd2e", "#27c93f"].forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(dotStart + i * gap, dotY, dotR, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.drawImage(beautifyImg, pad, pad + barH, iw, ih);
      ctx.restore();
      canvas.hidden = false;
    }

    document.querySelectorAll("#beautify-swatches .swatch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        gradIdx = Number(btn.dataset.grad || 0);
        document.querySelectorAll("#beautify-swatches .swatch-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderBeautify();
      });
    });
    ["beautify-pad", "beautify-radius", "beautify-shadow", "beautify-dots"].forEach((id) => {
      $(id).addEventListener("input", renderBeautify);
      $(id).addEventListener("change", renderBeautify);
    });

    $("beautify-file").addEventListener("change", async () => {
      setPickedLabel("beautify-file", $("beautify-file").files);
      try {
        const { image } = await loadImage($("beautify-file"));
        beautifyImg = image;
        $("beautify-export").disabled = false;
        if ($("beautify-share")) $("beautify-share").disabled = false;
        renderBeautify();
        status("beautify-status", "Preview ready! Tweak padding, corners or gradient and export PNG.");
      } catch (error) {
        status("beautify-status", error.message || "Could not load screenshot.", true);
      }
    });

    $("beautify-export").addEventListener("click", async () => {
      try {
        if (!beautifyImg) throw new Error("Choose a screenshot first.");
        renderBeautify();
        const blob = await canvasBlob($("beautify-canvas"), "image/png");
        await download(blob, "trimdock-beautified.png");
        status("beautify-status", `Beautified PNG exported · ${bytes(blob.size)}.`);
      } catch (error) {
        status("beautify-status", error.message || "Could not export PNG.", true);
      }
    });

    if ($("beautify-share")) {
      $("beautify-share").addEventListener("click", async () => {
        if (!beautifyImg) return;
        $("beautify-share").disabled = true;
        try {
          renderBeautify();
          const blob = await canvasBlob($("beautify-canvas"), "image/png");
          await shareExportBlob(blob, "trimdock-beautified.png", "Beautified Screenshot");
        } finally {
          $("beautify-share").disabled = !beautifyImg;
        }
      });
    }
  })();

  // 18. ID Card Front + Back -> 1-Page Print PDF
  (() => {
    let frontImg = null;
    let backImg = null;

    function drawCardContained(ctx, img, boxX, boxY, boxW, boxH, bw, border) {
      const ratio = img.naturalWidth / img.naturalHeight;
      let w = boxW;
      let h = w / ratio;
      if (h > boxH) { h = boxH; w = h * ratio; }
      const x = boxX + (boxW - w) / 2;
      const y = boxY + (boxH - h) / 2;
      ctx.save();
      if (bw) {
        const tmp = document.createElement("canvas");
        tmp.width = Math.round(w);
        tmp.height = Math.round(h);
        const tctx = tmp.getContext("2d");
        tctx.drawImage(img, 0, 0, tmp.width, tmp.height);
        const imgData = tctx.getImageData(0, 0, tmp.width, tmp.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = Math.min(255, Math.max(0, (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] - 128) * 1.12 + 128));
          d[i] = d[i + 1] = d[i + 2] = lum;
        }
        tctx.putImageData(imgData, 0, 0);
        ctx.drawImage(tmp, x, y, w, h);
      } else {
        ctx.drawImage(img, x, y, w, h);
      }
      if (border) {
        ctx.strokeStyle = "#888888";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      }
      ctx.restore();
    }

    function renderIdCardSheet() {
      if (!frontImg && !backImg) return;
      const canvas = $("idcard-canvas");
      // A4 portrait at 150 DPI: 1240 x 1754 px
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const bw = $("idcard-bw").checked;
      const border = $("idcard-border").checked;
      // Practical ID card box (~95 x 60 mm at 150 DPI = 560 x 355 px)
      const boxW = 560;
      const boxH = 360;
      const gap = 90;
      const totalH = (frontImg && backImg) ? (boxH * 2 + gap) : boxH;
      const startY = (canvas.height - totalH) / 2;
      const boxX = (canvas.width - boxW) / 2;

      if (frontImg) drawCardContained(ctx, frontImg, boxX, startY, boxW, boxH, bw, border);
      if (backImg) {
        const y2 = frontImg ? startY + boxH + gap : startY;
        drawCardContained(ctx, backImg, boxX, y2, boxW, boxH, bw, border);
      }
      canvas.hidden = false;
    }

    function syncIdButtons() {
      const ready = Boolean(frontImg && backImg);
      $("idcard-export-pdf").disabled = !ready;
      $("idcard-export-png").disabled = !ready;
      if ($("idcard-share")) $("idcard-share").disabled = !ready;
    }

    $("idcard-front-file").addEventListener("change", async () => {
      setPickedLabel("idcard-front-file", $("idcard-front-file").files);
      try {
        const { image } = await loadImage($("idcard-front-file"));
        frontImg = image;
        renderIdCardSheet();
        syncIdButtons();
        status("idcard-status", backImg ? "Both sides ready on A4 sheet!" : "Front loaded! Now select the Back side.");
      } catch (error) {
        status("idcard-status", error.message || "Could not load front image.", true);
      }
    });

    $("idcard-back-file").addEventListener("change", async () => {
      setPickedLabel("idcard-back-file", $("idcard-back-file").files);
      try {
        const { image } = await loadImage($("idcard-back-file"));
        backImg = image;
        renderIdCardSheet();
        syncIdButtons();
        status("idcard-status", frontImg ? "Both sides ready on A4 sheet! Export 1-Page PDF." : "Back loaded! Now select the Front side.");
      } catch (error) {
        status("idcard-status", error.message || "Could not load back image.", true);
      }
    });

    ["idcard-bw", "idcard-border"].forEach((id) => {
      $(id).addEventListener("change", renderIdCardSheet);
    });

    $("idcard-export-pdf").addEventListener("click", async () => {
      try {
        if (!frontImg || !backImg) throw new Error("Choose both Front and Back photos.");
        renderIdCardSheet();
        const pdfBlob = buildJpegPdfBlob([{ canvas: $("idcard-canvas"), pageWidthPt: 595.28, pageHeightPt: 841.89 }]);
        await download(pdfBlob, "id-card-a4-print.pdf");
        status("idcard-status", `1-Page A4 PDF exported · ${bytes(pdfBlob.size)} (100% offline)!`);
      } catch (error) {
        status("idcard-status", error.message || "Could not export PDF.", true);
      }
    });

    $("idcard-export-png").addEventListener("click", async () => {
      try {
        if (!frontImg || !backImg) throw new Error("Choose both Front and Back photos.");
        renderIdCardSheet();
        const blob = await canvasBlob($("idcard-canvas"), "image/png");
        await download(blob, "id-card-a4-print.png");
        status("idcard-status", `A4 PNG exported · ${bytes(blob.size)}.`);
      } catch (error) {
        status("idcard-status", error.message || "Could not export PNG.", true);
      }
    });

    if ($("idcard-share")) {
      $("idcard-share").addEventListener("click", async () => {
        if (!frontImg || !backImg) return;
        $("idcard-share").disabled = true;
        try {
          renderIdCardSheet();
          const pdfBlob = buildJpegPdfBlob([{ canvas: $("idcard-canvas"), pageWidthPt: 595.28, pageHeightPt: 841.89 }]);
          await shareExportBlob(pdfBlob, "id-card-a4-print.pdf", "ID Card A4 Print PDF");
        } finally {
          syncIdButtons();
        }
      });
    }
  })();

  // 19. Dark Slides -> Ink-Saver Light Print PDF
  (() => {
    const fileInput = $("darkslides-file");
    if (!fileInput) return;
    let pages = [];
    let pageIdx = 0;
    let lastBlob = null;
    let lastName = "light-slides.pdf";

    function processSlideToCanvas(img, canvas) {
      const maxDim = 1800;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const gray = $("darkslides-grayscale").checked;
      const contrast = Number($("darkslides-contrast").value || 130) / 100;
      for (let i = 0; i < d.length; i += 4) {
        let r = 255 - d[i];
        let g = 255 - d[i + 1];
        let b = 255 - d[i + 2];
        if (gray) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = g = b = lum;
        }
        r = Math.min(255, Math.max(0, (r - 128) * contrast + 128));
        g = Math.min(255, Math.max(0, (g - 128) * contrast + 128));
        b = Math.min(255, Math.max(0, (b - 128) * contrast + 128));
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    function renderCurrent() {
      const img = pages[pageIdx];
      if (!img) return;
      const canvas = $("darkslides-canvas");
      processSlideToCanvas(img, canvas);
      canvas.hidden = false;
      $("darkslides-page-bar").hidden = pages.length <= 1;
      $("darkslides-page-label").textContent = `Page ${pageIdx + 1} of ${pages.length}`;
      $("darkslides-prev").disabled = pageIdx <= 0;
      $("darkslides-next").disabled = pageIdx >= pages.length - 1;
    }

    $("darkslides-contrast").addEventListener("input", () => {
      $("darkslides-contrast-val").textContent = `${$("darkslides-contrast").value}%`;
      renderCurrent();
    });
    $("darkslides-grayscale").addEventListener("change", renderCurrent);
    $("darkslides-prev").addEventListener("click", () => {
      if (pageIdx > 0) { pageIdx -= 1; renderCurrent(); }
    });
    $("darkslides-next").addEventListener("click", () => {
      if (pageIdx < pages.length - 1) { pageIdx += 1; renderCurrent(); }
    });

    fileInput.addEventListener("change", async () => {
      const files = Array.from(fileInput.files || []);
      setPickedLabel("darkslides-file", files);
      lastBlob = null;
      $("darkslides-share").disabled = true;
      if (!files.length) return;
      try {
        pages = [];
        pageIdx = 0;
        status("darkslides-status", "Inverting dark slides offline…");
        for (const f of files) {
          if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
            const buf = await f.arrayBuffer();
            const jpegs = extractPdfJpegBlobs(buf);
            if (!jpegs.length) {
              throw new Error("This PDF uses vector/compressed streams. Export slides as PNG/JPG screenshots and drop them here.");
            }
            for (const b of jpegs.slice(0, 30)) pages.push(await blobToImage(b));
          } else {
            pages.push(await blobToImage(f));
          }
        }
        renderCurrent();
        $("darkslides-export-pdf").disabled = false;
        $("darkslides-export-png").disabled = false;
        status("darkslides-status", `Ready · ${pages.length} slide${pages.length === 1 ? "" : "s"} converted to ink-saver white.`);
      } catch (err) {
        status("darkslides-status", err.message || "Could not load slides.", true);
      }
    });

    function buildAllSlidesPdf() {
      const tmp = document.createElement("canvas");
      const pdfPages = pages.map((img) => {
        processSlideToCanvas(img, tmp);
        const clone = document.createElement("canvas");
        clone.width = tmp.width;
        clone.height = tmp.height;
        clone.getContext("2d").drawImage(tmp, 0, 0);
        const landscape = clone.width >= clone.height;
        const pageW = landscape ? 841.89 : 595.28;
        const pageH = landscape ? 595.28 : 841.89;
        return { canvas: clone, pageWidthPt: pageW, pageHeightPt: pageH };
      });
      return buildJpegPdfBlob(pdfPages);
    }

    $("darkslides-export-pdf").addEventListener("click", async () => {
      try {
        if (!pages.length) throw new Error("Choose slides or images first.");
        const pdfBlob = buildAllSlidesPdf();
        lastBlob = pdfBlob;
        lastName = "ink-saver-light-slides.pdf";
        $("darkslides-share").disabled = false;
        await download(pdfBlob, lastName);
        status("darkslides-status", `Print-ready PDF exported (${pages.length} page${pages.length === 1 ? "" : "s"}, ${bytes(pdfBlob.size)}).`);
      } catch (err) {
        status("darkslides-status", err.message || "Could not export PDF.", true);
      }
    });

    $("darkslides-export-png").addEventListener("click", async () => {
      try {
        if (!pages[pageIdx]) throw new Error("Choose slides or images first.");
        renderCurrent();
        const blob = await canvasBlob($("darkslides-canvas"), "image/png");
        lastBlob = blob;
        lastName = `light-slide-${pageIdx + 1}.png`;
        $("darkslides-share").disabled = false;
        await download(blob, lastName);
        status("darkslides-status", `Exported ${lastName} (${bytes(blob.size)}).`);
      } catch (err) {
        status("darkslides-status", err.message || "Could not export PNG.", true);
      }
    });

    $("darkslides-share").addEventListener("click", async () => {
      if (!lastBlob) return;
      $("darkslides-share").disabled = true;
      try {
        await shareExportBlob(lastBlob, lastName, "Ink-Saver Light Slides");
      } finally {
        $("darkslides-share").disabled = !lastBlob;
      }
    });
  })();

  // 20. Photo -> Printable Coloring Page (Sobel Edge Detection)
  (() => {
    const fileInput = $("coloring-file");
    if (!fileInput) return;
    let sourceImg = null;
    let grayCache = null;
    let cacheW = 0;
    let cacheH = 0;
    let lastBlob = null;
    let lastName = "coloring-page.png";

    function prepareGrayscale(img) {
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      cacheW = Math.max(3, Math.round(img.naturalWidth * scale));
      cacheH = Math.max(3, Math.round(img.naturalHeight * scale));
      const c = $("coloring-canvas");
      c.width = cacheW;
      c.height = cacheH;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, cacheW, cacheH);
      const src = ctx.getImageData(0, 0, cacheW, cacheH).data;
      grayCache = new Uint8Array(cacheW * cacheH);
      for (let i = 0, p = 0; i < src.length; i += 4, p += 1) {
        grayCache[p] = Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
      }
    }

    function renderColoring() {
      if (!sourceImg || !grayCache) return;
      const thresh = Number($("coloring-thresh").value || 38);
      const soft = $("coloring-soft").checked;
      const c = $("coloring-canvas");
      const ctx = c.getContext("2d");
      const out = ctx.createImageData(cacheW, cacheH);
      const d = out.data;
      const w = cacheW;
      const h = cacheH;
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const idx = (y * w + x) * 4;
          if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
            d[idx] = d[idx + 1] = d[idx + 2] = 255;
            d[idx + 3] = 255;
            continue;
          }
          const tl = grayCache[(y - 1) * w + (x - 1)];
          const tc = grayCache[(y - 1) * w + x];
          const tr = grayCache[(y - 1) * w + (x + 1)];
          const ml = grayCache[y * w + (x - 1)];
          const mr = grayCache[y * w + (x + 1)];
          const bl = grayCache[(y + 1) * w + (x - 1)];
          const bc = grayCache[(y + 1) * w + x];
          const br = grayCache[(y + 1) * w + (x + 1)];
          const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          const mag = Math.sqrt(gx * gx + gy * gy) * 0.25;
          let v;
          if (soft) {
            v = mag > thresh ? Math.max(0, 255 - (mag - thresh) * 6.5) : 255;
          } else {
            v = mag > thresh ? 0 : 255;
          }
          d[idx] = d[idx + 1] = d[idx + 2] = v;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(out, 0, 0);
      c.hidden = false;
    }

    $("coloring-thresh").addEventListener("input", () => {
      $("coloring-thresh-val").textContent = $("coloring-thresh").value;
      renderColoring();
    });
    $("coloring-soft").addEventListener("change", renderColoring);

    fileInput.addEventListener("change", async () => {
      setPickedLabel("coloring-file", fileInput.files);
      lastBlob = null;
      $("coloring-share").disabled = true;
      try {
        const { image } = await loadImage(fileInput);
        sourceImg = image;
        prepareGrayscale(image);
        renderColoring();
        $("coloring-export-png").disabled = false;
        $("coloring-export-pdf").disabled = false;
        status("coloring-status", "Coloring outline ready! Adjust threshold for finer or bolder lines.");
      } catch (err) {
        status("coloring-status", err.message || "Could not load photo.", true);
      }
    });

    $("coloring-export-png").addEventListener("click", async () => {
      try {
        if (!sourceImg) throw new Error("Choose a photo first.");
        renderColoring();
        const blob = await canvasBlob($("coloring-canvas"), "image/png");
        lastBlob = blob;
        lastName = "trimdock-coloring-page.png";
        $("coloring-share").disabled = false;
        await download(blob, lastName);
        status("coloring-status", `Coloring PNG saved (${bytes(blob.size)}).`);
      } catch (err) {
        status("coloring-status", err.message || "Could not export PNG.", true);
      }
    });

    $("coloring-export-pdf").addEventListener("click", async () => {
      try {
        if (!sourceImg) throw new Error("Choose a photo first.");
        renderColoring();
        const c = $("coloring-canvas");
        const landscape = c.width > c.height;
        const pdfBlob = buildJpegPdfBlob([{
          canvas: c,
          pageWidthPt: landscape ? 841.89 : 595.28,
          pageHeightPt: landscape ? 595.28 : 841.89
        }]);
        lastBlob = pdfBlob;
        lastName = "trimdock-coloring-page.pdf";
        $("coloring-share").disabled = false;
        await download(pdfBlob, lastName);
        status("coloring-status", `Printable PDF saved (${bytes(pdfBlob.size)}).`);
      } catch (err) {
        status("coloring-status", err.message || "Could not export PDF.", true);
      }
    });

    $("coloring-share").addEventListener("click", async () => {
      if (!lastBlob) return;
      $("coloring-share").disabled = true;
      try {
        await shareExportBlob(lastBlob, lastName, "Printable Coloring Page");
      } finally {
        $("coloring-share").disabled = !lastBlob;
      }
    });
  })();

  // 21. Instagram Carousel Seamless Splitter
  (() => {
    const fileInput = $("carousel-file");
    if (!fileInput) return;
    let sourceImg = null;
    let sliceBlobs = [];

    async function generateSlices() {
      if (!sourceImg) return;
      const count = Number($("carousel-count").value || 3);
      const isPortrait = $("carousel-aspect").value === "4:5";
      const sliceW = 1080;
      const sliceH = isPortrait ? 1350 : 1080;
      const totalW = sliceW * count;

      const srcW = sourceImg.naturalWidth;
      const srcH = sourceImg.naturalHeight;
      const targetRatio = totalW / sliceH;
      const srcRatio = srcW / srcH;

      let cropW = srcW;
      let cropH = srcH;
      let cropX = 0;
      let cropY = 0;
      if (srcRatio > targetRatio) {
        cropW = srcH * targetRatio;
        cropX = (srcW - cropW) / 2;
      } else {
        cropH = srcW / targetRatio;
        cropY = (srcH - cropH) / 2;
      }

      // Live preview canvas with slice guides
      const prev = $("carousel-preview-canvas");
      const prevW = Math.min(900, totalW);
      const prevH = Math.round((prevW / totalW) * sliceH);
      prev.width = prevW;
      prev.height = prevH;
      const pctx = prev.getContext("2d");
      pctx.drawImage(sourceImg, cropX, cropY, cropW, cropH, 0, 0, prevW, prevH);
      pctx.strokeStyle = "#a577ff";
      pctx.lineWidth = 2;
      pctx.setLineDash([6, 4]);
      for (let i = 1; i < count; i += 1) {
        const x = Math.round((prevW / count) * i);
        pctx.beginPath();
        pctx.moveTo(x, 0);
        pctx.lineTo(x, prevH);
        pctx.stroke();
      }
      pctx.setLineDash([]);
      prev.hidden = false;

      // Render individual slices
      sliceBlobs = [];
      const container = $("carousel-slices");
      container.innerHTML = "";
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = sliceW;
      sliceCanvas.height = sliceH;
      const sctx = sliceCanvas.getContext("2d");

      for (let i = 0; i < count; i += 1) {
        const sx = cropX + (cropW / count) * i;
        const sw = cropW / count;
        sctx.clearRect(0, 0, sliceW, sliceH);
        sctx.drawImage(sourceImg, sx, cropY, sw, cropH, 0, 0, sliceW, sliceH);
        const blob = await canvasBlob(sliceCanvas, "image/jpeg", 0.94);
        const filename = `carousel-slice-${i + 1}-of-${count}.jpg`;
        sliceBlobs.push({ filename, blob });

        const card = document.createElement("div");
        card.className = "carousel-slice-card";
        const thumb = document.createElement("img");
        thumb.src = createObjectUrl(blob);
        thumb.alt = `Slice ${i + 1}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tool-secondary";
        btn.textContent = `Save #${i + 1}`;
        btn.addEventListener("click", () => download(blob, filename));
        card.append(thumb, btn);
        container.append(card);
      }
      container.hidden = false;
      $("carousel-zip").disabled = false;
      status("carousel-status", `${count} seamless ${sliceW}×${sliceH} slices ready! Save individually or as ZIP.`);
    }

    $("carousel-count").addEventListener("change", generateSlices);
    $("carousel-aspect").addEventListener("change", generateSlices);

    fileInput.addEventListener("change", async () => {
      setPickedLabel("carousel-file", fileInput.files);
      try {
        const { image } = await loadImage(fileInput);
        sourceImg = image;
        await generateSlices();
      } catch (err) {
        status("carousel-status", err.message || "Could not load photo.", true);
      }
    });

    $("carousel-zip").addEventListener("click", async () => {
      if (!sliceBlobs.length) return;
      $("carousel-zip").disabled = true;
      try {
        status("carousel-status", "Building ZIP archive offline…");
        const zipBlob = await buildOfflineZipBlob(sliceBlobs);
        await download(zipBlob, `instagram-carousel-${sliceBlobs.length}x.zip`);
        status("carousel-status", `ZIP downloaded (${sliceBlobs.length} slices, ${bytes(zipBlob.size)}).`);
      } catch (err) {
        status("carousel-status", err.message || "Could not create ZIP.", true);
      } finally {
        $("carousel-zip").disabled = false;
      }
    });
  })();

  // 22. Video Contact Sheet / Thumbnail Grid
  (() => {
    const fileInput = $("contactsheet-file");
    const video = $("contactsheet-video");
    if (!fileInput || !video) return;
    let videoReady = false;
    let lastBlob = null;

    function formatTs(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    }

    function seekTo(timeSec) {
      return new Promise((resolve) => {
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked);
          resolve();
        };
        video.addEventListener("seeked", onSeeked);
        video.currentTime = timeSec;
      });
    }

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      setPickedLabel("contactsheet-file", fileInput.files);
      lastBlob = null;
      videoReady = false;
      $("contactsheet-generate").disabled = true;
      $("contactsheet-download").disabled = true;
      $("contactsheet-share").disabled = true;
      if (!file) return;
      if (file.size > MAX_VIDEO_BYTES) {
        status("contactsheet-status", `Video exceeds ${Math.round(MAX_VIDEO_BYTES / (1024 * 1024))} MB limit.`, true);
        return;
      }
      video.src = createObjectUrl(file);
      video.onloadedmetadata = () => {
        videoReady = true;
        $("contactsheet-generate").disabled = false;
        status("contactsheet-status", `Loaded ${video.videoWidth}×${video.videoHeight} (${formatTs(video.duration)}). Tap Generate Contact Sheet.`);
      };
      video.onerror = () => status("contactsheet-status", "Could not decode this video.", true);
    });

    $("contactsheet-generate").addEventListener("click", async () => {
      if (!videoReady || !video.duration) return;
      $("contactsheet-generate").disabled = true;
      try {
        const cols = Number($("contactsheet-grid").value || 3);
        const total = cols * cols;
        const showTs = $("contactsheet-timestamps").checked;
        const cellW = 480;
        const cellH = Math.max(180, Math.round(cellW * (video.videoHeight / Math.max(1, video.videoWidth))));
        const pad = 12;
        const canvas = $("contactsheet-canvas");
        canvas.width = cols * cellW + (cols + 1) * pad;
        canvas.height = cols * cellH + (cols + 1) * pad;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#0b0b12";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < total; i += 1) {
          const t = ((i + 0.5) / total) * video.duration;
          status("contactsheet-status", `Capturing frame ${i + 1} of ${total}…`);
          await seekTo(t);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = pad + col * (cellW + pad);
          const y = pad + row * (cellH + pad);
          ctx.drawImage(video, x, y, cellW, cellH);

          if (showTs) {
            const label = formatTs(t);
            ctx.font = "bold 18px system-ui, sans-serif";
            const tw = ctx.measureText(label).width;
            const bw = tw + 14;
            const bh = 26;
            const bx = x + cellW - bw - 8;
            const by = y + cellH - bh - 8;
            ctx.fillStyle = "rgba(10, 10, 16, 0.78)";
            ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(label, bx + 7, by + 19);
          }
        }

        canvas.hidden = false;
        lastBlob = await canvasBlob(canvas, "image/png");
        $("contactsheet-download").disabled = false;
        $("contactsheet-share").disabled = false;
        status("contactsheet-status", `${cols}×${cols} contact sheet ready (${canvas.width}×${canvas.height} px, ${bytes(lastBlob.size)}).`);
      } catch (err) {
        status("contactsheet-status", err.message || "Could not generate contact sheet.", true);
      } finally {
        $("contactsheet-generate").disabled = false;
      }
    });

    $("contactsheet-download").addEventListener("click", async () => {
      if (!lastBlob) return;
      await download(lastBlob, "trimdock-contact-sheet.png");
      status("contactsheet-status", `Saved trimdock-contact-sheet.png (${bytes(lastBlob.size)}).`);
    });

    $("contactsheet-share").addEventListener("click", async () => {
      if (!lastBlob) return;
      $("contactsheet-share").disabled = true;
      try {
        await shareExportBlob(lastBlob, "trimdock-contact-sheet.png", "Video Contact Sheet");
      } finally {
        $("contactsheet-share").disabled = !lastBlob;
      }
    });
  })();

  // Shared helper: wrap text into lines for Canvas
  function wrapCanvasLines(ctx, text, maxWidth) {
    const paragraphs = String(text || "").split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      if (!para.trim()) {
        lines.push("");
        continue;
      }
      const words = para.split(/\s+/);
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth) {
          line = test;
        } else {
          if (line) lines.push(line);
          if (ctx.measureText(word).width > maxWidth) {
            let chunk = "";
            for (const ch of word) {
              if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                lines.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            line = chunk;
          } else {
            line = word;
          }
        }
      }
      if (line) lines.push(line);
    }
    return lines.length ? lines : [""];
  }

  // Shared helper: 100% offline ZIP reader (uses JSZip if loaded, else pure-JS EOCD + DecompressionStream)
  async function readZipEntriesOffline(file) {
    if (typeof window.JSZip === "function") {
      const zip = await window.JSZip.loadAsync(file);
      const out = [];
      for (const [name, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        out.push({
          name,
          asyncBytes: () => entry.async("uint8array"),
          asyncText: () => entry.async("string")
        });
      }
      return out;
    }
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    let eocdPos = -1;
    const minPos = Math.max(0, u8.length - 65558);
    for (let i = u8.length - 22; i >= minPos; i -= 1) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) throw new Error("Invalid or unsupported ZIP file.");
    const totalEntries = dv.getUint16(eocdPos + 10, true);
    let cdOffset = dv.getUint32(eocdPos + 16, true);
    const dec = new TextDecoder("utf-8");
    const entries = [];
    for (let i = 0; i < totalEntries && cdOffset + 46 <= u8.length; i += 1) {
      if (dv.getUint32(cdOffset, true) !== 0x02014b50) break;
      const compMethod = dv.getUint16(cdOffset + 10, true);
      const compSize = dv.getUint32(cdOffset + 20, true);
      const nameLen = dv.getUint16(cdOffset + 28, true);
      const extraLen = dv.getUint16(cdOffset + 30, true);
      const commentLen = dv.getUint16(cdOffset + 32, true);
      const localOffset = dv.getUint32(cdOffset + 42, true);
      const name = dec.decode(u8.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith("/")) continue;
      const asyncBytes = async () => {
        if (dv.getUint32(localOffset, true) !== 0x04034b50) throw new Error(`Corrupt entry: ${name}`);
        const lNameLen = dv.getUint16(localOffset + 26, true);
        const lExtraLen = dv.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        const compressed = u8.subarray(dataStart, dataStart + compSize);
        if (compMethod === 0) return compressed;
        if (compMethod === 8) {
          if (typeof DecompressionStream !== "function") {
            throw new Error("Deflate decompression not supported in this browser.");
          }
          const ds = new DecompressionStream("deflate-raw");
          const outBuf = await new Response(new Blob([compressed]).stream().pipeThrough(ds)).arrayBuffer();
          return new Uint8Array(outBuf);
        }
        throw new Error(`Unsupported ZIP compression method (${compMethod}).`);
      };
      entries.push({
        name,
        asyncBytes,
        asyncText: async () => dec.decode(await asyncBytes())
      });
    }
    return entries;
  }

  // 23. WhatsApp Chat ZIP -> Clean Printable PDF
  (() => {
    let parsedMessages = [];
    let zipImageMap = new Map();
    let lastPdfBlob = null;

    function parseWhatsAppText(rawText) {
      const lines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
      const iosRe = /^\[(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4},\s*\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f\u00a0]*[APap][Mm])?)\]\s+(.*)$/;
      const androidRe = /^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4},\s*\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f\u00a0]*[APap][Mm])?)\s+-\s+(.*)$/;
      const msgs = [];
      for (const rawLine of lines) {
        const line = rawLine.replace(/[\u200e\u200f]/g, "");
        const m = iosRe.exec(line) || androidRe.exec(line);
        if (m) {
          const ts = m[1].replace(/[\u202f\u00a0]/g, " ");
          const body = m[2];
          const colonIdx = body.indexOf(": ");
          if (colonIdx > 0 && colonIdx < 64) {
            const sender = body.slice(0, colonIdx).trim();
            const text = body.slice(colonIdx + 2);
            msgs.push({ ts, sender, text, system: false });
          } else {
            msgs.push({ ts, sender: "", text: body, system: true });
          }
        } else if (msgs.length > 0) {
          msgs[msgs.length - 1].text += `\n${line}`;
        }
      }
      return msgs;
    }

    function extractAttachedImageName(text) {
      const m1 = /<attached:\s*([^>]+)>/i.exec(text);
      if (m1) return m1[1].trim();
      const m2 = /([^\s\/\\]+\.(?:jpe?g|png|webp))\s*\(file attached\)/i.exec(text);
      if (m2) return m2[1].trim();
      return null;
    }

    $("wa-file").addEventListener("change", async () => {
      const file = $("wa-file").files && $("wa-file").files[0];
      setPickedLabel("wa-file", $("wa-file").files);
      parsedMessages = [];
      zipImageMap = new Map();
      lastPdfBlob = null;
      $("wa-generate").disabled = true;
      $("wa-download").disabled = true;
      $("wa-share").disabled = true;
      $("wa-preview-canvas").hidden = true;
      if (!file) return;

      try {
        status("wa-status", "Reading WhatsApp export locally…");
        let chatText = "";
        if (file.name.toLowerCase().endsWith(".zip")) {
          const entries = await readZipEntriesOffline(file);
          const txtEntry = entries.find((e) => /(^|\/)_?chat\.txt$/i.test(e.name)) || entries.find((e) => /\.txt$/i.test(e.name));
          if (!txtEntry) throw new Error("No chat .txt file found inside this ZIP.");
          chatText = await txtEntry.asyncText();
          for (const e of entries) {
            if (/\.(jpe?g|png|webp)$/i.test(e.name)) {
              const base = e.name.split("/").pop().toLowerCase();
              zipImageMap.set(base, e);
            }
          }
        } else {
          chatText = await file.text();
        }
        parsedMessages = parseWhatsAppText(chatText);
        if (!parsedMessages.length) throw new Error("Could not detect WhatsApp messages in this file.");

        const senders = [];
        for (const m of parsedMessages) {
          if (!m.system && m.sender && !senders.includes(m.sender)) senders.push(m.sender);
        }
        const sel = $("wa-me-sender");
        sel.innerHTML = '<option value="">Auto-detect</option>';
        senders.forEach((s) => {
          const opt = document.createElement("option");
          opt.value = s;
          opt.textContent = s;
          sel.appendChild(opt);
        });
        if (senders.length >= 2) sel.value = senders[1];
        if (!$("wa-title").value.trim()) {
          $("wa-title").value = file.name.replace(/\.(zip|txt)$/i, "").replace(/^WhatsApp Chat with\s*/i, "");
        }
        $("wa-generate").disabled = false;
        status("wa-status", `Parsed ${parsedMessages.length} messages (${senders.length} participants${zipImageMap.size ? `, ${zipImageMap.size} images` : ""}). Tap Generate Printable PDF.`);
      } catch (err) {
        status("wa-status", err.message || "Could not read WhatsApp export.", true);
      }
    });

    $("wa-generate").addEventListener("click", async () => {
      if (!parsedMessages.length) return;
      $("wa-generate").disabled = true;
      try {
        const W = 1240;
        const H = 1754;
        const marginX = 64;
        const topY = 120;
        const bottomMargin = 80;
        const includeImgs = $("wa-include-images").checked;
        const title = $("wa-title").value.trim() || "WhatsApp Chat Export";
        const chosenMe = $("wa-me-sender").value;
        const firstSender = (parsedMessages.find((m) => !m.system && m.sender) || {}).sender || "";
        const meSender = chosenMe || firstSender;

        const pages = [];
        const newPage = (isFirst) => {
          const c = document.createElement("canvas");
          c.width = W;
          c.height = H;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = "#075e54";
          ctx.fillRect(0, 0, W, isFirst ? 92 : 54);
          ctx.fillStyle = "#ffffff";
          ctx.font = isFirst ? "bold 28px system-ui, sans-serif" : "bold 18px system-ui, sans-serif";
          ctx.fillText(title, marginX, isFirst ? 48 : 34);
          if (isFirst) {
            ctx.font = "15px system-ui, sans-serif";
            ctx.fillStyle = "#d9f2ec";
            ctx.fillText(`${parsedMessages.length} messages · Generated offline by TrimDock`, marginX, 74);
          }
          pages.push({ canvas: c, pageWidthPt: 595.28, pageHeightPt: 841.89 });
          return { c, ctx, y: isFirst ? topY : 78 };
        };

        let page = newPage(true);
        const maxBubbleW = 720;
        const padX = 18;
        const padY = 14;
        const lineH = 26;

        for (let i = 0; i < parsedMessages.length; i += 1) {
          if (i % 40 === 0) status("wa-status", `Rendering message ${i + 1} of ${parsedMessages.length}…`);
          const m = parsedMessages[i];
          const ctx = page.ctx;

          if (m.system) {
            ctx.font = "17px system-ui, sans-serif";
            const lines = wrapCanvasLines(ctx, m.text, 760);
            const boxH = lines.length * 22 + 16;
            if (page.y + boxH > H - bottomMargin) page = newPage(false);
            const c2 = page.ctx;
            c2.font = "17px system-ui, sans-serif";
            c2.fillStyle = "#eef1f4";
            c2.beginPath();
            c2.roundRect(W / 2 - 390, page.y, 780, boxH, 10);
            c2.fill();
            c2.fillStyle = "#525866";
            c2.textAlign = "center";
            lines.forEach((ln, idx) => c2.fillText(ln, W / 2, page.y + 24 + idx * 22));
            c2.textAlign = "left";
            page.y += boxH + 12;
            continue;
          }

          let imgEl = null;
          let imgW = 0;
          let imgH = 0;
          if (includeImgs && zipImageMap.size) {
            const attName = extractAttachedImageName(m.text);
            if (attName) {
              const entry = zipImageMap.get(attName.toLowerCase());
              if (entry) {
                try {
                  const u8 = await entry.asyncBytes();
                  const ext = attName.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
                  const blob = new Blob([u8], { type: ext });
                  imgEl = await blobToImage(blob);
                  const scale = Math.min(1, 380 / imgEl.naturalWidth, 280 / imgEl.naturalHeight);
                  imgW = Math.round(imgEl.naturalWidth * scale);
                  imgH = Math.round(imgEl.naturalHeight * scale);
                } catch (_e) {
                  imgEl = null;
                }
              }
            }
          }

          ctx.font = "20px system-ui, sans-serif";
          const cleanText = imgEl ? m.text.replace(/<attached:[^>]+>/gi, "").replace(/[^\s\/\\]+\.(?:jpe?g|png|webp)\s*\(file attached\)/gi, "").trim() : m.text;
          const textLines = cleanText ? wrapCanvasLines(ctx, cleanText, maxBubbleW - padX * 2) : [];
          let widest = 180;
          textLines.forEach((ln) => { widest = Math.max(widest, ctx.measureText(ln).width); });
          ctx.font = "bold 16px system-ui, sans-serif";
          if (m.sender) widest = Math.max(widest, ctx.measureText(m.sender).width);
          ctx.font = "14px system-ui, sans-serif";
          widest = Math.max(widest, ctx.measureText(m.ts).width + 20);
          if (imgEl) widest = Math.max(widest, imgW);

          const bubbleW = Math.min(maxBubbleW, Math.ceil(widest + padX * 2));
          const senderH = m.sender ? 22 : 0;
          const imgBlockH = imgEl ? imgH + 10 : 0;
          const textH = textLines.length * lineH;
          const tsH = 20;
          const bubbleH = padY * 2 + senderH + imgBlockH + textH + tsH;

          if (page.y + bubbleH > H - bottomMargin) page = newPage(false);
          const c2 = page.ctx;
          const isMe = m.sender === meSender;
          const bx = isMe ? W - marginX - bubbleW : marginX;
          const by = page.y;

          c2.fillStyle = isMe ? "#dcf8c6" : "#f3f4f6";
          c2.strokeStyle = isMe ? "#b7e19c" : "#dce0e6";
          c2.lineWidth = 1.5;
          c2.beginPath();
          c2.roundRect(bx, by, bubbleW, bubbleH, 14);
          c2.fill();
          c2.stroke();

          let curY = by + padY;
          if (m.sender) {
            c2.font = "bold 16px system-ui, sans-serif";
            c2.fillStyle = isMe ? "#125c3a" : "#4b388c";
            c2.fillText(m.sender, bx + padX, curY + 15);
            curY += senderH;
          }
          if (imgEl) {
            c2.drawImage(imgEl, bx + padX, curY + 4, imgW, imgH);
            curY += imgBlockH;
          }
          c2.font = "20px system-ui, sans-serif";
          c2.fillStyle = "#181a20";
          textLines.forEach((ln, idx) => {
            c2.fillText(ln, bx + padX, curY + 20 + idx * lineH);
          });
          curY += textH;
          c2.font = "14px system-ui, sans-serif";
          c2.fillStyle = "#6b7280";
          c2.textAlign = "right";
          c2.fillText(m.ts, bx + bubbleW - padX, by + bubbleH - 10);
          c2.textAlign = "left";

          page.y += bubbleH + 14;
        }

        // Page numbers
        pages.forEach((p, idx) => {
          const ctx = p.canvas.getContext("2d");
          ctx.font = "15px system-ui, sans-serif";
          ctx.fillStyle = "#6b7280";
          ctx.textAlign = "center";
          ctx.fillText(`Page ${idx + 1} of ${pages.length}`, W / 2, H - 32);
          ctx.textAlign = "left";
        });

        const prev = $("wa-preview-canvas");
        prev.width = pages[0].canvas.width;
        prev.height = pages[0].canvas.height;
        prev.getContext("2d").drawImage(pages[0].canvas, 0, 0);
        prev.hidden = false;

        lastPdfBlob = buildJpegPdfBlob(pages);
        $("wa-download").disabled = false;
        $("wa-share").disabled = false;
        status("wa-status", `Ready: ${pages.length}-page printable PDF (${bytes(lastPdfBlob.size)}).`);
      } catch (err) {
        status("wa-status", err.message || "Could not generate WhatsApp PDF.", true);
      } finally {
        $("wa-generate").disabled = false;
      }
    });

    $("wa-download").addEventListener("click", async () => {
      if (!lastPdfBlob) return;
      await download(lastPdfBlob, "trimdock-whatsapp-chat.pdf", { tool: "WhatsApp Chat PDF" });
      status("wa-status", `Downloaded trimdock-whatsapp-chat.pdf (${bytes(lastPdfBlob.size)}).`);
    });
    $("wa-share").addEventListener("click", async () => {
      if (!lastPdfBlob) return;
      $("wa-share").disabled = true;
      try {
        await shareExportBlob(lastPdfBlob, "trimdock-whatsapp-chat.pdf", "WhatsApp Chat PDF");
      } finally {
        $("wa-share").disabled = !lastPdfBlob;
      }
    });
  })();

  // 24. Quick Invoice & Receipt PDF Generator
  (() => {
    let invMode = "Invoice";
    let invCur = "INR";
    let invItems = [{ desc: "Design & Consulting Service", qty: 1, price: 2500 }];
    let lastInvBlob = null;

    const invDateInput = $("inv-date");
    if (invDateInput && !invDateInput.value) {
      invDateInput.value = new Date().toISOString().slice(0, 10);
    }

    function fmtMoney(val) {
      const sym = invCur === "INR" ? "₹" : "$";
      return `${sym}${Number(val || 0).toLocaleString(invCur === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function updateSummary() {
      const subtotal = invItems.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
      const taxPct = Math.max(0, Number($("inv-tax").value) || 0);
      const taxAmt = subtotal * (taxPct / 100);
      const total = subtotal + taxAmt;
      $("inv-subtotal-val").textContent = fmtMoney(subtotal);
      $("inv-tax-pct-val").textContent = String(taxPct);
      $("inv-tax-val").textContent = fmtMoney(taxAmt);
      $("inv-total-val").textContent = fmtMoney(total);
      return { subtotal, taxPct, taxAmt, total };
    }

    function renderItemsList() {
      const box = $("inv-items-list");
      box.innerHTML = "";
      invItems.forEach((it, idx) => {
        const row = document.createElement("div");
        row.className = "invoice-item-row";

        const descInp = document.createElement("input");
        descInp.type = "text";
        descInp.placeholder = "Item description";
        descInp.value = it.desc;
        descInp.addEventListener("input", () => { it.desc = descInp.value; });

        const qtyInp = document.createElement("input");
        qtyInp.type = "number";
        qtyInp.min = "0";
        qtyInp.step = "1";
        qtyInp.placeholder = "Qty";
        qtyInp.value = String(it.qty);
        qtyInp.addEventListener("input", () => { it.qty = Number(qtyInp.value) || 0; updateSummary(); });

        const priceInp = document.createElement("input");
        priceInp.type = "number";
        priceInp.min = "0";
        priceInp.step = "0.01";
        priceInp.placeholder = "Price";
        priceInp.value = String(it.price);
        priceInp.addEventListener("input", () => { it.price = Number(priceInp.value) || 0; updateSummary(); });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "invoice-remove-btn";
        delBtn.textContent = "×";
        delBtn.title = "Remove item";
        delBtn.disabled = invItems.length === 1;
        delBtn.addEventListener("click", () => {
          if (invItems.length <= 1) return;
          invItems.splice(idx, 1);
          renderItemsList();
          updateSummary();
        });

        row.append(descInp, qtyInp, priceInp, delBtn);
        box.appendChild(row);
      });
      updateSummary();
    }

    document.querySelectorAll("[data-inv-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        invMode = btn.dataset.invMode;
        document.querySelectorAll("[data-inv-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        if (invMode === "Rent Receipt (HRA)") {
          $("inv-seller-label").childNodes[0].textContent = "Landlord Name\n            ";
          $("inv-client-label").childNodes[0].textContent = "Tenant Name\n            ";
          if (invItems.length === 1 && invItems[0].desc === "Design & Consulting Service") {
            invItems[0].desc = "Monthly House Rent";
            renderItemsList();
          }
        } else {
          $("inv-seller-label").childNodes[0].textContent = "Seller / Business Name\n            ";
          $("inv-client-label").childNodes[0].textContent = "Client / Tenant Name\n            ";
        }
      });
    });

    document.querySelectorAll("[data-inv-cur]").forEach((btn) => {
      btn.addEventListener("click", () => {
        invCur = btn.dataset.invCur;
        document.querySelectorAll("[data-inv-cur]").forEach((b) => b.classList.toggle("active", b === btn));
        updateSummary();
      });
    });

    $("inv-add-item").addEventListener("click", () => {
      invItems.push({ desc: "", qty: 1, price: 0 });
      renderItemsList();
    });
    $("inv-tax").addEventListener("input", updateSummary);

    renderItemsList();

    $("inv-generate").addEventListener("click", () => {
      const W = 1240;
      const H = 1754;
      const canvas = $("inv-preview-canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#4f46e5";
      ctx.fillRect(0, 0, W, 24);

      const seller = $("inv-seller").value.trim() || "Seller / Landlord";
      const client = $("inv-client").value.trim() || "Client / Tenant";
      const dateStr = $("inv-date").value || new Date().toISOString().slice(0, 10);
      const refNum = $("inv-number").value.trim() || `TD-${dateStr.replace(/-/g, "")}`;
      const notes = $("inv-notes").value.trim();
      const { subtotal, taxPct, taxAmt, total } = updateSummary();

      ctx.fillStyle = "#111827";
      ctx.font = "bold 44px system-ui, sans-serif";
      ctx.fillText(invMode.toUpperCase(), 80, 118);

      ctx.textAlign = "right";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.fillStyle = "#4f46e5";
      ctx.fillText(`# ${refNum}`, W - 80, 96);
      ctx.font = "19px system-ui, sans-serif";
      ctx.fillStyle = "#4b5563";
      ctx.fillText(`Date: ${dateStr}`, W - 80, 128);
      ctx.textAlign = "left";

      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(80, 165);
      ctx.lineTo(W - 80, 165);
      ctx.stroke();

      // Parties
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.fillStyle = "#6b7280";
      ctx.fillText(invMode === "Rent Receipt (HRA)" ? "LANDLORD" : "FROM", 80, 215);
      ctx.fillText(invMode === "Rent Receipt (HRA)" ? "TENANT" : (invMode === "Payment Receipt" ? "RECEIVED FROM" : "BILL TO"), 640, 215);

      ctx.font = "bold 26px system-ui, sans-serif";
      ctx.fillStyle = "#111827";
      ctx.fillText(seller, 80, 252);
      ctx.fillText(client, 640, 252);

      // Table Header
      let y = 330;
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(80, y, W - 160, 52);
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.fillStyle = "#374151";
      ctx.fillText("DESCRIPTION", 100, y + 33);
      ctx.textAlign = "right";
      ctx.fillText("QTY", 810, y + 33);
      ctx.fillText("RATE", 980, y + 33);
      ctx.fillText("AMOUNT", W - 100, y + 33);
      ctx.textAlign = "left";
      y += 64;

      invItems.forEach((it, idx) => {
        const lineAmt = (Number(it.qty) || 0) * (Number(it.price) || 0);
        if (idx % 2 === 1) {
          ctx.fillStyle = "#fafafa";
          ctx.fillRect(80, y - 6, W - 160, 52);
        }
        ctx.font = "20px system-ui, sans-serif";
        ctx.fillStyle = "#111827";
        ctx.fillText(it.desc || "Item", 100, y + 28);
        ctx.textAlign = "right";
        ctx.fillText(String(it.qty || 0), 810, y + 28);
        ctx.fillText(fmtMoney(it.price), 980, y + 28);
        ctx.font = "bold 20px system-ui, sans-serif";
        ctx.fillText(fmtMoney(lineAmt), W - 100, y + 28);
        ctx.textAlign = "left";
        y += 54;
      });

      y += 28;
      ctx.strokeStyle = "#e5e7eb";
      ctx.beginPath();
      ctx.moveTo(680, y);
      ctx.lineTo(W - 80, y);
      ctx.stroke();
      y += 40;

      ctx.font = "20px system-ui, sans-serif";
      ctx.fillStyle = "#4b5563";
      ctx.fillText("Subtotal", 720, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#111827";
      ctx.fillText(fmtMoney(subtotal), W - 100, y);
      ctx.textAlign = "left";
      y += 38;

      if (taxPct > 0) {
        ctx.fillStyle = "#4b5563";
        ctx.fillText(`Tax / GST (${taxPct}%)`, 720, y);
        ctx.textAlign = "right";
        ctx.fillStyle = "#111827";
        ctx.fillText(fmtMoney(taxAmt), W - 100, y);
        ctx.textAlign = "left";
        y += 40;
      }

      ctx.fillStyle = "#eef2ff";
      ctx.fillRect(680, y - 10, W - 760, 62);
      ctx.font = "bold 26px system-ui, sans-serif";
      ctx.fillStyle = "#312e81";
      ctx.fillText("TOTAL", 705, y + 30);
      ctx.textAlign = "right";
      ctx.fillText(fmtMoney(total), W - 100, y + 30);
      ctx.textAlign = "left";
      y += 96;

      if (notes) {
        ctx.font = "bold 16px system-ui, sans-serif";
        ctx.fillStyle = "#6b7280";
        ctx.fillText("NOTES", 80, y);
        ctx.font = "19px system-ui, sans-serif";
        ctx.fillStyle = "#374151";
        wrapCanvasLines(ctx, notes, W - 160).forEach((ln, i) => {
          ctx.fillText(ln, 80, y + 30 + i * 26);
        });
      }

      // Signature line
      ctx.strokeStyle = "#9ca3af";
      ctx.beginPath();
      ctx.moveTo(W - 360, H - 140);
      ctx.lineTo(W - 80, H - 140);
      ctx.stroke();
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillStyle = "#6b7280";
      ctx.textAlign = "center";
      ctx.fillText("Authorized Signature", W - 220, H - 112);
      ctx.textAlign = "left";

      canvas.hidden = false;
      lastInvBlob = buildJpegPdfBlob([{ canvas, pageWidthPt: 595.28, pageHeightPt: 841.89 }]);
      $("inv-download").disabled = false;
      $("inv-share").disabled = false;
      status("inv-status", `${invMode} PDF ready (${fmtMoney(total)} · ${bytes(lastInvBlob.size)}).`);
    });

    $("inv-download").addEventListener("click", async () => {
      if (!lastInvBlob) return;
      const slug = invMode.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      await download(lastInvBlob, `trimdock-${slug}.pdf`, { tool: "Invoice & Receipt PDF" });
      status("inv-status", `Saved trimdock-${slug}.pdf (${bytes(lastInvBlob.size)}).`);
    });
    $("inv-share").addEventListener("click", async () => {
      if (!lastInvBlob) return;
      $("inv-share").disabled = true;
      try {
        await shareExportBlob(lastInvBlob, "trimdock-invoice.pdf", invMode);
      } finally {
        $("inv-share").disabled = !lastInvBlob;
      }
    });
  })();

  // 25. Text-to-Handwriting Notes PDF Generator
  (() => {
    let lastNotesBlob = null;

    $("notes-size").addEventListener("input", () => {
      $("notes-size-label").textContent = `${$("notes-size").value} px`;
    });

    function drawNotebookPage(paper, lineH) {
      const W = 1240;
      const H = 1754;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#fcfaf2";
      ctx.fillRect(0, 0, W, H);

      if (paper === "ruled") {
        ctx.strokeStyle = "#cbd8eb";
        ctx.lineWidth = 1.5;
        for (let y = 130; y < H - 70; y += lineH) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        ctx.strokeStyle = "#e8a0a4";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(136, 0);
        ctx.lineTo(136, H);
        ctx.stroke();
      } else if (paper === "grid") {
        ctx.strokeStyle = "#dbe4f0";
        ctx.lineWidth = 1;
        const step = 36;
        for (let x = 0; x < W; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }
        for (let y = 0; y < H; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
      }
      return { canvas, ctx, W, H };
    }

    $("notes-generate").addEventListener("click", () => {
      const text = $("notes-text").value;
      if (!text.trim()) {
        status("notes-status", "Please paste or type some text first.", true);
        return;
      }
      const paper = $("notes-paper").value;
      const ink = $("notes-ink").value;
      const fontSize = Number($("notes-size").value || 30);
      const lineH = Math.round(fontSize * 1.55);
      const startX = paper === "ruled" ? 162 : 90;
      const maxW = 1240 - startX - 80;
      const fontSpec = `${fontSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", "Apple Chancery", cursive`;

      const measureCanvas = document.createElement("canvas");
      const mCtx = measureCanvas.getContext("2d");
      mCtx.font = fontSpec;
      const lines = wrapCanvasLines(mCtx, text, maxW);

      const pages = [];
      let cur = drawNotebookPage(paper, lineH);
      let y = 130;

      lines.forEach((ln, idx) => {
        if (y > cur.H - 90) {
          pages.push({ canvas: cur.canvas, pageWidthPt: 595.28, pageHeightPt: 841.89 });
          cur = drawNotebookPage(paper, lineH);
          y = 130;
        }
        if (ln) {
          const jitterX = ((idx % 3) - 1) * 1.4;
          cur.ctx.font = fontSpec;
          cur.ctx.fillStyle = ink;
          cur.ctx.fillText(ln, startX + jitterX, y - 8);
        }
        y += lineH;
      });
      pages.push({ canvas: cur.canvas, pageWidthPt: 595.28, pageHeightPt: 841.89 });

      const prev = $("notes-preview-canvas");
      prev.width = pages[0].canvas.width;
      prev.height = pages[0].canvas.height;
      prev.getContext("2d").drawImage(pages[0].canvas, 0, 0);
      prev.hidden = false;

      lastNotesBlob = buildJpegPdfBlob(pages);
      $("notes-download").disabled = false;
      $("notes-share").disabled = false;
      status("notes-status", `Rendered ${pages.length}-page handwritten PDF (${bytes(lastNotesBlob.size)}).`);
    });

    $("notes-download").addEventListener("click", async () => {
      if (!lastNotesBlob) return;
      await download(lastNotesBlob, "trimdock-handwritten-notes.pdf", { tool: "Handwriting Notes PDF" });
      status("notes-status", `Saved trimdock-handwritten-notes.pdf (${bytes(lastNotesBlob.size)}).`);
    });
    $("notes-share").addEventListener("click", async () => {
      if (!lastNotesBlob) return;
      $("notes-share").disabled = true;
      try {
        await shareExportBlob(lastNotesBlob, "trimdock-handwritten-notes.pdf", "Handwritten Notes PDF");
      } finally {
        $("notes-share").disabled = !lastNotesBlob;
      }
    });
  })();

  window.addEventListener("beforeunload", () => {
    activeUrls.forEach((url) => URL.revokeObjectURL(url));
  });
})();
