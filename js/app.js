(function (global) {
  "use strict";

  const GEMINI_KEY_STORAGE = "vibesync_gemini_api_key";
  const BRAND_KITS_STORAGE = "vibesync_brand_kits";
  const UI_THEME_STORAGE = "vibesync_ui_theme";

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const {
      SCRIPT_PRESETS,
      generateLocalSocialPackage,
      generateGeminiSocialPackage
    } = global.VibeSyncPresets;

    // DOM References
    const appShell = document.getElementById("app");
    const reelCanvas = document.getElementById("reelCanvas");
    const miniSpectrumCanvas = document.getElementById("miniSpectrumCanvas");
    const canvasStageWrapper = document.getElementById("canvasStageWrapper");

    const scriptInput = document.getElementById("scriptInput");
    const lineCounterBadge = document.getElementById("lineCounterBadge");
    const stagePhraseLabel = document.getElementById("stagePhraseLabel");
    const autoAdvanceToggle = document.getElementById("autoAdvanceToggle");
    const prevLineBtn = document.getElementById("prevLineBtn");
    const nextLineBtn = document.getElementById("nextLineBtn");

    const micBtn = document.getElementById("micBtn");
    const speechBtn = document.getElementById("speechBtn");
    const speechLivePreview = document.getElementById("speechLivePreview");
    const speechTranscriptText = document.getElementById("speechTranscriptText");
    const audioFileInput = document.getElementById("audioFileInput");
    const tapBeatBtn = document.getElementById("tapBeatBtn");
    const demoBeatBtn = document.getElementById("demoBeatBtn");
    const demoBeatLabel = document.getElementById("demoBeatLabel");
    const bassDropBtn = document.getElementById("bassDropBtn");
    const autoSyncMoodToggle = document.getElementById("autoSyncMoodToggle");
    const bpmSlider = document.getElementById("bpmSlider");
    const bpmSliderVal = document.getElementById("bpmSliderVal");
    const audioStatusBadge = document.getElementById("audioStatusBadge");
    const audioAlert = document.getElementById("audioAlert");

    // Script Display Mode & Hook Opener
    const hookOpenerToggle = document.getElementById("hookOpenerToggle");
    const replayHookBtn = document.getElementById("replayHookBtn");

    // Brand Kits
    const brandKitNameInput = document.getElementById("brandKitNameInput");
    const saveKitBtn = document.getElementById("saveKitBtn");
    const brandKitSelect = document.getElementById("brandKitSelect");
    const loadKitBtn = document.getElementById("loadKitBtn");
    const deleteKitBtn = document.getElementById("deleteKitBtn");
    const brandKitCountBadge = document.getElementById("brandKitCountBadge");

    // Branding & Media Controls
    const bgImageInput = document.getElementById("bgImageInput");
    const bgUploadLabel = document.getElementById("bgUploadLabel");
    const bgUploadText = document.getElementById("bgUploadText");
    const clearBgBtn = document.getElementById("clearBgBtn");
    const bgVideoInput = document.getElementById("bgVideoInput");
    const bgVideoLabel = document.getElementById("bgVideoLabel");
    const bgVideoText = document.getElementById("bgVideoText");
    const clearVideoBtn = document.getElementById("clearVideoBtn");
    const videoControls = document.getElementById("videoControls");
    const videoPlayPauseBtn = document.getElementById("videoPlayPauseBtn");
    const pureVideoModeToggle = document.getElementById("pureVideoModeToggle");
    const videoDimmerSlider = document.getElementById("videoDimmerSlider");
    const videoDimmerVal = document.getElementById("videoDimmerVal");
    const logoImageInput = document.getElementById("logoImageInput");
    const logoUploadLabel = document.getElementById("logoUploadLabel");
    const logoUploadText = document.getElementById("logoUploadText");
    const clearLogoBtn = document.getElementById("clearLogoBtn");
    const logoControls = document.getElementById("logoControls");
    const logoOpacitySlider = document.getElementById("logoOpacitySlider");
    const logoOpacityVal = document.getElementById("logoOpacityVal");

    const filePlayer = document.getElementById("filePlayer");
    const filePlayPauseBtn = document.getElementById("filePlayPauseBtn");
    const filePlayIcon = document.getElementById("filePlayIcon");
    const fileNameLabel = document.getElementById("fileNameLabel");
    const fileTimeLabel = document.getElementById("fileTimeLabel");

    const noiseGateSlider = document.getElementById("noiseGateSlider");
    const noiseGateVal = document.getElementById("noiseGateVal");
    const sensitivitySlider = document.getElementById("sensitivitySlider");
    const sensitivityVal = document.getElementById("sensitivityVal");
    const speedSlider = document.getElementById("speedSlider");
    const speedVal = document.getElementById("speedVal");
    const bandReadout = document.getElementById("bandReadout");

    const bassLed = document.getElementById("bassLed");
    const bassIndicatorText = document.getElementById("bassIndicatorText");
    const bpmDisplay = document.getElementById("bpmDisplay");
    const aspectReadout = document.getElementById("aspectReadout");

    const safeZonesBtn = document.getElementById("safeZonesBtn");
    const themeToggleBtn = document.getElementById("themeToggleBtn");
    const stageModeBtn = document.getElementById("stageModeBtn");
    const exitStageBtn = document.getElementById("exitStageBtn");
    const saveCoverBtn = document.getElementById("saveCoverBtn");
    const exportBtn = document.getElementById("exportBtn");
    const exportLabel = document.getElementById("exportLabel");

    // Social UI
    const aiModePill = document.getElementById("aiModePill");
    const regenerateSocialBtn = document.getElementById("regenerateSocialBtn");
    const hooksOutput = document.getElementById("hooksOutput");
    const igOutput = document.getElementById("igOutput");
    const tiktokOutput = document.getElementById("tiktokOutput");
    const linkedinOutput = document.getElementById("linkedinOutput");
    const hashtagsOutput = document.getElementById("hashtagsOutput");
    const postingTipOutput = document.getElementById("postingTipOutput");

    // Settings Modal
    const settingsBtn = document.getElementById("settingsBtn");
    const settingsModal = document.getElementById("settingsModal");
    const closeSettingsBtn = document.getElementById("closeSettingsBtn");
    const geminiKeyInput = document.getElementById("geminiKeyInput");
    const geminiKeyStatus = document.getElementById("geminiKeyStatus");
    const saveKeyBtn = document.getElementById("saveKeyBtn");
    const clearKeyBtn = document.getElementById("clearKeyBtn");

    const toastEl = document.getElementById("toast");

    // State
    let currentMood = "cyberpunk";
    let showSafeZones = false;
    let bgObjectUrl = null;
    let bgVideoObjectUrl = null;
    let bgVideoEl = null;
    let logoObjectUrl = null;
    let logoDataUrl = "";
    let logoFileName = "";
    let socialVariantSeed = 0;
    let socialDebounceTimer = null;
    let toastTimer = null;
    let bassFlashTimeout = null;
    let isStageMode = false;

    // Live Speech State
    let speechRecognition = null;
    let isSpeechActive = false;

    // Recording State
    let mediaRecorder = null;
    let recordedChunks = [];
    let isRecording = false;
    let recordStartMs = 0;
    let recordTimerInterval = null;

    function showToast(message) {
      toastEl.textContent = message;
      toastEl.classList.remove("hidden");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.add("hidden");
      }, 2600);
    }

    // Initialize Renderer
    const renderer = new global.VibeSyncCanvasRenderer(reelCanvas);

    // Initialize Audio Engine
    const audioEngine = new global.VibeSyncAudioEngine({
      onStatusChange: (info) => {
        audioStatusBadge.textContent = info.status;
        audioStatusBadge.className = "status-badge";
        if (info.state === "live") audioStatusBadge.classList.add("status-live");
        else if (info.state === "paused") audioStatusBadge.classList.add("status-paused");
        else if (info.state === "error") audioStatusBadge.classList.add("status-error");
        else audioStatusBadge.classList.add("status-idle");

        if (info.message) {
          audioAlert.textContent = info.message;
          audioAlert.classList.remove("hidden");
        } else {
          audioAlert.classList.add("hidden");
        }

        // Update button active states
        micBtn.classList.toggle("active", info.mode === "mic" && info.state === "live");
        demoBeatBtn.classList.toggle("active", info.mode === "demo" && info.state === "live");
        demoBeatLabel.textContent =
          info.mode === "demo" && info.state === "live"
            ? "Stop Beat"
            : "Play Beat";

        if (info.mode === "file") {
          filePlayer.classList.remove("hidden");
          if (info.fileName) fileNameLabel.textContent = info.fileName;
          filePlayIcon.innerHTML =
            info.state === "live"
              ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
              : '<polygon points="5 3 19 12 5 21 5 3"/>';
        } else if (info.mode !== "idle") {
          filePlayer.classList.add("hidden");
        }
      },
      onBeat: (metrics) => {
        renderer.triggerBeat(metrics, autoAdvanceToggle.checked);
        syncPhraseTelemetry();

        bassLed.classList.add("hit");
        bassIndicatorText.textContent = "BASS HIT";
        clearTimeout(bassFlashTimeout);
        bassFlashTimeout = setTimeout(() => {
          bassLed.classList.remove("hit");
          bassIndicatorText.textContent = audioEngine.isPlaying ? "SYNC ACTIVE" : "BASS READY";
        }, 120);
      },
      onBassDropStart: () => {
        renderer.triggerBassDropStart();
        bassDropBtn.classList.add("dropping");
        bassIndicatorText.textContent = "DROP RISER";
      },
      onBassDropImpact: () => {
        renderer.triggerBassDropImpact(autoAdvanceToggle.checked);
        syncPhraseTelemetry();
        bassDropBtn.classList.remove("dropping");

        bassLed.classList.add("hit");
        bassIndicatorText.textContent = "BASS DROP!";
        clearTimeout(bassFlashTimeout);
        bassFlashTimeout = setTimeout(() => {
          bassLed.classList.remove("hit");
          bassIndicatorText.textContent = audioEngine.isPlaying ? "SYNC ACTIVE" : "BASS READY";
        }, 260);
      },
      onFileTimeUpdate: (curr, dur) => {
        fileTimeLabel.textContent = `${formatTime(curr)} / ${formatTime(dur)}`;
      }
    });

    function getScriptLines() {
      return scriptInput.value
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    }

    function syncPhraseTelemetry() {
      const idx = renderer.lineIndex + 1;
      const total = renderer.lines.length;
      lineCounterBadge.textContent = `Line ${idx} / ${total}`;
      stagePhraseLabel.textContent = renderer.getCurrentPhrase();
    }

    function applyScript(resetIndex = false) {
      const lines = getScriptLines();
      renderer.setLines(lines, !resetIndex);
      syncPhraseTelemetry();
      scheduleSocialRefresh();
    }

    function loadPreset(presetKey) {
      const preset = SCRIPT_PRESETS[presetKey];
      if (!preset) return;
      scriptInput.value = preset.lines.join("\n");
      document.querySelectorAll(".preset-chip").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.preset === presetKey);
      });
      applyScript(true);
    }

    // Aspect Ratio Switcher
    function setAspectRatio(ratio) {
      document.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.aspect === ratio);
      });
      canvasStageWrapper.classList.remove("ratio-9-16", "ratio-1-1", "ratio-16-9");
      if (ratio === "9:16") canvasStageWrapper.classList.add("ratio-9-16");
      else if (ratio === "1:1") canvasStageWrapper.classList.add("ratio-1-1");
      else canvasStageWrapper.classList.add("ratio-16-9");

      renderer.setAspectRatio(ratio);
      const cfg = global.VibeSyncAspectConfig[ratio];
      aspectReadout.textContent = cfg ? cfg.label : ratio;

      const isReel = ratio === "9:16";
      safeZonesBtn.disabled = !isReel;
      if (!isReel && showSafeZones) {
        safeZonesBtn.classList.remove("active");
      } else if (isReel) {
        safeZonesBtn.classList.toggle("active", showSafeZones);
      }
    }

    // Visual Mood, Visualizer, Text Motion, Display Mode Helpers
    function setMood(moodKey) {
      currentMood = moodKey;
      document.querySelectorAll(".mood-card").forEach((c) => {
        c.classList.toggle("active", c.dataset.mood === moodKey);
      });
      renderer.setMood(moodKey);
      scheduleSocialRefresh();
    }

    function setVisualizerStyle(style) {
      document.querySelectorAll("#visualizerGrid .opt-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.visualizer === style);
      });
      renderer.setVisualizerStyle(style);
    }

    function setTextMotion(motion) {
      document.querySelectorAll("#textMotionGrid .opt-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.motion === motion);
      });
      renderer.setTextMotion(motion);
    }

    function setDisplayMode(mode) {
      document.querySelectorAll("#displayModeGrid .opt-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.displayMode === mode);
      });
      renderer.setDisplayMode(mode);
    }

    function setSafeZonesState(enabled) {
      showSafeZones = Boolean(enabled);
      renderer.setShowSafeZones(showSafeZones);
      safeZonesBtn.classList.toggle("active", showSafeZones && renderer.aspect === "9:16");
    }

    function toggleSafeZones() {
      if (renderer.aspect !== "9:16") {
        showToast("Safe Zones are available in 9:16 Reel mode");
        return;
      }
      setSafeZonesState(!showSafeZones);
    }

    function setLogoPositionUI(pos) {
      document.querySelectorAll("[data-logo-pos]").forEach((b) => {
        b.classList.toggle("active", b.dataset.logoPos === pos);
      });
      renderer.setLogoPosition(pos);
    }

    function setLogoOpacityUI(pct) {
      logoOpacitySlider.value = pct;
      logoOpacityVal.textContent = `${pct}%`;
      renderer.setLogoOpacity(pct / 100);
    }

    function encodeLogoForStorage(img) {
      try {
        const maxDim = 280;
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * ratio));
        c.height = Math.max(1, Math.round(img.height * ratio));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL("image/png");
      } catch (_) {
        return "";
      }
    }

    function applyBrandLogoFromDataUrl(dataUrl, labelName) {
      if (!dataUrl) {
        if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl);
        logoObjectUrl = null;
        logoDataUrl = "";
        logoFileName = "";
        renderer.setBrandLogo(null);
        logoUploadText.textContent = "Brand Logo";
        logoUploadLabel.classList.remove("active");
        clearLogoBtn.classList.add("hidden");
        logoControls.classList.add("hidden");
        return;
      }
      const img = new Image();
      img.onload = () => {
        logoDataUrl = dataUrl;
        logoFileName = labelName || "Saved Logo";
        renderer.setBrandLogo(img);
        logoUploadText.textContent = logoFileName;
        logoUploadLabel.classList.add("active");
        clearLogoBtn.classList.remove("hidden");
        logoControls.classList.remove("hidden");
      };
      img.src = dataUrl;
    }

    /* =========================================================================
       BRAND KITS (localStorage)
       ========================================================================= */
    function readBrandKits() {
      try {
        const raw = localStorage.getItem(BRAND_KITS_STORAGE);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    function writeBrandKits(kits) {
      localStorage.setItem(BRAND_KITS_STORAGE, JSON.stringify(kits));
    }

    function renderBrandKitsSelect(selectedName = "") {
      const kits = readBrandKits();
      brandKitCountBadge.textContent = `${kits.length} Saved`;
      brandKitSelect.innerHTML = "";
      if (!kits.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "No saved kits yet";
        brandKitSelect.appendChild(opt);
        return;
      }
      kits.forEach((k) => {
        const opt = document.createElement("option");
        opt.value = k.name;
        opt.textContent = `${k.name} (${k.mood})`;
        if (k.name === selectedName) opt.selected = true;
        brandKitSelect.appendChild(opt);
      });
    }

    function saveCurrentBrandKit() {
      const name = brandKitNameInput.value.trim();
      if (!name) {
        showToast("Enter a Brand Kit name first");
        brandKitNameInput.focus();
        return;
      }

      const kits = readBrandKits().filter((k) => k.name.toLowerCase() !== name.toLowerCase());
      const kit = {
        name,
        mood: currentMood,
        visualizerStyle: renderer.visualizerStyle,
        textMotion: renderer.textMotion,
        showSafeZones,
        logoDataUrl,
        logoName: logoFileName,
        logoPosition: renderer.logoPosition,
        logoOpacity: Math.round(renderer.logoOpacity * 100)
      };
      kits.unshift(kit);

      try {
        writeBrandKits(kits);
        brandKitNameInput.value = "";
        renderBrandKitsSelect(name);
        showToast(`Saved Brand Kit "${name}"`);
      } catch (err) {
        showToast("Storage full — try a smaller brand logo");
      }
    }

    function loadSelectedBrandKit() {
      const selected = brandKitSelect.value;
      if (!selected) {
        showToast("No Brand Kit selected");
        return;
      }
      const kit = readBrandKits().find((k) => k.name === selected);
      if (!kit) return;

      if (kit.mood) setMood(kit.mood);
      if (kit.visualizerStyle) setVisualizerStyle(kit.visualizerStyle);
      if (kit.textMotion) setTextMotion(kit.textMotion);
      setSafeZonesState(Boolean(kit.showSafeZones));
      applyBrandLogoFromDataUrl(kit.logoDataUrl || "", kit.logoName || "Brand Logo");
      if (kit.logoPosition) setLogoPositionUI(kit.logoPosition);
      if (kit.logoOpacity) setLogoOpacityUI(kit.logoOpacity);
      showToast(`Loaded Brand Kit "${kit.name}"`);
    }

    function deleteSelectedBrandKit() {
      const selected = brandKitSelect.value;
      if (!selected) {
        showToast("Select a Brand Kit to delete");
        return;
      }
      const remaining = readBrandKits().filter((k) => k.name !== selected);
      writeBrandKits(remaining);
      renderBrandKitsSelect();
      showToast(`Deleted Brand Kit "${selected}"`);
    }

    /* =========================================================================
       LIVE VOICE-TO-TYPOGRAPHY (Web Speech API)
       ========================================================================= */
    function stopLiveSpeech() {
      isSpeechActive = false;
      speechBtn.classList.remove("active");
      speechLivePreview.classList.add("hidden");
      renderer.setLiveSpeechPhrase("");
      syncPhraseTelemetry();
      if (speechRecognition) {
        try { speechRecognition.stop(); } catch (_) {}
      }
    }

    async function toggleLiveSpeech() {
      if (isSpeechActive) {
        stopLiveSpeech();
        return;
      }

      const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!SpeechRec) {
        const msg =
          "Web Speech API is not supported in this browser. Please use Google Chrome or Microsoft Edge for Live Speech.";
        audioAlert.textContent = msg;
        audioAlert.classList.remove("hidden");
        showToast("Web Speech requires Chrome or Edge");
        return;
      }

      audioAlert.classList.add("hidden");

      // Automatically engage Live Mic reactivity so voice volume pulses typography
      if (!audioEngine.isPlaying) {
        await audioEngine.toggleMic();
      }

      if (!speechRecognition) {
        speechRecognition = new SpeechRec();
        speechRecognition.continuous = true;
        speechRecognition.interimResults = true;
        speechRecognition.lang = "en-US";

        speechRecognition.onresult = (event) => {
          let latestTranscript = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            latestTranscript += " " + event.results[i][0].transcript;
          }
          const words = latestTranscript.trim().split(/\s+/).filter(Boolean);
          if (words.length) {
            const snippet = words.slice(-5).join(" ");
            speechTranscriptText.textContent = snippet;
            renderer.setLiveSpeechPhrase(snippet);
            stagePhraseLabel.textContent = snippet.toUpperCase();
          }
        };

        speechRecognition.onerror = (ev) => {
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            audioAlert.textContent = "Speech recognition mic permission denied.";
            audioAlert.classList.remove("hidden");
            stopLiveSpeech();
          }
        };

        speechRecognition.onend = () => {
          if (isSpeechActive) {
            try { speechRecognition.start(); } catch (_) {}
          }
        };
      }

      try {
        isSpeechActive = true;
        speechBtn.classList.add("active");
        speechTranscriptText.textContent = "Listening for speech...";
        speechLivePreview.classList.remove("hidden");
        speechRecognition.start();
        showToast("Live Speech active — speak into your mic");
      } catch (err) {
        stopLiveSpeech();
        showToast("Could not start Live Speech");
      }
    }

    function saveCoverThumbnail() {
      renderer.setSuppressSafeZones(true);
      renderer.render(0.016, audioEngine.metrics);
      const dataUrl = reelCanvas.toDataURL("image/png");
      renderer.setSuppressSafeZones(isRecording);
      renderer.render(0.001, audioEngine.metrics);

      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "vibesync-cover.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast("Saved vibesync-cover.png!");
    }

    function loadImageFromFile(file, onReady) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => onReady(img, url);
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast("Could not load selected image file");
      };
      img.src = url;
    }

    function handleTapBeat() {
      audioEngine.triggerManualBeat();
      tapBeatBtn.classList.add("tapped");
      setTimeout(() => tapBeatBtn.classList.remove("tapped"), 110);
    }

    // Social Media Manager Generation
    function renderSocialPackage(pkg) {
      hooksOutput.textContent = pkg.hooks;
      igOutput.textContent = pkg.instagram;
      tiktokOutput.textContent = pkg.tiktok;
      linkedinOutput.textContent = pkg.linkedin;
      hashtagsOutput.textContent = pkg.hashtags;
      postingTipOutput.textContent = pkg.postingTip;

      aiModePill.textContent = pkg.source || "Smart Local";
      aiModePill.classList.toggle("gemini-active", pkg.source === "Gemini Live");
    }

    async function refreshSocialPackage(forceGemini = false) {
      const lines = getScriptLines();
      const savedKey = localStorage.getItem(GEMINI_KEY_STORAGE) || "";

      if (savedKey && forceGemini) {
        aiModePill.textContent = "Generating...";
        try {
          const pkg = await generateGeminiSocialPackage(lines, currentMood, savedKey);
          renderSocialPackage(pkg);
          return;
        } catch (err) {
          showToast(`Gemini fallback: ${err.message}`);
        }
      }

      const localPkg = generateLocalSocialPackage(lines, currentMood, socialVariantSeed);
      renderSocialPackage(localPkg);
    }

    function scheduleSocialRefresh() {
      clearTimeout(socialDebounceTimer);
      socialDebounceTimer = setTimeout(() => {
        refreshSocialPackage(false);
      }, 220);
    }

    // Fullscreen Stage Mode
    function setStageMode(enabled) {
      isStageMode = enabled;
      appShell.classList.toggle("stage-mode", enabled);

      if (enabled) {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }

    document.addEventListener("fullscreenchange", () => {
      if (!document.fullscreenElement && isStageMode) {
        isStageMode = false;
        appShell.classList.remove("stage-mode");
      }
    });

    // MediaRecorder WebM Export
    function toggleRecording() {
      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    }

    function startRecording() {
      if (typeof MediaRecorder === "undefined") {
        showToast("MediaRecorder API is not supported in this browser.");
        return;
      }

      // Always hide Safe-Zone guides during WebM export
      renderer.setSuppressSafeZones(true);
      renderer.render(0.016, audioEngine.metrics);

      const videoStream = reelCanvas.captureStream(60);
      const combinedStream = new MediaStream();
      videoStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

      const audioTrack = audioEngine.getRecordingAudioTrack();
      if (audioTrack && audioEngine.isPlaying && audioEngine.mode !== "mic") {
        combinedStream.addTrack(audioTrack);
      }

      const mimeCandidates = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9",
        "video/webm"
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

      try {
        recordedChunks = [];
        mediaRecorder = mimeType
          ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 6000000 })
          : new MediaRecorder(combinedStream);

        mediaRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
        };

        mediaRecorder.onstop = () => {
          const blob = new Blob(recordedChunks, { type: mimeType || "video/webm" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "-");
          a.href = url;
          a.download = `vibesync-${currentMood}-${stamp}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          showToast("Exported WebM reel!");
        };

        mediaRecorder.start(250);
        isRecording = true;
        recordStartMs = performance.now();
        exportBtn.classList.add("recording");
        exportLabel.textContent = "Stop 00:00";

        recordTimerInterval = setInterval(() => {
          const sec = (performance.now() - recordStartMs) / 1000;
          exportLabel.textContent = `Stop ${formatTime(sec)}`;
        }, 500);

        showToast("Recording started — press R or click Stop to export");
      } catch (err) {
        showToast(`Recording error: ${err.message}`);
      }
    }

    function stopRecording() {
      if (!isRecording) return;
      isRecording = false;
      renderer.setSuppressSafeZones(false);
      clearInterval(recordTimerInterval);
      exportBtn.classList.remove("recording");
      exportLabel.textContent = "Export WebM";
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
      }
    }

    // Event Listeners
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => setAspectRatio(btn.dataset.aspect));
    });

    document.querySelectorAll(".preset-chip").forEach((btn) => {
      btn.addEventListener("click", () => loadPreset(btn.dataset.preset));
    });

    scriptInput.addEventListener("input", () => {
      document.querySelectorAll(".preset-chip").forEach((b) => b.classList.remove("active"));
      applyScript(false);
    });

    prevLineBtn.addEventListener("click", () => {
      renderer.setLineIndex(renderer.lineIndex - 1);
      syncPhraseTelemetry();
    });

    nextLineBtn.addEventListener("click", () => {
      renderer.setLineIndex(renderer.lineIndex + 1);
      syncPhraseTelemetry();
    });

    document.querySelectorAll(".mood-card").forEach((card) => {
      card.addEventListener("click", () => setMood(card.dataset.mood));
    });

    // Left Panel 3-Tab Navigation
    document.querySelectorAll(".left-tab-btn").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        const target = tabBtn.dataset.tab;
        document.querySelectorAll(".left-tab-btn").forEach((b) => {
          const active = b.dataset.tab === target;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".tab-pane").forEach((pane) => {
          pane.classList.toggle("active", pane.dataset.tabPane === target);
        });
      });
    });

    micBtn.addEventListener("click", () => audioEngine.toggleMic());
    speechBtn.addEventListener("click", toggleLiveSpeech);
    tapBeatBtn.addEventListener("click", handleTapBeat);
    demoBeatBtn.addEventListener("click", () => audioEngine.toggleDemoBeat());
    bassDropBtn.addEventListener("click", () => audioEngine.triggerBassDrop());

    // Display Mode & Hook Opener
    document.querySelectorAll("#displayModeGrid .opt-pill").forEach((btn) => {
      btn.addEventListener("click", () => setDisplayMode(btn.dataset.displayMode));
    });

    hookOpenerToggle.addEventListener("change", () => {
      renderer.setHookOpener(hookOpenerToggle.checked);
    });

    replayHookBtn.addEventListener("click", () => {
      renderer.setLineIndex(0);
      syncPhraseTelemetry();
    });

    // Brand Kits
    saveKitBtn.addEventListener("click", saveCurrentBrandKit);
    loadKitBtn.addEventListener("click", loadSelectedBrandKit);
    deleteKitBtn.addEventListener("click", deleteSelectedBrandKit);

    // Visualizer Style & Text Motion pickers
    document.querySelectorAll("#visualizerGrid .opt-pill").forEach((btn) => {
      btn.addEventListener("click", () => setVisualizerStyle(btn.dataset.visualizer));
    });

    document.querySelectorAll("#textMotionGrid .opt-pill").forEach((btn) => {
      btn.addEventListener("click", () => setTextMotion(btn.dataset.motion));
    });

    // Background Image & Brand Logo uploads
    bgImageInput.addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      loadImageFromFile(file, (img, url) => {
        if (bgObjectUrl) URL.revokeObjectURL(bgObjectUrl);
        bgObjectUrl = url;
        renderer.setBackgroundImage(img);
        bgUploadText.textContent = file.name;
        bgUploadLabel.classList.add("active");
        clearBgBtn.classList.remove("hidden");
      });
      bgImageInput.value = "";
    });

    clearBgBtn.addEventListener("click", () => {
      if (bgObjectUrl) URL.revokeObjectURL(bgObjectUrl);
      bgObjectUrl = null;
      renderer.setBackgroundImage(null);
      bgUploadText.textContent = "Bg Image";
      bgUploadLabel.classList.remove("active");
      clearBgBtn.classList.add("hidden");
    });

    // Background Video upload, Pure Video Mode & Dimmer
    function clearBackgroundVideo() {
      if (bgVideoEl) {
        try { bgVideoEl.pause(); } catch (_) {}
        bgVideoEl.removeAttribute("src");
        bgVideoEl.load();
      }
      if (bgVideoObjectUrl) {
        URL.revokeObjectURL(bgVideoObjectUrl);
        bgVideoObjectUrl = null;
      }
      renderer.setBackgroundVideo(null);
      bgVideoText.textContent = "Background Video (.mp4 / .webm)";
      bgVideoLabel.classList.remove("active");
      clearVideoBtn.classList.add("hidden");
      videoControls.classList.add("hidden");
    }

    bgVideoInput.addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;

      if (bgVideoObjectUrl) URL.revokeObjectURL(bgVideoObjectUrl);
      bgVideoObjectUrl = URL.createObjectURL(file);

      if (!bgVideoEl) {
        bgVideoEl = document.createElement("video");
        bgVideoEl.muted = true;
        bgVideoEl.loop = true;
        bgVideoEl.playsInline = true;
      }

      bgVideoEl.onloadeddata = () => {
        bgVideoEl.play().catch(() => {});
        videoPlayPauseBtn.textContent = "Pause Video";
      };
      bgVideoEl.onerror = () => {
        clearBackgroundVideo();
        showToast("Could not load selected video file");
      };

      bgVideoEl.src = bgVideoObjectUrl;
      bgVideoEl.play().catch(() => {});

      // Automatically turn ON Pure Video Mode when a video is uploaded
      pureVideoModeToggle.checked = true;
      renderer.setPureVideoMode(true);
      renderer.setVideoDimmer(Number(videoDimmerSlider.value) / 100);
      renderer.setBackgroundVideo(bgVideoEl);

      bgVideoText.textContent = file.name;
      bgVideoLabel.classList.add("active");
      clearVideoBtn.classList.remove("hidden");
      videoControls.classList.remove("hidden");
      videoPlayPauseBtn.textContent = "Pause Video";
      bgVideoInput.value = "";
    });

    clearVideoBtn.addEventListener("click", clearBackgroundVideo);

    videoPlayPauseBtn.addEventListener("click", () => {
      if (!bgVideoEl) return;
      if (bgVideoEl.paused) {
        bgVideoEl.play().catch(() => {});
        videoPlayPauseBtn.textContent = "Pause Video";
      } else {
        bgVideoEl.pause();
        videoPlayPauseBtn.textContent = "Play Video";
      }
    });

    pureVideoModeToggle.addEventListener("change", () => {
      renderer.setPureVideoMode(pureVideoModeToggle.checked);
    });

    videoDimmerSlider.addEventListener("input", () => {
      const val = Number(videoDimmerSlider.value);
      videoDimmerVal.textContent = `${val}%`;
      renderer.setVideoDimmer(val / 100);
    });

    logoImageInput.addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      loadImageFromFile(file, (img, url) => {
        if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl);
        logoObjectUrl = url;
        logoDataUrl = encodeLogoForStorage(img);
        logoFileName = file.name;
        renderer.setBrandLogo(img);
        logoUploadText.textContent = file.name;
        logoUploadLabel.classList.add("active");
        clearLogoBtn.classList.remove("hidden");
        logoControls.classList.remove("hidden");
      });
      logoImageInput.value = "";
    });

    clearLogoBtn.addEventListener("click", () => {
      applyBrandLogoFromDataUrl("", "");
    });

    document.querySelectorAll("[data-logo-pos]").forEach((btn) => {
      btn.addEventListener("click", () => setLogoPositionUI(btn.dataset.logoPos));
    });

    logoOpacitySlider.addEventListener("input", () => {
      setLogoOpacityUI(Number(logoOpacitySlider.value));
    });

    document.querySelectorAll(".beat-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const beatId = pill.dataset.beat;
        document.querySelectorAll(".beat-pill").forEach((p) => {
          p.classList.toggle("active", p.dataset.beat === beatId);
        });

        const beat = audioEngine.selectDemoBeat(beatId, true);
        if (beat) {
          bpmSlider.value = beat.bpm;
          bpmSliderVal.textContent = `${beat.bpm} BPM`;
          if (autoSyncMoodToggle.checked && beat.suggestedMood) {
            setMood(beat.suggestedMood);
          }
        }
      });
    });

    bpmSlider.addEventListener("input", () => {
      const bpm = Number(bpmSlider.value);
      bpmSliderVal.textContent = `${bpm} BPM`;
      audioEngine.setDemoBpm(bpm);
    });

    audioFileInput.addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (file) {
        audioEngine.loadAudioFile(file);
        audioFileInput.value = "";
      }
    });

    filePlayPauseBtn.addEventListener("click", () => audioEngine.toggleFilePlayPause());

    noiseGateSlider.addEventListener("input", () => {
      const val = Number(noiseGateSlider.value);
      noiseGateVal.textContent = `${val}%`;
      audioEngine.setNoiseGate(val / 100);
    });

    sensitivitySlider.addEventListener("input", () => {
      const val = Number(sensitivitySlider.value);
      sensitivityVal.textContent = `${val}%`;
      audioEngine.setSensitivity(val / 100);
    });

    speedSlider.addEventListener("input", () => {
      const val = Number(speedSlider.value) / 100;
      speedVal.textContent = `${val.toFixed(1)}x`;
      audioEngine.setSpeed(val);
      renderer.setSpeed(val);
    });

    function applyUiTheme(theme, persist = false) {
      const normalized = theme === "light" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", normalized);
      themeToggleBtn.setAttribute("aria-pressed", String(normalized === "light"));
      themeToggleBtn.title =
        normalized === "light" ? "Switch to Dark Mode" : "Switch to Light Mode";
      if (persist) {
        try {
          localStorage.setItem(UI_THEME_STORAGE, normalized);
        } catch (_) {}
      }
    }

    safeZonesBtn.addEventListener("click", toggleSafeZones);
    themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      applyUiTheme(current === "light" ? "dark" : "light", true);
    });
    stageModeBtn.addEventListener("click", () => setStageMode(!isStageMode));
    exitStageBtn.addEventListener("click", () => setStageMode(false));
    saveCoverBtn.addEventListener("click", saveCoverThumbnail);
    exportBtn.addEventListener("click", toggleRecording);

    regenerateSocialBtn.addEventListener("click", () => {
      socialVariantSeed++;
      const hasKey = Boolean(localStorage.getItem(GEMINI_KEY_STORAGE));
      refreshSocialPackage(hasKey);
    });

    // Copy buttons
    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetId = btn.dataset.copyTarget;
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;
        let text = targetEl.textContent.trim();
        if (targetId === "hashtagsOutput" && postingTipOutput.textContent) {
          text += "\n\n" + postingTipOutput.textContent.trim();
        }
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = "Copied!";
          btn.classList.add("copied");
          setTimeout(() => {
            btn.textContent = "Copy";
            btn.classList.remove("copied");
          }, 1500);
        } catch (_) {
          showToast("Clipboard permission unavailable");
        }
      });
    });

    // Settings Modal
    function openSettingsModal() {
      const stored = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
      geminiKeyInput.value = stored;
      geminiKeyStatus.textContent = stored
        ? "Gemini API key configured — Refresh will use Gemini Live."
        : "No key saved — using Smart Local offline generator.";
      settingsModal.classList.remove("hidden");
    }

    settingsBtn.addEventListener("click", openSettingsModal);
    closeSettingsBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));
    settingsModal.addEventListener("click", (e) => {
      if (e.target === settingsModal) settingsModal.classList.add("hidden");
    });

    saveKeyBtn.addEventListener("click", () => {
      const key = geminiKeyInput.value.trim();
      if (key) {
        localStorage.setItem(GEMINI_KEY_STORAGE, key);
        settingsModal.classList.add("hidden");
        showToast("Gemini API key saved");
        refreshSocialPackage(true);
      } else {
        localStorage.removeItem(GEMINI_KEY_STORAGE);
        settingsModal.classList.add("hidden");
        refreshSocialPackage(false);
      }
    });

    clearKeyBtn.addEventListener("click", () => {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      geminiKeyInput.value = "";
      geminiKeyStatus.textContent = "Key cleared — using Smart Local offline generator.";
      refreshSocialPackage(false);
      showToast("Gemini API key cleared");
    });

    // Keyboard Shortcuts: Space (play/pause or advance line), F (Stage Mode), R (Record)
    document.addEventListener("keydown", (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "textarea" || tag === "input") return;
      if (!settingsModal.classList.contains("hidden")) {
        if (e.key === "Escape") settingsModal.classList.add("hidden");
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        const result = audioEngine.togglePlayOrAdvance();
        if (result === "advance") {
          renderer.setLineIndex(renderer.lineIndex + 1);
          syncPhraseTelemetry();
        }
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        setStageMode(!isStageMode);
      } else if (e.key === "Escape" && isStageMode) {
        setStageMode(false);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        toggleRecording();
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        audioEngine.triggerBassDrop();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        handleTapBeat();
      } else if (e.key === "ArrowRight") {
        renderer.setLineIndex(renderer.lineIndex + 1);
        syncPhraseTelemetry();
      } else if (e.key === "ArrowLeft") {
        renderer.setLineIndex(renderer.lineIndex - 1);
        syncPhraseTelemetry();
      }
    });

    // Initial bootstrap
    const savedTheme = localStorage.getItem(UI_THEME_STORAGE);
    applyUiTheme(savedTheme === "light" ? "light" : "dark", false);
    loadPreset("music");
    setAspectRatio("9:16");
    setMood("cyberpunk");
    renderBrandKitsSelect();

    // 60fps Main Render Loop
    let lastFrameMs = performance.now();
    function frame(nowMs) {
      const dt = (nowMs - lastFrameMs) / 1000;
      lastFrameMs = nowMs;

      const metrics = audioEngine.update(nowMs);
      renderer.render(dt, metrics);
      audioEngine.renderMiniSpectrum(miniSpectrumCanvas);

      // Update live telemetry readouts
      const bPct = Math.round(metrics.bass * 100);
      const mPct = Math.round(metrics.mid * 100);
      const tPct = Math.round(metrics.treble * 100);
      bandReadout.textContent = `B ${bPct}% · M ${mPct}% · T ${tPct}%`;
      bpmDisplay.textContent = `${metrics.bpm} BPM`;

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  });
})(window);
