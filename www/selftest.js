(() => {
  "use strict";
  if (window.__TRIMDOCK_SELFTEST_LOADED__) return;
  window.__TRIMDOCK_SELFTEST_LOADED__ = true;

  const VERSION = "v3.8.3";
  const $ = (id) => document.getElementById(id);

  function formatBytes(n) {
    if (!Number.isFinite(n) || n < 0) return "0 B";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function sleep(ms) {
    return new Promise((r) => window.setTimeout(r, ms));
  }

  async function waitFor(predicate, timeoutMs = 4000, stepMs = 40) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = predicate();
      if (val) return val;
      await sleep(stepMs);
    }
    return null;
  }

  function makeCanvasBlob(width, height, mime) {
    return new Promise((resolve, reject) => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("2D canvas context unavailable"));
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#6366f1");
      grad.addColorStop(1, "#06b6d4");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("TrimDock", 48, 95);
      ctx.fillRect(40, 120, 120, 30);
      c.toBlob((blob) => {
        if (!blob || blob.size === 0) reject(new Error(`Failed to generate ${mime} blob`));
        else resolve(blob);
      }, mime, 0.92);
    });
  }

  function injectFiles(inputId, files) {
    const input = $(inputId);
    if (!input) throw new Error(`Input #${inputId} not found`);
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function loadScriptOnce(src, check) {
    if (check()) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      const timer = window.setTimeout(() => reject(new Error(`Timeout loading ${src}`)), 10000);
      s.onload = () => {
        window.clearTimeout(timer);
        if (check()) resolve(true);
        else reject(new Error(`Loaded ${src} but global check failed`));
      };
      s.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error(`Network/offline error loading ${src}`));
      };
      document.head.appendChild(s);
    });
  }

  function buildOverlay() {
    if ($("td-selftest-overlay")) return $("td-selftest-overlay");
    const overlay = document.createElement("div");
    overlay.id = "td-selftest-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "TrimDock Self-Test Diagnostics");
    overlay.style.cssText = [
      "position:fixed;inset:0;z-index:99999;background:rgba(7,10,18,0.94);",
      "color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;",
      "display:flex;flex-direction:column;padding:16px;overflow:auto;"
    ].join("");

    overlay.innerHTML = `
      <div style="max-width:860px;width:100%;margin:0 auto;background:#111827;border:1px solid #334155;border-radius:14px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <div style="font-size:18px;font-weight:700;color:#fff;">TrimDock ${VERSION} — Self-Test Diagnostics</div>
            <div id="st-summary" style="font-size:13px;color:#94a3b8;margin-top:2px;">Ready. Click "Run All Self-Tests" to verify libraries, tools, APIs, and icons.</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="st-run-btn" type="button" style="background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;">Run All Self-Tests</button>
            <button id="st-close-btn" type="button" style="background:#1e293b;color:#cbd5e1;border:1px solid #334155;border-radius:8px;padding:8px 12px;cursor:pointer;">Close</button>
          </div>
        </div>
        <div style="overflow:auto;max-height:60vh;border:1px solid #1e293b;border-radius:10px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left;">
            <thead style="background:#0f172a;position:sticky;top:0;">
              <tr>
                <th style="padding:10px 12px;border-bottom:1px solid #334155;">Tool / Check</th>
                <th style="padding:10px 12px;border-bottom:1px solid #334155;width:90px;">Status</th>
                <th style="padding:10px 12px;border-bottom:1px solid #334155;">Output Size / Error Details</th>
              </tr>
            </thead>
            <tbody id="st-tbody">
              <tr><td colspan="3" style="padding:16px;text-align:center;color:#64748b;">No test run yet.</td></tr>
            </tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap;">
          <span id="st-copy-status" style="font-size:12px;color:#94a3b8;"></span>
          <button id="st-copy-btn" type="button" style="background:#0f766e;color:#fff;border:none;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;">Copy Report</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    $("st-close-btn").addEventListener("click", () => {
      overlay.remove();
      if (window.location.hash === "#selftest") {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    });
    return overlay;
  }

  function renderResults(results) {
    const tbody = $("st-tbody");
    const summary = $("st-summary");
    if (!tbody) return;
    tbody.innerHTML = "";
    let pass = 0;
    let fail = 0;
    results.forEach((r) => {
      if (r.ok) pass += 1;
      else fail += 1;
      const tr = document.createElement("tr");
      tr.style.borderBottom = "1px solid #1e293b";
      const badgeBg = r.ok ? "rgba(22,163,74,0.2)" : "rgba(220,38,38,0.2)";
      const badgeColor = r.ok ? "#4ade80" : "#f87171";
      tr.innerHTML = `
        <td style="padding:8px 12px;font-weight:500;color:#e2e8f0;"></td>
        <td style="padding:8px 12px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${badgeBg};color:${badgeColor};">${r.ok ? "PASS" : "FAIL"}</span></td>
        <td style="padding:8px 12px;color:${r.ok ? "#94a3b8" : "#fca5a5"};word-break:break-word;"></td>
      `;
      tr.children[0].textContent = r.name;
      tr.children[2].textContent = r.detail;
      tbody.appendChild(tr);
    });
    if (summary) {
      summary.textContent = `Completed: ${pass} PASS | ${fail} FAIL (${results.length} total checks)`;
      summary.style.color = fail === 0 ? "#4ade80" : "#fbbf24";
    }
  }

  function buildReportText(results) {
    const pass = results.filter((r) => r.ok).length;
    const fail = results.length - pass;
    const lines = [
      `TrimDock ${VERSION} Self-Test Report`,
      `Date: ${new Date().toISOString()}`,
      `Summary: ${pass} PASS, ${fail} FAIL (Total ${results.length})`,
      `UserAgent: ${navigator.userAgent}`,
      "----------------------------------------"
    ];
    results.forEach((r) => {
      lines.push(`[${r.ok ? "PASS" : "FAIL"}] ${r.name} — ${r.detail}`);
    });
    if (fail > 0) {
      lines.push("----------------------------------------");
      lines.push("Failed Details:");
      results.filter((r) => !r.ok).forEach((r) => {
        lines.push(`* ${r.name}: ${r.detail}`);
      });
    }
    return lines.join("\n");
  }

  let latestResults = [];

  async function runAllSelfTests() {
    const runBtn = $("st-run-btn");
    const copyStatus = $("st-copy-status");
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = "Running...";
    }
    if (copyStatus) copyStatus.textContent = "";

    const results = [];
    const uncaughtErrors = [];
    const onErr = (ev) => {
      uncaughtErrors.push(ev && ev.message ? ev.message : String(ev));
    };
    const onRej = (ev) => {
      uncaughtErrors.push(ev && ev.reason ? (ev.reason.message || String(ev.reason)) : "Unhandled rejection");
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);

    const origSave = window.TrimDockSave;
    let captureResolver = null;
    window.TrimDockSave = async function capturedSave(blob, filename, meta) {
      if (captureResolver) {
        const fn = captureResolver;
        captureResolver = null;
        fn({ blob, filename, meta });
      }
      return { mode: "selftest", filename };
    };

    function awaitNextSave(triggerFn, timeoutMs = 8000) {
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          captureResolver = null;
          reject(new Error(`Timed out after ${timeoutMs}ms waiting for export output`));
        }, timeoutMs);
        captureResolver = (payload) => {
          window.clearTimeout(timer);
          resolve(payload);
        };
        Promise.resolve().then(triggerFn).catch((err) => {
          window.clearTimeout(timer);
          captureResolver = null;
          reject(err);
        });
      });
    }

    async function recordCheck(name, fn) {
      try {
        const detail = await fn();
        results.push({ name, ok: true, detail: String(detail || "OK") });
      } catch (err) {
        results.push({ name, ok: false, detail: err && err.message ? err.message : String(err) });
      }
      renderResults(results);
    }

    try {
      // Generate dummy assets in memory
      const pngBlob = await makeCanvasBlob(200, 200, "image/png");
      const jpgBlob = await makeCanvasBlob(200, 200, "image/jpeg");
      const pngFile = new File([pngBlob], "selftest.png", { type: "image/png" });
      const jpgFile = new File([jpgBlob], "selftest.jpg", { type: "image/jpeg" });
      const chatText = [
        "12/25/2026, 10:00 AM - Sachin: Hello TrimDock!",
        "12/25/2026, 10:01 AM - Assistant: Running 100% offline self-test."
      ].join("\n");
      const chatFile = new File([new Blob([chatText], { type: "text/plain" })], "selftest_chat.txt", { type: "text/plain" });

      // 1. Library checks
      await recordCheck("Library: jsPDF", async () => {
        await loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", () => Boolean(window.jspdf && window.jspdf.jsPDF));
        return "Loaded (window.jspdf.jsPDF)";
      });
      await recordCheck("Library: JSZip", async () => {
        await loadScriptOnce("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", () => typeof window.JSZip === "function");
        return "Loaded (window.JSZip)";
      });
      await recordCheck("Library: Built-in QR & Canvas", async () => {
        const c = document.createElement("canvas");
        if (!c.getContext || !c.getContext("2d")) throw new Error("Canvas 2D missing");
        if (typeof window.TrimDockSave !== "function") throw new Error("TrimDockSave missing");
        return "Canvas 2D + Offline QR ready";
      });

      // Helper to test a file-based tool
      async function testFileTool(label, inputId, files, btnId, preClickFn) {
        await recordCheck(label, async () => {
          injectFiles(inputId, files);
          const btn = await waitFor(() => {
            const el = $(btnId);
            return el && !el.disabled ? el : null;
          }, 5000);
          if (!btn) throw new Error(`Button #${btnId} stayed disabled or missing`);
          if (preClickFn) preClickFn();
          const out = await awaitNextSave(() => btn.click());
          if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
          return `${formatBytes(out.blob.size)} (${out.filename || out.blob.type || "blob"})`;
        });
      }

      await testFileTool("Tool: Image Compressor", "compress-file", [pngFile], "compress-export");
      await testFileTool("Tool: Format Converter", "convert-file", [pngFile], "convert-export");
      await testFileTool("Tool: Passport Sheet", "passport-file", [pngFile], "passport-export-png");
      await recordCheck("Tool: ID Card PDF", async () => {
        injectFiles("idcard-front-file", [pngFile]);
        injectFiles("idcard-back-file", [pngFile]);
        const btn = await waitFor(() => {
          const el = $("idcard-export-pdf");
          return el && !el.disabled ? el : null;
        }, 5000);
        if (!btn) throw new Error("Button #idcard-export-pdf stayed disabled");
        const out = await awaitNextSave(() => btn.click());
        if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
        return `${formatBytes(out.blob.size)} (${out.filename || "idcard.pdf"})`;
      });
      await testFileTool("Tool: EXIF Scrubber", "exif-file", [jpgFile], "exif-clean-export");
      await testFileTool("Tool: Image to PDF", "pdf-files", [pngFile], "pdf-export");
      await testFileTool("Tool: Dark Slides → Light PDF", "darkslides-file", [pngFile], "darkslides-export-pdf");
      await testFileTool("Tool: Coloring Page", "coloring-file", [pngFile], "coloring-export-png");
      await testFileTool("Tool: Screenshot Beautifier", "beautify-file", [pngFile], "beautify-export");
      await testFileTool("Tool: Carousel Splitter", "carousel-file", [pngFile], "carousel-zip");
      await testFileTool("Tool: Social & DP Cropper", "crop-file", [pngFile], "crop-export");
      await testFileTool("Tool: Thumbnail & Watermark", "editor-file", [pngFile], "editor-export");
      await testFileTool("Tool: KYC Redactor", "redact-file", [pngFile], "redact-export-png");

      // Invoice PDF
      await recordCheck("Tool: Invoice PDF", async () => {
        const gen = $("inv-generate");
        if (!gen) throw new Error("#inv-generate not found");
        gen.click();
        const dl = await waitFor(() => {
          const el = $("inv-download");
          return el && !el.disabled ? el : null;
        }, 4000);
        if (!dl) throw new Error("#inv-download stayed disabled");
        const out = await awaitNextSave(() => dl.click());
        if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
        return `${formatBytes(out.blob.size)} (${out.filename || "invoice.pdf"})`;
      });

      // WhatsApp Chat PDF
      await recordCheck("Tool: WhatsApp Chat PDF", async () => {
        injectFiles("wa-file", [chatFile]);
        const gen = await waitFor(() => {
          const el = $("wa-generate");
          return el && !el.disabled ? el : null;
        }, 4000);
        if (!gen) throw new Error("#wa-generate stayed disabled");
        gen.click();
        const dl = await waitFor(() => {
          const el = $("wa-download");
          return el && !el.disabled ? el : null;
        }, 4000);
        if (!dl) throw new Error("#wa-download stayed disabled");
        const out = await awaitNextSave(() => dl.click());
        if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
        return `${formatBytes(out.blob.size)} (${out.filename || "whatsapp.pdf"})`;
      });

      // Handwriting PDF
      await recordCheck("Tool: Handwriting PDF", async () => {
        const txt = $("notes-text");
        if (!txt) throw new Error("#notes-text not found");
        if (!txt.value.trim()) txt.value = "TrimDock v3.8.3 Self-Test\nHandwriting PDF check.";
        const gen = $("notes-generate");
        if (!gen) throw new Error("#notes-generate not found");
        gen.click();
        const dl = await waitFor(() => {
          const el = $("notes-download");
          return el && !el.disabled ? el : null;
        }, 4000);
        if (!dl) throw new Error("#notes-download stayed disabled");
        const out = await awaitNextSave(() => dl.click());
        if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
        return `${formatBytes(out.blob.size)} (${out.filename || "notes.pdf"})`;
      });

      // QR Maker
      await recordCheck("Tool: QR Maker", async () => {
        const mode = $("qr-mode");
        const txt = $("qr-text");
        const gen = $("qr-generate");
        if (!mode || !txt || !gen) throw new Error("QR inputs missing");
        mode.value = "text";
        mode.dispatchEvent(new Event("change", { bubbles: true }));
        txt.value = "https://trimdock.app/selftest";
        gen.click();
        const dl = await waitFor(() => {
          const el = $("qr-download");
          return el && !el.disabled ? el : null;
        }, 4000);
        if (!dl) throw new Error("#qr-download stayed disabled");
        const out = await awaitNextSave(() => dl.click());
        if (!out || !out.blob || out.blob.size === 0) throw new Error("Returned empty Blob");
        return `${formatBytes(out.blob.size)} (${out.filename || "qr.png"})`;
      });

      // Video Splitter (MediaRecorder + captureStream + cleanup)
      await recordCheck("Tool: Video Splitter (MediaRecorder + captureStream)", async () => {
        if (typeof window.MediaRecorder === "undefined") throw new Error("MediaRecorder API not supported");
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#4f46e5";
        ctx.fillRect(0, 0, 64, 64);
        const hasCanvasCapture = typeof c.captureStream === "function";
        const v = document.createElement("video");
        const hasVideoCapture = typeof v.captureStream === "function" || typeof v.mozCaptureStream === "function";
        if (!hasCanvasCapture && !hasVideoCapture) throw new Error("captureStream API not supported");
        const stream = hasCanvasCapture ? c.captureStream(10) : null;
        if (!stream) return "Video captureStream supported";
        const rec = new window.MediaRecorder(stream);
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        const stopped = new Promise((res) => { rec.onstop = res; });
        rec.start(50);
        await sleep(160);
        rec.stop();
        await stopped;
        stream.getTracks().forEach((t) => t.stop());
        const total = chunks.reduce((acc, b) => acc + b.size, 0);
        return `MediaRecorder + captureStream OK (${formatBytes(total)} recorded, cleaned up)`;
      });

      // SVG Icon Boxes check
      await recordCheck("UI: Tool SVG Icon Boxes", async () => {
        const cards = Array.from(document.querySelectorAll(".tool-launch"));
        if (cards.length < 24) throw new Error(`Expected >=24 tool cards, found ${cards.length}`);
        const missing = [];
        cards.forEach((card) => {
          const id = card.dataset.tool || "unknown";
          const svg = card.querySelector(".tool-icon svg");
          if (!svg || svg.children.length === 0 || !svg.getAttribute("viewBox")) {
            missing.push(id);
          }
        });
        if (missing.length > 0) throw new Error(`Invalid/missing SVG icons: ${missing.join(", ")}`);
        return `${cards.length} tool cards verified, all SVG icons valid`;
      });

      // Uncaught JS errors check
      await recordCheck("Runtime: Uncaught JS Errors", async () => {
        if (uncaughtErrors.length > 0) throw new Error(uncaughtErrors.join(" | "));
        return "0 uncaught errors during test run";
      });

      latestResults = results;
    } finally {
      window.TrimDockSave = origSave;
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = "Run All Self-Tests";
      }
    }
  }

  buildOverlay();
  $("st-run-btn").addEventListener("click", runAllSelfTests);
  $("st-copy-btn").addEventListener("click", async () => {
    const copyStatus = $("st-copy-status");
    const text = buildReportText(latestResults);
    try {
      await navigator.clipboard.writeText(text);
      if (copyStatus) copyStatus.textContent = "Report copied to clipboard!";
    } catch (_e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        if (copyStatus) copyStatus.textContent = "Report copied to clipboard!";
      } catch (_e2) {
        if (copyStatus) copyStatus.textContent = "Copy failed — select from console.";
      }
      ta.remove();
    }
  });
})();
