(function (global) {
  "use strict";

  const ASPECT_CONFIG = {
    "9:16": { width: 720, height: 1280, label: "1080×1920" },
    "1:1": { width: 960, height: 960, label: "1080×1080" },
    "16:9": { width: 1280, height: 720, label: "1920×1080" }
  };

  class KineticCanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });

      this.aspect = "9:16";
      this.mood = "cyberpunk";
      this.visualizerStyle = "ring"; // 'ring' | 'bars' | 'particles' | 'clean'
      this.textMotion = "slam"; // 'slam' | 'typewriter' | 'wave' | 'split'
      this.displayMode = "full"; // 'full' | 'karaoke'
      this.hookOpenerEnabled = true;
      this.speed = 1.0;

      // Safe zones (editing aid only — excluded during WebM & PNG exports)
      this.showSafeZones = false;
      this.suppressSafeZones = false;

      // Custom branding media
      this.bgImage = null;
      this.bgVideo = null;
      this.pureVideoMode = true;
      this.videoDimmer = 0.2;
      this.logoImage = null;
      this.logoPosition = "top-left"; // 'top-left' | 'bottom-right'
      this.logoOpacity = 0.85;

      this.lines = ["FEEL THE SUB DROP"];
      this.lineIndex = 0;
      this.karaokeWordIndex = 0;
      this.liveSpeechPhrase = "";

      // Spring physics & Z-axis motion state
      this.time = 0;
      this.phraseElapsed = 0;
      this.slamSpring = 1; // spring position
      this.springVel = 0; // spring velocity
      this.shakeMag = 0;
      this.glitchAmount = 0;
      this.dropFlash = 0;
      this.layoutVariant = 0;
      this.kineticPaletteInvert = false;

      // Particles & bursts
      this.particles = this._createParticles(58);
      this.bursts = [];

      // Pre-generated subtle grain canvas for Editorial mood
      this.grainPatternCanvas = this._createGrainCanvas();
      this.grainPattern = null;

      this.setAspectRatio("9:16");
    }

    _createParticles(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: Math.random(),
          y: Math.random(),
          size: 1.8 + Math.random() * 3.8,
          vx: (Math.random() - 0.5) * 0.16,
          vy: -0.06 - Math.random() * 0.2,
          alpha: 0.3 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2
        });
      }
      return list;
    }

    _createGrainCanvas() {
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 160;
      const g = c.getContext("2d");
      const img = g.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 18;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    setAspectRatio(aspectKey) {
      this.aspect = ASPECT_CONFIG[aspectKey] ? aspectKey : "9:16";
      this.resizeBuffer();
    }

    resizeBuffer() {
      const cfg = ASPECT_CONFIG[this.aspect];
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const targetW = Math.round(cfg.width * dpr);
      const targetH = Math.round(cfg.height * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.logicalW = cfg.width;
      this.logicalH = cfg.height;
      this.dpr = dpr;
    }

    _impulseSpring(velImpulse, initialPos = null) {
      if (initialPos !== null) {
        this.slamSpring = initialPos;
      }
      this.springVel += velImpulse;
    }

    setMood(moodKey) {
      this.mood = moodKey;
      this._impulseSpring(4.2, 1.15);
    }

    setVisualizerStyle(style) {
      this.visualizerStyle = style;
    }

    setTextMotion(motion) {
      this.textMotion = motion;
      this.phraseElapsed = 0;
      this._impulseSpring(3.8, 1.12);
    }

    setDisplayMode(mode) {
      this.displayMode = mode === "karaoke" ? "karaoke" : "full";
      this.karaokeWordIndex = 0;
    }

    setHookOpener(enabled) {
      this.hookOpenerEnabled = Boolean(enabled);
    }

    setLiveSpeechPhrase(phrase) {
      const cleaned = (phrase || "").trim();
      if (cleaned && cleaned !== this.liveSpeechPhrase) {
        this.liveSpeechPhrase = cleaned;
        this.karaokeWordIndex = Math.max(0, cleaned.split(/\s+/).length - 1);
        this._impulseSpring(3.0, 1.08);
      } else if (!cleaned) {
        this.liveSpeechPhrase = "";
      }
    }

    setShowSafeZones(enabled) {
      this.showSafeZones = Boolean(enabled);
    }

    setSuppressSafeZones(suppressed) {
      this.suppressSafeZones = Boolean(suppressed);
    }

    setBackgroundImage(img) {
      this.bgImage = img || null;
    }

    setBackgroundVideo(videoEl) {
      this.bgVideo = videoEl || null;
    }

    setPureVideoMode(enabled) {
      this.pureVideoMode = Boolean(enabled);
    }

    setVideoDimmer(opacity) {
      this.videoDimmer = Math.max(0, Math.min(0.7, opacity));
    }

    hasActiveVideo() {
      return Boolean(
        this.bgVideo &&
          this.bgVideo.readyState >= 2 &&
          this.bgVideo.videoWidth > 0 &&
          this.bgVideo.videoHeight > 0
      );
    }

    setBrandLogo(img) {
      this.logoImage = img || null;
    }

    setLogoPosition(pos) {
      this.logoPosition = pos === "bottom-right" ? "bottom-right" : "top-left";
    }

    setLogoOpacity(opacity) {
      this.logoOpacity = Math.max(0.1, Math.min(1.0, opacity));
    }

    setSpeed(speed) {
      this.speed = speed;
    }

    setLines(lines, keepIndex = true) {
      const cleaned = lines.map((l) => l.trim()).filter(Boolean);
      this.lines = cleaned.length ? cleaned : ["VIBESYNC STUDIO"];
      if (!keepIndex || this.lineIndex >= this.lines.length) {
        this.lineIndex = 0;
      }
    }

    setLineIndex(idx) {
      if (!this.lines.length) return;
      this.lineIndex = ((idx % this.lines.length) + this.lines.length) % this.lines.length;
      this.karaokeWordIndex = 0;
      this.phraseElapsed = 0;
      const isHookLine = this.hookOpenerEnabled && this.lineIndex === 0 && !this.liveSpeechPhrase;
      this._impulseSpring(isHookLine ? 5.6 : 4.4, isHookLine ? 1.22 : 1.16);
      this.shakeMag = isHookLine ? 10 : 7;
    }

    triggerBeat(audioMetrics, autoAdvance = false) {
      const bass = audioMetrics.bass || 0.5;
      this._impulseSpring(3.4 + bass * 2.8);
      this.shakeMag = 6 + bass * 8;
      this.glitchAmount = 1.0;
      this.layoutVariant = (this.layoutVariant + 1) % 4;
      this.kineticPaletteInvert = !this.kineticPaletteInvert;

      if (this.visualizerStyle !== "clean") {
        this.bursts.push({
          radius: 30,
          maxRadius: Math.max(this.logicalW, this.logicalH) * 0.52,
          alpha: 0.9,
          sides: this.mood === "cyberpunk" ? 6 : this.mood === "kinetic" ? 4 : 36,
          rotation: Math.random() * Math.PI
        });
        if (this.bursts.length > 7) this.bursts.shift();
      }

      if (this.liveSpeechPhrase) return;

      if (this.displayMode === "karaoke") {
        const words = this.getCurrentPhrase().trim().split(/\s+/).filter(Boolean);
        if (this.karaokeWordIndex + 1 < words.length) {
          this.karaokeWordIndex++;
        } else {
          this.karaokeWordIndex = 0;
          if (autoAdvance && this.lines.length > 1) {
            this.setLineIndex(this.lineIndex + 1);
          }
        }
      } else if (autoAdvance && this.lines.length > 1) {
        this.setLineIndex(this.lineIndex + 1);
      }
    }

    triggerBassDropStart() {
      this._impulseSpring(-2.6, 0.88);
      this.glitchAmount = 0.45;
    }

    triggerBassDropImpact(autoAdvance = false) {
      this._impulseSpring(7.4, 1.32);
      this.shakeMag = 16;
      this.glitchAmount = 1.5;
      this.dropFlash = 0.55;
      this.layoutVariant = (this.layoutVariant + 1) % 4;
      this.kineticPaletteInvert = !this.kineticPaletteInvert;

      if (this.visualizerStyle !== "clean") {
        const maxR = Math.max(this.logicalW, this.logicalH) * 0.72;
        for (let i = 0; i < 3; i++) {
          this.bursts.push({
            radius: 18 + i * 32,
            maxRadius: maxR,
            alpha: 1.0 - i * 0.16,
            sides: this.mood === "cyberpunk" ? 6 : this.mood === "kinetic" ? 4 : 36,
            rotation: i * 0.45
          });
        }
        if (this.bursts.length > 10) {
          this.bursts.splice(0, this.bursts.length - 10);
        }
      }

      if (!this.liveSpeechPhrase && autoAdvance && this.lines.length > 1) {
        this.setLineIndex(this.lineIndex + 1);
      }
    }

    getCurrentPhrase() {
      if (this.liveSpeechPhrase) return this.liveSpeechPhrase;
      return this.lines[this.lineIndex] || "VIBESYNC STUDIO";
    }

    render(dtSec, audioMetrics) {
      this.resizeBuffer();
      const ctx = this.ctx;
      const w = this.logicalW;
      const h = this.logicalH;
      const clampedDt = Math.min(dtSec, 0.05);
      const stepDt = clampedDt * this.speed;

      this.time += stepDt;
      this.phraseElapsed += stepDt;

      // Underdamped spring-physics bounce (velocity + stiffness + damping)
      const stiffness = 260;
      const damping = 14;
      const force = (1.0 - this.slamSpring) * stiffness;
      this.springVel += force * clampedDt;
      this.springVel *= Math.exp(-damping * clampedDt);
      this.slamSpring = Math.max(0.68, Math.min(1.65, this.slamSpring + this.springVel * clampedDt));

      this.shakeMag *= Math.pow(0.015, clampedDt);
      this.glitchAmount *= Math.pow(0.04, clampedDt);
      this.dropFlash *= Math.pow(0.015, clampedDt);

      const bass = audioMetrics ? audioMetrics.bass : 0;
      const mid = audioMetrics ? audioMetrics.mid : 0;
      const treble = audioMetrics ? audioMetrics.treble : 0;
      const pulse = audioMetrics ? audioMetrics.beatPulse : 0;
      const waveform = audioMetrics ? audioMetrics.waveform : null;
      const freqBins = audioMetrics ? audioMetrics.freqBins : null;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      this._updateParticles(stepDt, bass, treble);
      this._updateBursts(stepDt, bass);

      const videoActive = this.hasActiveVideo();

      if (videoActive && this.pureVideoMode) {
        this._renderPureVideo(ctx, w, h, bass, pulse);
      } else if (this.mood === "cyberpunk") {
        this._renderCyberpunk(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins);
      } else if (this.mood === "editorial") {
        this._renderEditorial(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins);
      } else {
        this._renderKinetic(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins);
      }

      // Brand Logo watermark (always exported in WebM & PNG)
      this._drawBrandLogo(ctx, w, h);

      if (this.dropFlash > 0.01 && !(videoActive && this.pureVideoMode)) {
        ctx.fillStyle =
          this.mood === "editorial"
            ? `rgba(217, 56, 30, ${this.dropFlash * 0.45})`
            : `rgba(255, 255, 255, ${this.dropFlash * 0.52})`;
        ctx.fillRect(0, 0, w, h);
      }

      // Reels & Shorts Safe-Zone Guide Overlay (purely visual — never exported)
      if (this.showSafeZones && !this.suppressSafeZones && this.aspect === "9:16") {
        this._drawSafeZonesOverlay(ctx, w, h);
      }

      ctx.restore();
    }

    _updateParticles(dt, bass, treble) {
      const boost = 1 + bass * 4.5 + treble * 2.0;
      for (const p of this.particles) {
        p.x += p.vx * dt * boost;
        p.y += p.vy * dt * boost;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
      }
    }

    _updateBursts(dt, bass) {
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.radius += (260 + bass * 420) * dt;
        b.alpha -= 1.45 * dt;
        b.rotation += 0.45 * dt;
        if (b.alpha <= 0 || b.radius > b.maxRadius) {
          this.bursts.splice(i, 1);
        }
      }
    }

    _wrapLines(ctx, text, maxWidth) {
      const words = text.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return [""];
      const wrapped = [];
      let current = words[0];

      for (let i = 1; i < words.length; i++) {
        const test = current + " " + words[i];
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          wrapped.push(current);
          current = words[i];
        }
      }
      wrapped.push(current);
      return wrapped;
    }

    /* =========================================================================
       CUSTOM BACKGROUND VIDEO / IMAGE & BRAND LOGO
       ========================================================================= */
    _drawBackgroundVideo(ctx, w, h) {
      if (!this.hasActiveVideo()) return false;
      const vw = this.bgVideo.videoWidth;
      const vh = this.bgVideo.videoHeight;
      const scale = Math.max(w / vw, h / vh);
      const drawW = vw * scale;
      const drawH = vh * scale;
      const drawX = (w - drawW) * 0.5;
      const drawY = (h - drawH) * 0.5;

      ctx.save();
      ctx.drawImage(this.bgVideo, drawX, drawY, drawW, drawH);
      if (this.videoDimmer > 0.001) {
        ctx.fillStyle = `rgba(0, 0, 0, ${this.videoDimmer})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      return true;
    }

    _drawCustomBackground(ctx, w, h, bass, pulse, scrimColor) {
      if (this._drawBackgroundVideo(ctx, w, h)) return true;
      if (!this.bgImage || !this.bgImage.width || !this.bgImage.height) return false;
      const zoom = 1.0 + Math.min(0.06, (bass * 0.045 + pulse * 0.03));
      const scale = Math.max(w / this.bgImage.width, h / this.bgImage.height) * zoom;
      const drawW = this.bgImage.width * scale;
      const drawH = this.bgImage.height * scale;
      const drawX = (w - drawW) * 0.5;
      const drawY = (h - drawH) * 0.5;

      ctx.save();
      ctx.drawImage(this.bgImage, drawX, drawY, drawW, drawH);
      ctx.fillStyle = scrimColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return true;
    }

    _drawBrandLogo(ctx, w, h) {
      if (!this.logoImage || !this.logoImage.width || !this.logoImage.height) return;
      const pad = Math.min(w, h) * 0.05;
      const maxDim = Math.min(w, h) * 0.14;
      const ratio = Math.min(maxDim / this.logoImage.width, maxDim / this.logoImage.height);
      const drawW = this.logoImage.width * ratio;
      const drawH = this.logoImage.height * ratio;

      let x = pad;
      let y = pad;
      if (this.logoPosition === "bottom-right") {
        x = w - pad - drawW;
        y = h - pad - drawH - Math.min(w, h) * 0.035;
      }

      ctx.save();
      ctx.globalAlpha = this.logoOpacity;
      ctx.drawImage(this.logoImage, x, y, drawW, drawH);
      ctx.restore();
    }

    /* =========================================================================
       SWITCHABLE AUDIO VISUALIZER LAYER (4 Styles)
       ========================================================================= */
    _drawVisualizerLayer(ctx, w, h, opts) {
      if (this.visualizerStyle === "clean") return;

      const { cx, cy, primary, secondary, bass, mid, treble, pulse, freqBins, waveform, isSquare } = opts;

      if (this.visualizerStyle === "ring") {
        const baseR = Math.min(w, h) * (0.25 + bass * 0.075 + pulse * 0.05);
        const spokeCount = 48;

        ctx.save();
        // Outer reactive ring
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= spokeCount; i++) {
          const idx = i % spokeCount;
          const angle = (idx / spokeCount) * Math.PI * 2 - Math.PI / 2;
          let amp = pulse * 0.5;
          if (freqBins && freqBins.length) {
            const bin = Math.min(freqBins.length - 1, Math.floor((idx / spokeCount) * 90));
            amp = Math.max(amp, freqBins[bin] / 255);
          } else {
            amp = Math.max(amp, 0.08 + Math.sin(this.time * 4 + idx * 0.4) * 0.05);
          }
          const r = baseR + amp * Math.min(w, h) * 0.075;
          const px = cx + Math.cos(angle) * r;
          const py = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // Inner pulse ring
        ctx.strokeStyle = secondary;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * (0.86 + mid * 0.06), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (this.visualizerStyle === "bars") {
        // Clean symmetrical EQ bars along bottom edge
        const halfCount = 22;
        const barAreaW = w * 0.78;
        const stepW = barAreaW / (halfCount * 2);
        const barW = Math.max(3, stepW * 0.62);
        const maxBarH = h * 0.14;
        const baseY = h - Math.min(w, h) * 0.085;

        ctx.save();
        for (let i = 0; i < halfCount; i++) {
          let level = 0.06;
          if (freqBins && (bass > 0.02 || mid > 0.02 || treble > 0.02)) {
            const bin = Math.min(freqBins.length - 1, Math.floor((i / halfCount) * 85));
            level = Math.max(level, freqBins[bin] / 255);
          } else if (pulse > 0.03) {
            const bell = 1 - i / halfCount;
            level = Math.max(level, pulse * (0.28 + bell * 0.72));
          }
          const barH = Math.max(4, level * maxBarH);
          const offset = (i + 0.5) * stepW;
          ctx.fillStyle = i % 2 === 0 ? primary : secondary;
          ctx.fillRect(cx + offset - barW * 0.5, baseY - barH, barW, barH);
          ctx.fillRect(cx - offset - barW * 0.5, baseY - barH, barW, barH);
        }
        ctx.restore();
      } else if (this.visualizerStyle === "particles") {
        ctx.save();
        for (const p of this.particles) {
          ctx.fillStyle = p.phase > Math.PI ? primary : secondary;
          const sz = p.size * (1.0 + treble * 1.4 + pulse * 0.7);
          if (isSquare) {
            ctx.fillRect(p.x * w, p.y * h, sz * 1.35, sz * 1.35);
          } else {
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, sz, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (const b of this.bursts) {
          ctx.strokeStyle = primary;
          ctx.globalAlpha = Math.max(0, b.alpha * 0.55);
          ctx.lineWidth = 2;
          this._drawPolygon(ctx, cx, cy, b.radius, isSquare ? 4 : 24, b.rotation);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Subtle reactive perimeter waveform (active for ring/bars/particles, hidden for clean)
      this._drawWaveformBorder(ctx, w, h, waveform, primary, 1.8, 4 + bass * 18);
    }

    /* =========================================================================
       SHARED 4-MODE KINETIC TEXT RENDERER
       ========================================================================= */
    _drawAnimatedPhrase(ctx, opts) {
      const {
        text,
        cx,
        cy,
        maxW,
        baseFontSize,
        fontFamily,
        fontWeight,
        align = "center",
        slant = 0,
        fillColor,
        altColor = fillColor,
        shadowColor = null,
        shadowBlur = 0,
        hardShadowColor = null,
        chromaticSplit = false,
        bass = 0,
        pulse = 0
      } = opts;

      const hookActive =
        this.hookOpenerEnabled &&
        !this.liveSpeechPhrase &&
        this.lineIndex === 0 &&
        this.phraseElapsed < 1.5;

      // Continuous Z-axis drift (0.95x -> 1.05x while line is on screen)
      const zDrift = 0.95 + Math.min(1, this.phraseElapsed / 4.0) * 0.1;
      const hookScale = hookActive ? 1.2 : 1.0;

      let effectiveFont = baseFontSize;
      let shakeX = 0;
      let shakeY = 0;

      if (this.textMotion === "slam") {
        effectiveFont = Math.round(baseFontSize * this.slamSpring);
        if (this.shakeMag > 0.4) {
          shakeX = (Math.random() - 0.5) * this.shakeMag;
          shakeY = (Math.random() - 0.5) * this.shakeMag;
        }
      } else {
        effectiveFont = Math.round(baseFontSize * (1 + (this.slamSpring - 1) * 0.42));
      }

      ctx.save();
      ctx.translate(cx + shakeX, cy + shakeY);
      ctx.scale(zDrift * hookScale, zDrift * hookScale);
      if (slant !== 0) {
        ctx.transform(1, 0, slant, 1, 0, 0);
      }

      ctx.font = `${fontWeight} ${effectiveFont}px ${fontFamily}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";

      const wrapWidth = hookActive ? maxW * 0.84 : maxW;
      const lines = this._wrapLines(ctx, text, wrapWidth);
      const lineH = effectiveFont * 1.16;
      const startY = -((lines.length - 1) * lineH) / 2;

      // Hook Opener 1.5s bold accent flash
      const hookFlash = hookActive ? Math.max(0, 1 - this.phraseElapsed / 1.5) : 0;
      const hookAccent =
        this.mood === "editorial" ? "#D9381E" : this.mood === "kinetic" ? "#FF1E42" : "#00F0FF";

      // Typewriter character budget
      const fullJoined = lines.join("\n");
      const typeDuration = 0.36;
      const typeProgress = Math.min(1, this.phraseElapsed / typeDuration);
      const charBudget = Math.max(1, Math.ceil(fullJoined.length * typeProgress));

      // Split reveal clip height
      const splitDuration = 0.32;
      const splitProgress =
        this.textMotion === "split" ? Math.min(1, this.phraseElapsed / splitDuration) : 1;
      const easedSplit = 1 - Math.pow(1 - splitProgress, 3);

      if (this.textMotion === "split" && easedSplit < 1) {
        const totalBlockH = lines.length * lineH + effectiveFont * 0.45;
        const halfH = (totalBlockH * 0.5) * easedSplit;
        ctx.beginPath();
        ctx.rect(-maxW, -halfH, maxW * 2, halfH * 2);
        ctx.clip();
      }

      let consumedChars = 0;
      let globalWordIdx = 0;

      lines.forEach((line, idx) => {
        const y = startY + idx * lineH;
        let lineToDraw = line;

        if (this.textMotion === "typewriter") {
          const remaining = Math.max(0, charBudget - consumedChars);
          lineToDraw = line.slice(0, remaining);
          consumedChars += line.length + 1;
          if (!lineToDraw) return;
        }

        let primaryFill = idx % 2 === 0 ? fillColor : altColor;
        if (hookActive && hookFlash > 0.28) {
          primaryFill = idx % 2 === 0 ? hookAccent : fillColor;
        }

        // Word-by-word rendering for Wave Bounce OR Karaoke Highlight Mode
        if (this.textMotion === "wave" || this.displayMode === "karaoke") {
          const words = lineToDraw.split(" ").filter(Boolean);
          if (!words.length) return;
          const widths = words.map((wrd) => ctx.measureText(wrd).width);
          const spaceW = ctx.measureText(" ").width;
          const totalLineW =
            widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);

          let cursorX =
            align === "center" ? -totalLineW * 0.5 : align === "right" ? -totalLineW : 0;

          ctx.save();
          ctx.textAlign = "left";
          words.forEach((wrd, wIdx) => {
            const isWave = this.textMotion === "wave";
            const amp = isWave
              ? Math.max(6, effectiveFont * 0.14) * (0.7 + bass * 0.9 + pulse * 0.5)
              : 0;
            const wy = y + (isWave ? Math.sin(this.time * 7.5 - globalWordIdx * 0.75) * amp : 0);

            const isKaraokeActive =
              this.displayMode === "karaoke" && globalWordIdx === this.karaokeWordIndex;

            if (isKaraokeActive) {
              const padX = effectiveFont * 0.22;
              const padY = effectiveFont * 0.56;
              const pillColor =
                this.mood === "editorial"
                  ? "#D9381E"
                  : this.mood === "kinetic"
                  ? "#FF1E42"
                  : "#00F0FF";
              const activeTextColor =
                this.mood === "cyberpunk" ? "#05070E" : this.mood === "kinetic" ? "#FFE600" : "#F4EFE6";

              ctx.save();
              ctx.fillStyle = pillColor;
              ctx.shadowColor = pillColor;
              ctx.shadowBlur = this.mood === "editorial" ? 8 : 22;
              this._roundRect(
                ctx,
                cursorX - padX,
                wy - padY,
                widths[wIdx] + padX * 2,
                padY * 2,
                effectiveFont * 0.2
              );
              ctx.fill();
              ctx.restore();

              this._strokeAndFillText(ctx, wrd, cursorX, wy, {
                fill: activeTextColor,
                shadowColor: null,
                shadowBlur: 0,
                hardShadowColor: null,
                chromaticSplit: false,
                glitchShift: 0
              });
            } else {
              ctx.save();
              if (this.displayMode === "karaoke") {
                ctx.globalAlpha = 0.52;
              }
              this._strokeAndFillText(ctx, wrd, cursorX, wy, {
                fill: primaryFill,
                shadowColor: hookActive ? hookAccent : shadowColor,
                shadowBlur: hookActive ? Math.max(shadowBlur, 22) : shadowBlur,
                hardShadowColor,
                chromaticSplit,
                outlineWidth: Math.round(effectiveFont * 0.08),
                glitchShift: (this.glitchAmount * 12 + bass * 6) * (wIdx % 2 === 0 ? 1 : -1)
              });
              ctx.restore();
            }

            cursorX += widths[wIdx] + spaceW;
            globalWordIdx++;
          });
          ctx.restore();
          return;
        }

        // Standard line draw (Slam, Typewriter, Split)
        let extraShift = 0;
        if (this.textMotion === "typewriter" && typeProgress < 1) {
          extraShift = (1 - typeProgress) * 14 * (idx % 2 === 0 ? 1 : -1);
        }

        const glitchShift =
          (chromaticSplit || (this.textMotion === "typewriter" && typeProgress < 1))
            ? (this.glitchAmount * 14 + bass * 7 + Math.abs(extraShift)) *
              (Math.random() > 0.5 ? 1 : -1)
            : 0;

        this._strokeAndFillText(ctx, lineToDraw, 0, y, {
          fill: primaryFill,
          shadowColor: hookActive ? hookAccent : shadowColor,
          shadowBlur: hookActive ? Math.max(shadowBlur, 26) : shadowBlur,
          hardShadowColor,
          chromaticSplit: chromaticSplit || (this.textMotion === "typewriter" && typeProgress < 1),
          outlineWidth: Math.round(effectiveFont * 0.08),
          glitchShift
        });
      });

      // Crisp horizontal split line while Split Reveal opens
      if (this.textMotion === "split" && easedSplit > 0.02 && easedSplit < 0.98) {
        const totalBlockH = lines.length * lineH + effectiveFont * 0.4;
        const halfH = (totalBlockH * 0.5) * easedSplit;
        ctx.strokeStyle = fillColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-maxW * 0.45, -halfH);
        ctx.lineTo(maxW * 0.45, -halfH);
        ctx.moveTo(-maxW * 0.45, halfH);
        ctx.lineTo(maxW * 0.45, halfH);
        ctx.stroke();
      }

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    _strokeAndFillText(ctx, text, x, y, style) {
      const videoReadability = this.hasActiveVideo();

      if (style.hardShadowColor && !videoReadability) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = style.hardShadowColor;
        ctx.fillText(text, x + 7, y + 7);
      }

      if (style.chromaticSplit && Math.abs(style.glitchShift) > 1.5 && !(videoReadability && this.pureVideoMode)) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 0, 170, 0.82)";
        ctx.fillText(text, x - style.glitchShift, y + 1.5);
        ctx.fillStyle = "rgba(0, 240, 255, 0.82)";
        ctx.fillText(text, x + style.glitchShift, y - 1.5);
      }

      if (videoReadability) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 3;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.82)";
        ctx.lineWidth = Math.max(3, (style.outlineWidth || 4));
        ctx.lineJoin = "round";
        ctx.strokeText(text, x, y);
        ctx.restore();
      }

      if (style.shadowColor) {
        ctx.shadowColor = style.shadowColor;
        ctx.shadowBlur = style.shadowBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = videoReadability ? 3 : 0;
      } else if (videoReadability) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 3;
      } else {
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      ctx.fillStyle = style.fill;
      ctx.fillText(text, x, y);
    }

    _drawWaveformBorder(ctx, w, h, waveform, color, thickness, amplitude) {
      const pad = Math.min(w, h) * 0.035;
      const x0 = pad;
      const y0 = pad;
      const bw = w - pad * 2;
      const bh = h - pad * 2;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.beginPath();

      const steps = 64;
      const sampleLen = waveform ? waveform.length : 0;
      const getDisp = (idx) => {
        if (!sampleLen) return Math.sin(this.time * 4 + idx * 0.35) * amplitude * 0.25;
        const sample = (waveform[(idx * 7) % sampleLen] - 128) / 128;
        return sample * amplitude;
      };

      for (let i = 0; i <= steps; i++) {
        const x = x0 + (i / steps) * bw;
        const y = y0 + getDisp(i);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = 1; i <= steps; i++) {
        ctx.lineTo(x0 + bw + getDisp(i + steps), y0 + (i / steps) * bh);
      }
      for (let i = 1; i <= steps; i++) {
        ctx.lineTo(x0 + bw - (i / steps) * bw, y0 + bh + getDisp(i + steps * 2));
      }
      for (let i = 1; i <= steps; i++) {
        ctx.lineTo(x0 + getDisp(i + steps * 3), y0 + bh - (i / steps) * bh);
      }

      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    _drawPolygon(ctx, cx, cy, radius, sides, rotation) {
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const angle = rotation + (i / sides) * Math.PI * 2;
        const px = cx + Math.cos(angle) * radius;
        const py = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    /* =========================================================================
       REELS & SHORTS SAFE-ZONE GUIDE OVERLAY (NEVER EXPORTED)
       ========================================================================= */
    _drawSafeZonesOverlay(ctx, w, h) {
      ctx.save();

      // Top & bottom unsafe overlays (Reels/Shorts top bar + bottom caption area)
      const topUnsafeH = h * 0.12;
      const bottomUnsafeY = h * 0.75;
      const rightRailX = w * 0.84;

      ctx.fillStyle = "rgba(239, 68, 68, 0.11)";
      ctx.fillRect(0, 0, w, topUnsafeH);
      ctx.fillRect(0, bottomUnsafeY, w, h - bottomUnsafeY);
      ctx.fillRect(rightRailX, topUnsafeH, w - rightRailX, bottomUnsafeY - topUnsafeH);

      // Dashed Safe Content Frame
      ctx.strokeStyle = "rgba(34, 211, 238, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(w * 0.05, topUnsafeH, rightRailX - w * 0.05, bottomUnsafeY - topUnsafeH);
      ctx.setLineDash([]);

      // Mock platform icons along right rail (Like, Comment, Share, Audio)
      const iconX = w * 0.92;
      const iconYs = [h * 0.46, h * 0.54, h * 0.62, h * 0.70];
      const labels = ["LIKE", "MSG", "SHARE", "AUDIO"];
      ctx.font = `700 ${Math.round(w * 0.017)}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center";

      iconYs.forEach((iy, idx) => {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
        ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(iconX, iy, w * 0.032, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
        ctx.fillText(labels[idx], iconX, iy + w * 0.055);
      });

      // Mock bottom caption lines
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.fillRect(w * 0.06, h * 0.80, w * 0.46, h * 0.016);
      ctx.fillRect(w * 0.06, h * 0.83, w * 0.62, h * 0.013);
      ctx.fillRect(w * 0.06, h * 0.86, w * 0.38, h * 0.013);

      // Top Safe-Zone Label Badge
      ctx.fillStyle = "rgba(9, 10, 15, 0.78)";
      ctx.fillRect(w * 0.06, topUnsafeH - 26, w * 0.54, 22);
      ctx.fillStyle = "#22d3ee";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("REELS / SHORTS SAFE ZONE (NO EXPORT)", w * 0.075, topUnsafeH - 15);

      ctx.restore();
    }

    /* =========================================================================
       PURE VIDEO MODE (Video + Kinetic Typography Only)
       ========================================================================= */
    _renderPureVideo(ctx, w, h, bass, pulse) {
      this._drawBackgroundVideo(ctx, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const isEditorial = this.mood === "editorial";
      const isKinetic = this.mood === "kinetic";

      this._drawAnimatedPhrase(ctx, {
        text: isEditorial ? this.getCurrentPhrase() : this.getCurrentPhrase().toUpperCase(),
        cx,
        cy,
        maxW: w * 0.84,
        baseFontSize: Math.round(Math.min(w, h) * 0.098),
        fontFamily: isEditorial
          ? '"Georgia", "Times New Roman", serif'
          : isKinetic
          ? '"Impact", "Arial Black", "Inter", sans-serif'
          : '"Inter", "Segoe UI", system-ui, sans-serif',
        fontWeight: isEditorial ? "700" : "900",
        slant: isKinetic ? -0.1 : 0,
        fillColor: "#FFFFFF",
        altColor: isKinetic ? "#FFE600" : "#FFFFFF",
        shadowColor: "rgba(0, 0, 0, 0.88)",
        shadowBlur: 18 + pulse * 6,
        chromaticSplit: false,
        bass,
        pulse
      });
    }

    /* =========================================================================
       MOOD 1: CYBERPUNK NEON
       ========================================================================= */
    _renderCyberpunk(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins) {
      const hasCustomBg = this._drawCustomBackground(ctx, w, h, bass, pulse, "rgba(5, 7, 15, 0.54)");

      if (!hasCustomBg) {
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        bgGrad.addColorStop(0, "rgba(22, 16, 48, 0.96)");
        bgGrad.addColorStop(0.55, "#080914");
        bgGrad.addColorStop(1, "#030408");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Ambient cyan & magenta glows
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const glowR = Math.min(w, h) * (0.38 + bass * 0.28);
        const g1 = ctx.createRadialGradient(w * 0.25, h * 0.3, 0, w * 0.25, h * 0.3, glowR);
        g1.addColorStop(0, `rgba(0, 240, 255, ${0.14 + pulse * 0.16})`);
        g1.addColorStop(1, "rgba(0, 240, 255, 0)");
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, w, h);

        const g2 = ctx.createRadialGradient(w * 0.75, h * 0.65, 0, w * 0.75, h * 0.65, glowR);
        g2.addColorStop(0, `rgba(255, 0, 170, ${0.14 + mid * 0.18})`);
        g2.addColorStop(1, "rgba(255, 0, 170, 0)");
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Reactive 3D perspective grid (bottom 36%)
      if (this.visualizerStyle !== "clean") {
        const horizonY = h * 0.64;
        ctx.save();
        ctx.strokeStyle = `rgba(0, 240, 255, ${0.2 + bass * 0.35})`;
        ctx.lineWidth = 1.2;

        const numVerticals = 14;
        for (let i = -numVerticals; i <= numVerticals; i++) {
          const spread = i / numVerticals;
          ctx.beginPath();
          ctx.moveTo(w * 0.5 + spread * w * 0.08, horizonY);
          ctx.lineTo(w * 0.5 + spread * w * 1.35, h);
          ctx.stroke();
        }

        const scrollOffset = (this.time * 0.9) % 1;
        for (let r = 0; r < 10; r++) {
          const progress = Math.pow((r + scrollOffset) / 10, 1.85);
          const y = horizonY + progress * (h - horizonY);
          ctx.strokeStyle = `rgba(255, 0, 170, ${0.12 + progress * (0.25 + bass * 0.35)})`;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        ctx.restore();
      }

      const cx = w * 0.5;
      const cy = h * 0.46;

      this._drawVisualizerLayer(ctx, w, h, {
        cx,
        cy,
        primary: `rgba(0, 240, 255, ${0.55 + pulse * 0.45})`,
        secondary: `rgba(255, 0, 170, ${0.5 + mid * 0.45})`,
        bass,
        mid,
        treble,
        pulse,
        freqBins,
        waveform,
        isSquare: false
      });

      // Kinetic Typography
      this._drawAnimatedPhrase(ctx, {
        text: this.getCurrentPhrase().toUpperCase(),
        cx,
        cy,
        maxW: w * 0.82,
        baseFontSize: Math.round(Math.min(w, h) * 0.095),
        fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif',
        fontWeight: "900",
        fillColor: "#ffffff",
        altColor: "#ffffff",
        shadowColor: "#00f0ff",
        shadowBlur: 18 + pulse * 18,
        chromaticSplit: true,
        bass,
        pulse
      });

      this._drawSlideBadge(ctx, w, h, "#00f0ff", "rgba(0, 240, 255, 0.68)", "CYBERPUNK // LIVE SYNC");

      // Subtle CRT scanlines
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1.4);
      }
      ctx.restore();
    }

    /* =========================================================================
       MOOD 2: MINIMALIST EDITORIAL
       ========================================================================= */
    _renderEditorial(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins) {
      const hasCustomBg = this._drawCustomBackground(ctx, w, h, bass, pulse, "rgba(244, 239, 230, 0.72)");
      if (!hasCustomBg) {
        ctx.fillStyle = "#F4EFE6";
        ctx.fillRect(0, 0, w, h);
      }

      // Architectural Swiss grid
      const pad = Math.min(w, h) * 0.065;
      ctx.save();
      ctx.strokeStyle = "rgba(20, 20, 20, 0.12)";
      ctx.lineWidth = 1;
      for (let c = 0; c <= 4; c++) {
        const x = pad + (c / 4) * (w - pad * 2);
        ctx.beginPath();
        ctx.moveTo(x, pad);
        ctx.lineTo(x, h - pad);
        ctx.stroke();
      }
      for (let r = 0; r <= 4; r++) {
        const y = pad + (r / 4) * (h - pad * 2);
        ctx.beginPath();
        ctx.moveTo(pad, y);
        ctx.lineTo(w - pad, y);
        ctx.stroke();
      }
      ctx.restore();

      const cx = w * 0.5;
      const cy = h * 0.48;

      this._drawVisualizerLayer(ctx, w, h, {
        cx,
        cy,
        primary: "rgba(20, 20, 20, 0.65)",
        secondary: `rgba(217, 56, 30, ${0.42 + pulse * 0.4})`,
        bass,
        mid,
        treble,
        pulse,
        freqBins,
        waveform,
        isSquare: false
      });

      // Swiss-grid anchor shift on beats
      let align = "center";
      let anchorX = w * 0.5;
      let anchorY = h * 0.48;

      if (this.layoutVariant === 1) {
        align = "left";
        anchorX = pad * 1.45;
        anchorY = h * 0.39;
      } else if (this.layoutVariant === 2) {
        align = "right";
        anchorX = w - pad * 1.45;
        anchorY = h * 0.52;
      } else if (this.layoutVariant === 3) {
        align = "left";
        anchorX = pad * 1.45;
        anchorY = h * 0.60;
      }

      const maxW = w - pad * 3;
      const baseFont = Math.round(Math.min(w, h) * 0.084);

      // Issue tag above text
      ctx.save();
      ctx.font = `600 ${Math.round(Math.min(w, h) * 0.022)}px "Inter", "Segoe UI", sans-serif`;
      ctx.fillStyle = "#D9381E";
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(`ISSUE NO. 0${this.lineIndex + 1}  —  SWISS MOTION`, anchorX, anchorY - baseFont * 1.35);
      ctx.restore();

      this._drawAnimatedPhrase(ctx, {
        text: this.getCurrentPhrase(),
        cx: anchorX,
        cy: anchorY,
        maxW,
        baseFontSize: baseFont,
        fontFamily: '"Georgia", "Times New Roman", serif',
        fontWeight: "700",
        align,
        fillColor: "#111111",
        altColor: "#D9381E",
        bass,
        pulse
      });

      // Subtle film grain
      if (!this.grainPattern) {
        this.grainPattern = ctx.createPattern(this.grainPatternCanvas, "repeat");
      }
      if (this.grainPattern) {
        ctx.save();
        ctx.fillStyle = this.grainPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      this._drawSlideBadge(ctx, w, h, "#141414", "rgba(20, 20, 20, 0.58)", "EDITORIAL // SWISS GRID");
    }

    /* =========================================================================
       MOOD 3: HIGH-ENERGY KINETIC
       ========================================================================= */
    _renderKinetic(ctx, w, h, bass, mid, treble, pulse, waveform, freqBins) {
      const inverted = this.kineticPaletteInvert && pulse > 0.45;
      const bg = inverted ? "#FFE600" : "#09090B";
      const primary = inverted ? "#09090B" : "#FFE600";
      const accent = "#FF1E42";

      const hasCustomBg = this._drawCustomBackground(ctx, w, h, bass, pulse, "rgba(9, 9, 11, 0.56)");
      if (!hasCustomBg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      // Pulsing diagonal stripes
      if (this.visualizerStyle !== "clean") {
        ctx.save();
        const stripeW = 28;
        const offset = (this.time * 130) % (stripeW * 2);
        ctx.strokeStyle = inverted ? "rgba(9, 9, 11, 0.08)" : "rgba(255, 230, 0, 0.07)";
        ctx.lineWidth = stripeW * (0.45 + bass * 0.35);
        for (let x = -h; x < w + h; x += stripeW * 2) {
          ctx.beginPath();
          ctx.moveTo(x + offset, 0);
          ctx.lineTo(x + offset - h * 0.55, h);
          ctx.stroke();
        }
        ctx.restore();
      }

      const barH = Math.min(w, h) * (0.02 + pulse * 0.012);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      const cx = w * 0.5;
      const cy = h * 0.48;

      this._drawVisualizerLayer(ctx, w, h, {
        cx,
        cy,
        primary,
        secondary: accent,
        bass,
        mid,
        treble,
        pulse,
        freqBins,
        waveform,
        isSquare: true
      });

      const slant = this.layoutVariant % 2 === 0 ? -0.14 : 0.1;

      this._drawAnimatedPhrase(ctx, {
        text: this.getCurrentPhrase().toUpperCase(),
        cx,
        cy,
        maxW: w * 0.84,
        baseFontSize: Math.round(Math.min(w, h) * 0.108),
        fontFamily: '"Impact", "Arial Black", "Inter", sans-serif',
        fontWeight: "900",
        slant,
        fillColor: primary,
        altColor: "#FFFFFF",
        hardShadowColor: inverted ? accent : "#000000",
        bass,
        pulse
      });

      this._drawSlideBadge(
        ctx,
        w,
        h,
        primary,
        inverted ? "rgba(9,9,11,0.75)" : "rgba(255,255,255,0.78)",
        "KINETIC // HIGH ENERGY"
      );
    }

    _drawSlideBadge(ctx, w, h, accentColor, textColor, moodTag) {
      const pad = Math.min(w, h) * 0.065;
      const fontSize = Math.round(Math.min(w, h) * 0.02);
      ctx.save();
      ctx.font = `700 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
      ctx.fillStyle = textColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(moodTag, pad, h - pad * 0.72);

      const counter = `${String(this.lineIndex + 1).padStart(2, "0")} / ${String(this.lines.length).padStart(2, "0")}`;
      ctx.textAlign = "right";
      ctx.fillStyle = accentColor;
      ctx.fillText(counter, w - pad, h - pad * 0.72);
      ctx.restore();
    }
  }

  global.VibeSyncCanvasRenderer = KineticCanvasRenderer;
  global.VibeSyncAspectConfig = ASPECT_CONFIG;
})(window);
