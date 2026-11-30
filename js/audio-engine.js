(function (global) {
  "use strict";

  const DEMO_BEATS = {
    synthwave: {
      id: "synthwave",
      name: "Cyber Synthwave",
      shortName: "Synthwave",
      bpm: 118,
      suggestedMood: "cyberpunk",
      desc: "4-on-floor kick, gated snare & 16th-note saw arp"
    },
    lofi: {
      id: "lofi",
      name: "Lo-Fi Chill",
      shortName: "Lo-Fi",
      bpm: 85,
      suggestedMood: "editorial",
      desc: "Swung boom-bap, warm e-piano chords & vinyl crackle"
    },
    trap: {
      id: "trap",
      name: "Trap / Phonk",
      shortName: "Trap / Phonk",
      bpm: 140,
      suggestedMood: "kinetic",
      desc: "Booming 808 pitch drops, sharp claps & hi-hat rolls"
    },
    house: {
      id: "house",
      name: "Club House",
      shortName: "Club House",
      bpm: 126,
      suggestedMood: "cyberpunk",
      desc: "Driving kick, off-beat open hats & syncopated stabs"
    },
    afrobeat: {
      id: "afrobeat",
      name: "Desi / Afrobeat",
      shortName: "Afrobeat",
      bpm: 105,
      suggestedMood: "kinetic",
      desc: "Syncopated rimshots, warm log-drum bass & shakers"
    }
  };

  class AudioEngine {
    constructor(callbacks = {}) {
      this.onStatusChange = callbacks.onStatusChange || (() => {});
      this.onBeat = callbacks.onBeat || (() => {});
      this.onFileTimeUpdate = callbacks.onFileTimeUpdate || (() => {});
      this.onBassDropStart = callbacks.onBassDropStart || (() => {});
      this.onBassDropImpact = callbacks.onBassDropImpact || (() => {});

      this.ctx = null;
      this.analyser = null;
      this.masterGain = null;
      this.recordDest = null;

      this.freqData = null;
      this.timeData = null;

      this.mode = "idle"; // 'idle' | 'mic' | 'file' | 'demo'
      this.isPlaying = false;

      // Sensitivity (0.15 - 1.0), noise gate (0.0 - 1.0), & speed multiplier
      this.sensitivity = 0.65;
      this.noiseGate = 0.2;
      this.speed = 1.0;

      // Manual tap beat state
      this.manualPulse = 0;
      this.lastManualTapMs = 0;

      // Mic state
      this.micStream = null;
      this.micSource = null;

      // File player state
      this.audioEl = null;
      this.fileSource = null;
      this.fileObjectUrl = null;
      this.fileName = "";

      // Demo beat synthesizer state
      this.demoBeatId = "synthwave";
      this.demoBpm = DEMO_BEATS.synthwave.bpm;
      this.demoTimer = null;
      this.demoStep = 0;
      this.nextNoteTime = 0;
      this.noiseBuffer = null;
      this.crackleBuffer = null;
      this.crackleNode = null;
      this.crackleGain = null;
      this.saturationCurve = null;
      this.dropTimers = [];

      // Beat detection & BPM estimation
      this.bassHistory = [];
      this.lastBeatTime = 0;
      this.beatCooldownMs = 210;
      this.beatIntervals = [];
      this.estimatedBpm = this.demoBpm;
      this.beatPulse = 0;

      // Current telemetry
      this.metrics = {
        bass: 0,
        mid: 0,
        treble: 0,
        energy: 0,
        beatHit: false,
        beatPulse: 0,
        bpm: this.demoBpm,
        freqBins: null,
        waveform: null
      };
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) {
          throw new Error("Web Audio API is not supported in this browser.");
        }
        this.ctx = new AudioCtx();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.76;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.9;

        this.recordDest = this.ctx.createMediaStreamDestination();

        // masterGain (demo, uploaded audio, bass drops) -> analyser, speakers, and recorder
        this.masterGain.connect(this.analyser);
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.connect(this.recordDest);

        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeData = new Uint8Array(this.analyser.fftSize);
        this.noiseBuffer = this._createNoiseBuffer(0.75);
        this.crackleBuffer = this._createVinylCrackleBuffer(2.0);
        this.saturationCurve = this._createSaturationCurve(28);
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      return this.ctx;
    }

    _createNoiseBuffer(seconds) {
      const length = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _createVinylCrackleBuffer(seconds) {
      const length = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // Soft hiss + sparse micro-pops for authentic vinyl warmth
        const hiss = (Math.random() * 2 - 1) * 0.04;
        const pop = Math.random() < 0.0018 ? (Math.random() * 2 - 1) * 0.7 : 0;
        data[i] = hiss + pop;
      }
      return buffer;
    }

    _createSaturationCurve(amount) {
      const n = 256;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
      }
      return curve;
    }

    getRecordingAudioTrack() {
      if (!this.recordDest) return null;
      const tracks = this.recordDest.stream.getAudioTracks();
      return tracks.length ? tracks[0] : null;
    }

    stopAllSources(silent = false) {
      this._stopDemoScheduler();
      this._stopVinylCrackle();

      if (this.micSource) {
        try { this.micSource.disconnect(); } catch (_) {}
        this.micSource = null;
      }
      if (this.micStream) {
        this.micStream.getTracks().forEach((t) => t.stop());
        this.micStream = null;
      }

      if (this.audioEl && !this.audioEl.paused) {
        this.audioEl.pause();
      }

      this.isPlaying = false;
      if (!silent) {
        this.mode = "idle";
        this.onStatusChange({ mode: "idle", status: "Idle", state: "idle", message: "", beatId: this.demoBeatId });
      }
    }

    async toggleMic() {
      if (this.mode === "mic" && this.isPlaying) {
        this.stopAllSources();
        return false;
      }

      this.stopAllSources(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = "Microphone API unavailable (requires HTTPS or localhost).";
        this.mode = "idle";
        this.onStatusChange({ mode: "idle", status: "Mic Unavailable", state: "error", message: msg });
        return false;
      }

      try {
        this.ensureContext();
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: true
            }
          });
        } catch (_) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        this.micStream = stream;
        this.micSource = this.ctx.createMediaStreamSource(stream);
        // Connect mic ONLY to analyser (never to speakers to prevent feedback)
        this.micSource.connect(this.analyser);

        this.mode = "mic";
        this.isPlaying = true;
        this.onStatusChange({ mode: "mic", status: "Mic Live", state: "live", message: "" });
        return true;
      } catch (err) {
        let friendly = "Microphone access denied. Check browser permissions.";
        if (err && err.name === "NotFoundError") {
          friendly = "No microphone device detected.";
        } else if (err && err.name === "NotReadableError") {
          friendly = "Microphone is busy in another app.";
        } else if (err && err.message) {
          friendly = `Mic error: ${err.message}`;
        }
        this.mode = "idle";
        this.isPlaying = false;
        this.onStatusChange({ mode: "idle", status: "Mic Denied", state: "error", message: friendly });
        return false;
      }
    }

    loadAudioFile(file) {
      if (!file) return;
      this.stopAllSources(true);
      this.ensureContext();

      if (this.fileObjectUrl) {
        URL.revokeObjectURL(this.fileObjectUrl);
      }
      this.fileObjectUrl = URL.createObjectURL(file);
      this.fileName = file.name;

      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.crossOrigin = "anonymous";
        this.audioEl.loop = true;
        this.audioEl.addEventListener("timeupdate", () => {
          if (this.mode === "file") {
            this.onFileTimeUpdate(this.audioEl.currentTime || 0, this.audioEl.duration || 0);
          }
        });
        this.audioEl.addEventListener("ended", () => {
          if (this.mode === "file" && !this.audioEl.loop) {
            this.isPlaying = false;
            this.onStatusChange({ mode: "file", status: "Paused", state: "paused", message: "" });
          }
        });
        this.fileSource = this.ctx.createMediaElementSource(this.audioEl);
        this.fileSource.connect(this.masterGain);
      }

      this.audioEl.src = this.fileObjectUrl;
      this.mode = "file";
      this.playFile();
    }

    async playFile() {
      if (!this.audioEl) return;
      this.ensureContext();
      try {
        await this.audioEl.play();
        this.mode = "file";
        this.isPlaying = true;
        this.onStatusChange({
          mode: "file",
          status: "Playing Track",
          state: "live",
          message: "",
          fileName: this.fileName
        });
      } catch (_) {
        this.isPlaying = false;
        this.onStatusChange({
          mode: "file",
          status: "Paused",
          state: "paused",
          message: "Click play to start audio playback."
        });
      }
    }

    pauseFile() {
      if (!this.audioEl) return;
      this.audioEl.pause();
      this.isPlaying = false;
      this.onStatusChange({
        mode: "file",
        status: "Paused",
        state: "paused",
        message: "",
        fileName: this.fileName
      });
    }

    toggleFilePlayPause() {
      if (this.mode !== "file" || !this.audioEl) return;
      if (this.isPlaying) {
        this.pauseFile();
      } else {
        this.playFile();
      }
    }

    /* =========================================================================
       BUILT-IN 5-GENRE DEMO BEAT SYNTHESIZER
       ========================================================================= */
    getCurrentBeatInfo() {
      return DEMO_BEATS[this.demoBeatId] || DEMO_BEATS.synthwave;
    }

    selectDemoBeat(beatId, startPlaying = false) {
      const beat = DEMO_BEATS[beatId];
      if (!beat) return null;

      const wasPlayingDemo = this.mode === "demo" && this.isPlaying;
      this.demoBeatId = beat.id;
      this.demoBpm = beat.bpm;
      this.estimatedBpm = beat.bpm;

      if (wasPlayingDemo) {
        // Seamless transition on the same AudioContext without overlapping timers
        this.demoStep = 0;
        this.nextNoteTime = this.ctx.currentTime + 0.03;
        this._syncVinylCrackle();
        this.onStatusChange({
          mode: "demo",
          status: `${beat.shortName} (${this.demoBpm} BPM)`,
          state: "live",
          message: "",
          beatId: beat.id
        });
      } else if (startPlaying) {
        this.startDemoBeat();
      }

      return beat;
    }

    setDemoBpm(bpm) {
      const clamped = Math.round(Math.max(70, Math.min(160, bpm)));
      this.demoBpm = clamped;
      if (this.mode === "demo") {
        this.estimatedBpm = clamped;
        const beat = this.getCurrentBeatInfo();
        if (this.isPlaying) {
          this.onStatusChange({
            mode: "demo",
            status: `${beat.shortName} (${this.demoBpm} BPM)`,
            state: "live",
            message: "",
            beatId: beat.id
          });
        }
      }
    }

    startDemoBeat() {
      this.stopAllSources(true);
      this.ensureContext();

      const beat = this.getCurrentBeatInfo();
      this.mode = "demo";
      this.isPlaying = true;
      this.demoStep = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.04;
      this.estimatedBpm = this.demoBpm;

      this._syncVinylCrackle();
      this._stopDemoScheduler();
      this.demoTimer = setInterval(() => this._scheduleDemoNotes(), 25);

      this.onStatusChange({
        mode: "demo",
        status: `${beat.shortName} (${this.demoBpm} BPM)`,
        state: "live",
        message: "",
        beatId: beat.id
      });
    }

    toggleDemoBeat() {
      if (this.mode === "demo" && this.isPlaying) {
        this.stopAllSources();
        return false;
      }
      this.startDemoBeat();
      return true;
    }

    _stopDemoScheduler() {
      if (this.demoTimer) {
        clearInterval(this.demoTimer);
        this.demoTimer = null;
      }
    }

    _syncVinylCrackle() {
      this._stopVinylCrackle();
      if (this.mode === "demo" && this.isPlaying && this.demoBeatId === "lofi" && this.ctx) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.crackleBuffer;
        src.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 3200;
        filter.Q.value = 0.7;

        const gain = this.ctx.createGain();
        gain.gain.value = 0.16;

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start();

        this.crackleNode = src;
        this.crackleGain = gain;
      }
    }

    _stopVinylCrackle() {
      if (this.crackleNode) {
        try {
          this.crackleNode.stop();
          this.crackleNode.disconnect();
        } catch (_) {}
        this.crackleNode = null;
      }
      if (this.crackleGain) {
        try { this.crackleGain.disconnect(); } catch (_) {}
        this.crackleGain = null;
      }
    }

    _scheduleDemoNotes() {
      if (!this.ctx || !this.isPlaying || this.mode !== "demo") return;
      const lookahead = 0.11;
      const secondsPer16th = (60 / this.demoBpm) / 4;

      // Guard against drift or rapid BPM jumps causing burst catch-up
      if (this.nextNoteTime < this.ctx.currentTime - 0.08) {
        this.nextNoteTime = this.ctx.currentTime + 0.02;
      }

      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this._triggerDemoStep(this.demoStep, this.nextNoteTime, secondsPer16th);
        this.nextNoteTime += secondsPer16th;
        this.demoStep = (this.demoStep + 1) % 32;
      }
    }

    _triggerDemoStep(step, time, stepDur) {
      const stepInBar = step % 16;
      const bar = Math.floor(step / 16);

      switch (this.demoBeatId) {
        case "synthwave":
          this._stepSynthwave(stepInBar, bar, time, stepDur);
          break;
        case "lofi":
          this._stepLofi(stepInBar, bar, time, stepDur);
          break;
        case "trap":
          this._stepTrap(stepInBar, bar, time, stepDur);
          break;
        case "house":
          this._stepHouse(stepInBar, bar, time, stepDur);
          break;
        case "afrobeat":
          this._stepAfrobeat(stepInBar, bar, time, stepDur);
          break;
        default:
          this._stepSynthwave(stepInBar, bar, time, stepDur);
      }
    }

    // 1. Cyber Synthwave (118 BPM)
    _stepSynthwave(step, bar, time, stepDur) {
      if (step % 4 === 0) {
        this._playKick(time, 1.0, 155, 44, 0.26);
      }
      // Bright gated snare on 2 & 4
      if (step === 4 || step === 12) {
        this._playGatedSnare(time);
      }
      // Off-beat hats
      if (step % 2 === 1) {
        this._playHat(time, 0.2, 0.055, 7200);
      }
      // Driving 16th-note sawtooth arpeggiated bassline (Am -> F -> G -> Em)
      const roots = bar === 0 ? [110, 87.31] : [98.0, 82.41];
      const root = step < 8 ? roots[0] : roots[1];
      const arpMult = [1, 1.5, 2, 1.5, 1, 1.5, 2, 1.25][step % 8];
      this._playSynthwaveArp(time, root * arpMult, stepDur * 0.88);
    }

    // 2. Lo-Fi Chill (85 BPM)
    _stepLofi(step, bar, time, stepDur) {
      // Boom-bap swing on odd 16th notes
      const swing = step % 2 === 1 ? stepDur * 0.24 : 0;
      const t = time + swing;

      // Boom-bap kick pattern
      if (step === 0 || step === 7 || step === 10 || (bar === 1 && step === 15)) {
        this._playKick(t, 0.88, 118, 42, 0.28);
      }
      // Soft crisp snare on 2 & 4
      if (step === 4 || step === 12) {
        this._playSoftSnare(t);
      }
      // Swung dusty hats
      if (step % 2 === 0 || step === 11) {
        this._playHat(t, step % 4 === 0 ? 0.14 : 0.08, 0.045, 5200);
      }
      // Warm low-pass electric piano chord stabs
      if (step === 0 || step === 6 || (bar === 1 && step === 10)) {
        const chords = [
          [174.61, 220.0, 261.63, 329.63], // Fmaj7
          [164.81, 196.0, 246.94, 293.66], // Em7
          [146.83, 174.61, 220.0, 261.63], // Dm7
          [130.81, 164.81, 196.0, 246.94]  // Cmaj7
        ];
        const chordIdx = bar * 2 + (step >= 8 ? 1 : 0);
        this._playEpianoChord(t, chords[chordIdx % chords.length], stepDur * 4.5);
      }
    }

    // 3. Trap / Phonk (140 BPM)
    _stepTrap(step, bar, time, stepDur) {
      // Heavy booming 808 sub-bass with pitch drop
      const is808 =
        step === 0 ||
        step === 3 ||
        step === 6 ||
        step === 10 ||
        (bar === 1 && step === 14);
      if (is808) {
        const notes = [55.0, 55.0, 61.74, 49.0, 65.41];
        const freq = notes[(step + bar * 3) % notes.length];
        this._play808Sub(time, freq, step === 0 ? 0.52 : 0.34);
        this._playKick(time, 0.95, 130, 48, 0.14);
      }
      // Sharp clap on beat 3 (half-time step 8) + ghost snare
      if (step === 8) {
        this._playClap(time, 0.52);
      } else if (step === 15 && bar === 1) {
        this._playSoftSnare(time);
      }

      // Rapid stuttering hi-hat rolls (32nd/triplet bursts)
      if (step === 6 || step === 14) {
        for (let r = 0; r < 3; r++) {
          this._playHat(time + r * (stepDur / 3), 0.24 - r * 0.04, 0.032, 8200);
        }
      } else if (step === 11 && bar === 1) {
        for (let r = 0; r < 4; r++) {
          this._playHat(time + r * (stepDur / 4), 0.22, 0.025, 8600);
        }
      } else if (step % 2 === 0) {
        this._playHat(time, 0.19, 0.04, 7600);
      }
    }

    // 4. Club House (126 BPM)
    _stepHouse(step, bar, time, stepDur) {
      // Driving 4-on-the-floor house kick
      if (step % 4 === 0) {
        this._playKick(time, 1.0, 148, 45, 0.25);
      }
      // Crisp handclaps on 2 & 4
      if (step === 4 || step === 12) {
        this._playClap(time, 0.48);
      }
      // Off-beat open hi-hats
      if (step % 4 === 2) {
        this._playHat(time, 0.28, 0.14, 6500);
      } else if (step % 2 === 1) {
        this._playHat(time, 0.09, 0.035, 8200);
      }
      // Rhythmic syncopated house chord stabs & bass pulse
      if (step === 0 || step === 3 || step === 6 || step === 10 || (bar === 1 && step === 13)) {
        const chord = bar === 0 ? [220, 261.63, 329.63, 392.0] : [196, 246.94, 293.66, 349.23];
        this._playHouseStab(time, chord, stepDur * 1.4);
      }
      if (step % 4 === 2 || step === 0) {
        this._playSynthwaveArp(time, bar === 0 ? 55.0 : 49.0, stepDur * 0.9);
      }
    }

    // 5. Desi / Afrobeat Groove (105 BPM)
    _stepAfrobeat(step, bar, time, stepDur) {
      // Syncopated Afrobeat / Desi pulse kick
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        this._playKick(time, 0.92, 132, 48, 0.22);
      }
      // Syncopated rimshots & woodblocks (3-3-2 clave + fill)
      if (step === 3 || step === 6 || step === 10 || step === 12 || (bar === 1 && step === 15)) {
        this._playWoodblockRim(time, step === 10 ? 940 : 720);
      }
      // Crisp 16th-note shakers
      const shakerVol = step % 4 === 0 ? 0.24 : step % 2 === 0 ? 0.14 : 0.08;
      this._playShaker(time, shakerVol);

      // Deep warm log-drum bass pattern
      const logSteps = [0, 3, 6, 8, 11, 14];
      if (logSteps.includes(step)) {
        const logNotes = [73.42, 82.41, 98.0, 73.42, 110.0, 82.41];
        const idx = logSteps.indexOf(step);
        const pitch = logNotes[(idx + bar) % logNotes.length];
        this._playLogDrum(time, pitch);
      }
    }

    /* =========================================================================
       BASS DROP / HYPE FX (Shortcut: D)
       ========================================================================= */
    triggerBassDrop() {
      this.ensureContext();
      const now = this.ctx.currentTime;

      // Clear any previous drop callback timers
      this.dropTimers.forEach((id) => clearTimeout(id));
      this.dropTimers = [];

      this.onBassDropStart();

      // Phase 1 (0.00s -> 0.42s): Tension noise & pitch riser
      const riserOsc = this.ctx.createOscillator();
      const riserGain = this.ctx.createGain();
      riserOsc.type = "sawtooth";
      riserOsc.frequency.setValueAtTime(140, now);
      riserOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.4);

      const riserFilter = this.ctx.createBiquadFilter();
      riserFilter.type = "bandpass";
      riserFilter.Q.value = 3.2;
      riserFilter.frequency.setValueAtTime(220, now);
      riserFilter.frequency.exponentialRampToValueAtTime(3400, now + 0.4);

      riserGain.gain.setValueAtTime(0.02, now);
      riserGain.gain.exponentialRampToValueAtTime(0.45, now + 0.39);
      riserGain.gain.exponentialRampToValueAtTime(0.001, now + 0.43);

      riserOsc.connect(riserFilter);
      riserFilter.connect(riserGain);
      riserGain.connect(this.masterGain);
      riserOsc.start(now);
      riserOsc.stop(now + 0.44);

      // Sweeping noise whoosh
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const whooshFilter = this.ctx.createBiquadFilter();
      whooshFilter.type = "bandpass";
      whooshFilter.Q.value = 1.8;
      whooshFilter.frequency.setValueAtTime(260, now);
      whooshFilter.frequency.exponentialRampToValueAtTime(4800, now + 0.41);

      const whooshGain = this.ctx.createGain();
      whooshGain.gain.setValueAtTime(0.04, now);
      whooshGain.gain.linearRampToValueAtTime(0.55, now + 0.4);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

      whoosh.connect(whooshFilter);
      whooshFilter.connect(whooshGain);
      whooshGain.connect(this.masterGain);
      whoosh.start(now);
      whoosh.stop(now + 0.48);

      // Phase 2 (0.42s): Massive sub-bass impact + crisp transient punch
      const impactTime = now + 0.42;
      this._play808Sub(impactTime, 48.0, 0.72, 1.15);
      this._playKick(impactTime, 1.25, 180, 34, 0.34);
      this._playClap(impactTime, 0.55);

      const impactTimer = setTimeout(() => {
        this.beatPulse = 1.35;
        this.onBassDropImpact(this.metrics);
      }, 420);
      this.dropTimers.push(impactTimer);
    }

    /* =========================================================================
       SYNTHESIS PRIMITIVES
       ========================================================================= */
    _playKick(time, velocity = 1.0, startHz = 150, endHz = 42, decay = 0.28) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startHz, time);
      osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.12);

      gain.gain.setValueAtTime(0.95 * velocity, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + decay + 0.02);
    }

    _play808Sub(time, freq, duration = 0.45, boost = 0.85) {
      const osc = this.ctx.createOscillator();
      const shaper = this.ctx.createWaveShaper();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 2.1, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.07);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.72), time + duration);

      shaper.curve = this.saturationCurve;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(280, time);

      gain.gain.setValueAtTime(boost, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(shaper);
      shaper.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    }

    _playGatedSnare(time) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2200, time);
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.55, time);
      gain.gain.setValueAtTime(0.42, time + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(time);
      noise.stop(time + 0.21);

      const osc = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(230, time);
      osc.frequency.exponentialRampToValueAtTime(105, time + 0.09);
      bodyGain.gain.setValueAtTime(0.4, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

      osc.connect(bodyGain);
      bodyGain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.12);
    }

    _playSoftSnare(time) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3400, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(time);
      noise.stop(time + 0.14);

      const osc = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(195, time);
      osc.frequency.exponentialRampToValueAtTime(110, time + 0.07);
      bodyGain.gain.setValueAtTime(0.28, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      osc.connect(bodyGain);
      bodyGain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.09);
    }

    _playClap(time, volume = 0.45) {
      const delays = [0, 0.011, 0.022];
      delays.forEach((d, idx) => {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1750, time + d);
        filter.Q.value = 1.1;

        const gain = this.ctx.createGain();
        const peak = idx === delays.length - 1 ? volume : volume * 0.65;
        const tail = idx === delays.length - 1 ? 0.15 : 0.035;
        gain.gain.setValueAtTime(peak, time + d);
        gain.gain.exponentialRampToValueAtTime(0.001, time + d + tail);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        noise.start(time + d);
        noise.stop(time + d + tail + 0.01);
      });
    }

    _playHat(time, volume = 0.2, decay = 0.05, hpHz = 6800) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(hpHz, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(time);
      noise.stop(time + decay + 0.01);
    }

    _playShaker(time, volume = 0.15) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(7500, time);
      filter.Q.value = 2.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(time);
      noise.stop(time + 0.07);
    }

    _playSynthwaveArp(time, freq, duration) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);

      filter.type = "lowpass";
      filter.Q.value = 4.0;
      filter.frequency.setValueAtTime(1150, time);
      filter.frequency.exponentialRampToValueAtTime(220, time + duration);

      gain.gain.setValueAtTime(0.24, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    }

    _playEpianoChord(time, freqs, duration) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1450, time);
      filter.frequency.exponentialRampToValueAtTime(520, time + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, time);
      gain.gain.linearRampToValueAtTime(0.16, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      filter.connect(gain);
      gain.connect(this.masterGain);

      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + duration + 0.02);
      });
    }

    _playHouseStab(time, freqs, duration) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(2400, time);
      filter.frequency.exponentialRampToValueAtTime(340, time + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      filter.connect(gain);
      gain.connect(this.masterGain);

      freqs.forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + duration + 0.02);
      });
    }

    _playWoodblockRim(time, freq) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + 0.04);

      gain.gain.setValueAtTime(0.32, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.06);
    }

    _playLogDrum(time, freq) {
      const osc = this.ctx.createOscillator();
      const clickOsc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 1.65, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);

      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(freq * 3.1, time);
      clickOsc.frequency.exponentialRampToValueAtTime(freq, time + 0.025);

      const clickGain = this.ctx.createGain();
      clickGain.gain.setValueAtTime(0.24, time);
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);

      gain.gain.setValueAtTime(0.62, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

      osc.connect(gain);
      clickOsc.connect(clickGain);
      clickGain.connect(gain);
      gain.connect(this.masterGain);

      osc.start(time);
      osc.stop(time + 0.26);
      clickOsc.start(time);
      clickOsc.stop(time + 0.04);
    }

    /* =========================================================================
       CONTROLS & FFT BEAT DETECTION
       ========================================================================= */
    setSensitivity(val) {
      this.sensitivity = Math.max(0.15, Math.min(1.0, val));
    }

    setNoiseGate(val) {
      this.noiseGate = Math.max(0, Math.min(1.0, val));
    }

    setSpeed(val) {
      this.speed = Math.max(0.5, Math.min(2.0, val));
    }

    triggerManualBeat() {
      const nowMs = performance.now();
      const delta = nowMs - this.lastManualTapMs;
      this.lastManualTapMs = nowMs;

      if (delta > 280 && delta < 1500) {
        const tapBpm = 60000 / delta;
        this.beatIntervals.push(tapBpm);
        if (this.beatIntervals.length > 8) this.beatIntervals.shift();
        const meanBpm =
          this.beatIntervals.reduce((a, b) => a + b, 0) / this.beatIntervals.length;
        this.estimatedBpm = Math.round(Math.max(60, Math.min(180, meanBpm)));
      }

      this.manualPulse = 1.0;
      this.beatPulse = 1.0;
      this.metrics.bass = Math.max(this.metrics.bass, 0.9);
      this.metrics.mid = Math.max(this.metrics.mid, 0.6);
      this.metrics.treble = Math.max(this.metrics.treble, 0.48);
      this.metrics.energy = Math.max(this.metrics.energy, 0.72);
      this.metrics.beatHit = true;
      this.metrics.beatPulse = 1.0;
      if (this.mode !== "demo") {
        this.metrics.bpm = this.estimatedBpm;
      }

      this.onBeat(this.metrics);
    }

    togglePlayOrAdvance() {
      if (this.mode === "file") {
        this.toggleFilePlayPause();
        return "toggled";
      }
      if (this.mode === "demo") {
        this.toggleDemoBeat();
        return "toggled";
      }
      return "advance";
    }

    update(nowMs) {
      this.manualPulse *= 0.86;

      if (!this.analyser || (!this.isPlaying && this.beatPulse < 0.02 && this.manualPulse < 0.02)) {
        this.beatPulse = Math.max(this.beatPulse * 0.88, this.manualPulse);
        this.metrics.bass = Math.max(this.metrics.bass * 0.88, this.manualPulse * 0.88);
        this.metrics.mid = Math.max(this.metrics.mid * 0.88, this.manualPulse * 0.56);
        this.metrics.treble = Math.max(this.metrics.treble * 0.88, this.manualPulse * 0.42);
        this.metrics.energy = Math.max(this.metrics.energy * 0.88, this.manualPulse * 0.7);
        this.metrics.beatHit = false;
        this.metrics.beatPulse = this.beatPulse;
        return this.metrics;
      }

      let bass = 0;
      let mid = 0;
      let treble = 0;
      let energy = 0;
      let beatHit = false;

      if (this.analyser && this.isPlaying) {
        this.analyser.getByteFrequencyData(this.freqData);
        this.analyser.getByteTimeDomainData(this.timeData);

        const sampleRate = this.ctx.sampleRate || 48000;
        const binHz = sampleRate / this.analyser.fftSize;

        const bassEnd = Math.max(2, Math.floor(170 / binHz));
        const midEnd = Math.max(bassEnd + 2, Math.floor(2200 / binHz));
        const trebleEnd = Math.min(this.freqData.length - 1, Math.floor(12000 / binHz));

        bass = this._bandAvg(1, bassEnd);
        mid = this._bandAvg(bassEnd, midEnd);
        treble = this._bandAvg(midEnd, trebleEnd);
        energy = bass * 0.5 + mid * 0.32 + treble * 0.18;

        // Classroom Mic Noise Gate: attenuate chatter below threshold
        const gateThreshold = this.mode === "mic" ? this.noiseGate * 0.55 : 0;
        const gatedOut = this.mode === "mic" && energy < gateThreshold && bass < gateThreshold;

        if (gatedOut) {
          bass = 0;
          mid = 0;
          treble = 0;
          energy = 0;
        }

        this.bassHistory.push(bass);
        if (this.bassHistory.length > 42) {
          this.bassHistory.shift();
        }
        const avgBass =
          this.bassHistory.reduce((acc, v) => acc + v, 0) / Math.max(1, this.bassHistory.length);

        const thresholdMultiplier = 1.48 - this.sensitivity * 0.42;
        const minFloor = 0.36 - this.sensitivity * 0.18;
        const cooldown = this.beatCooldownMs / Math.max(0.7, Math.sqrt(this.speed));

        if (
          !gatedOut &&
          bass > minFloor &&
          bass > avgBass * thresholdMultiplier &&
          nowMs - this.lastBeatTime > cooldown
        ) {
          beatHit = true;
          const delta = nowMs - this.lastBeatTime;
          this.lastBeatTime = nowMs;
          this.beatPulse = 1.0;

          if (delta > 280 && delta < 1100) {
            const instantBpm = 60000 / delta;
            this.beatIntervals.push(instantBpm);
            if (this.beatIntervals.length > 8) this.beatIntervals.shift();
            const meanBpm =
              this.beatIntervals.reduce((a, b) => a + b, 0) / this.beatIntervals.length;
            this.estimatedBpm = Math.round(Math.max(70, Math.min(180, meanBpm)));
          }

          this.onBeat(this.metrics);
        } else {
          this.beatPulse *= 0.86;
        }
      } else {
        this.beatPulse *= 0.86;
      }

      // Layer manual Tap Beat pulse seamlessly on top
      if (this.manualPulse > 0.02) {
        bass = Math.max(bass, this.manualPulse * 0.88);
        mid = Math.max(mid, this.manualPulse * 0.56);
        treble = Math.max(treble, this.manualPulse * 0.42);
        energy = Math.max(energy, this.manualPulse * 0.7);
        this.beatPulse = Math.max(this.beatPulse, this.manualPulse);
      }

      this.metrics.bass = bass;
      this.metrics.mid = mid;
      this.metrics.treble = treble;
      this.metrics.energy = energy;
      this.metrics.beatHit = beatHit;
      this.metrics.beatPulse = this.beatPulse;
      this.metrics.bpm = this.mode === "demo" ? this.demoBpm : this.estimatedBpm;
      this.metrics.freqBins = this.freqData;
      this.metrics.waveform = this.timeData;

      return this.metrics;
    }

    _bandAvg(startIdx, endIdx) {
      let sum = 0;
      let count = 0;
      for (let i = startIdx; i < endIdx; i++) {
        sum += this.freqData[i];
        count++;
      }
      return count > 0 ? sum / (count * 255) : 0;
    }

    renderMiniSpectrum(canvas) {
      if (!canvas) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 260;
      const cssH = canvas.clientHeight || 44;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext("2d");
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const barCount = 32;
      const gap = 3;
      const barW = (cssW - gap * (barCount - 1)) / barCount;
      const bins = this.metrics.freqBins;
      const active = this.isPlaying || this.beatPulse > 0.05;

      for (let i = 0; i < barCount; i++) {
        let val = 0.06;
        if (bins && this.isPlaying) {
          const binIdx = Math.min(bins.length - 1, Math.floor(Math.pow(i / barCount, 1.35) * 160));
          val = Math.max(0.06, bins[binIdx] / 255);
        } else if (this.manualPulse > 0.04) {
          const bell = 1 - Math.abs((i / barCount) * 2 - 1);
          val = Math.max(0.06, this.manualPulse * (0.35 + bell * 0.65));
        }
        const barH = Math.max(3, val * (cssH - 4));
        const x = i * (barW + gap);
        const y = cssH - barH;

        if (!active) {
          ctx.fillStyle = "rgba(115, 115, 115, 0.35)";
        } else if (val > 0.78 || i > barCount * 0.78) {
          ctx.fillStyle = "rgba(255, 59, 92, 0.94)";
        } else {
          ctx.fillStyle = "rgba(198, 255, 0, 0.94)";
        }
        ctx.fillRect(x, y, barW, barH);
      }

      // Draw Noise Gate threshold line when Live Mic is active
      if (this.mode === "mic" && this.noiseGate > 0) {
        const gateY = cssH - Math.min(0.95, this.noiseGate * 0.55) * (cssH - 4);
        ctx.strokeStyle = "rgba(255, 59, 92, 0.88)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(0, gateY);
        ctx.lineTo(cssW, gateY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }
  }

  global.VibeSyncDemoBeats = DEMO_BEATS;
  global.VibeSyncAudioEngine = AudioEngine;
})(window);
