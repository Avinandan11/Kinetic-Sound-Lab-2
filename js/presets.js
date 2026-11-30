(function (global) {
  "use strict";

  const SCRIPT_PRESETS = {
    music: {
      label: "Music Hook",
      lines: [
        "FEEL THE SUB DROP",
        "LIGHTS OUT STAGE ON",
        "EVERY BEAT HITS HARDER",
        "SYNTH WAVES IN MOTION",
        "TURN THE VOLUME UP",
        "VIBESYNC LIVE TONIGHT"
      ]
    },
    startup: {
      label: "Startup Launch",
      lines: [
        "STOP EDITING BY HAND",
        "MEET YOUR AI REEL DIRECTOR",
        "AUDIO IN MOTION OUT",
        "ZERO BACKEND ZERO LAG",
        "BUILT FOR CREATORS",
        "SHIP YOUR STORY FASTER"
      ]
    },
    campus: {
      label: "Campus Fest",
      lines: [
        "PULSE FEST 2026",
        "THREE NIGHTS ONE STAGE",
        "LIVE BANDS & DJ SETS",
        "HACKATHON TO AFTERPARTY",
        "GATES OPEN 6 PM",
        "BE IN THE FRONT ROW"
      ]
    }
  };

  const MOOD_PROFILES = {
    cyberpunk: {
      name: "Cyberpunk Neon",
      vibeAdjective: "neon-drenched, futuristic, bass-reactive",
      hashtags: ["#CyberpunkVisuals", "#NeonMotion", "#SynthwaveReel", "#AudioReactive", "#KineticTypography"],
      postingTip: "Post between 7:30 PM – 9:30 PM local time. Pin a comment asking viewers which beat drop hit hardest to boost early saves and replays."
    },
    editorial: {
      name: "Minimalist Editorial",
      vibeAdjective: "high-contrast, architectural, Swiss-grid editorial",
      hashtags: ["#EditorialDesign", "#SwissTypography", "#MotionCraft", "#MinimalReels", "#DesignSystems"],
      postingTip: "Keep the first 1.5 seconds ultra-clean with strong negative space; carousel-style typography reels perform best on weekday mornings (9 AM – 11 AM)."
    },
    kinetic: {
      name: "High-Energy Kinetic",
      vibeAdjective: "brutalist, bold, high-tempo kinetic",
      hashtags: ["#KineticType", "#BrutalistDesign", "#FastCuts", "#BeatSynced", "#ReelDirector"],
      postingTip: "Match your cover frame to the loudest yellow/crimson word slam and keep total runtime under 15 seconds for maximum loop completion."
    }
  };

  function extractKeywords(lines) {
    const stopWords = new Set([
      "the", "and", "for", "with", "your", "this", "that", "from", "into",
      "out", "one", "all", "are", "you", "our", "in", "on", "to", "by", "be"
    ]);
    const words = lines
      .join(" ")
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 3 && !stopWords.has(w.toLowerCase()));

    const unique = [];
    const seen = new Set();
    for (const w of words) {
      const lower = w.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        unique.push(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      }
      if (unique.length >= 4) break;
    }
    return unique;
  }

  /**
   * Smart built-in fallback generator that tailors hooks, platform captions,
   * hashtags, and posting advice to the pasted script + selected mood.
   */
  function generateLocalSocialPackage(lines, moodKey, variantSeed) {
    const cleanLines = lines.map((l) => l.trim()).filter(Boolean);
    const headline = cleanLines[0] || "SOUND IN MOTION";
    const secondLine = cleanLines[1] || "EVERY BEAT MATTERS";
    const closingLine = cleanLines[cleanLines.length - 1] || "WATCH TILL THE DROP";
    const mood = MOOD_PROFILES[moodKey] || MOOD_PROFILES.cyberpunk;
    const keywords = extractKeywords(cleanLines);
    const tagFromKeywords = keywords.map((k) => `#${k}`);

    const hookVariants = [
      [
        `1. "Wait for the beat drop at 0:03 — ${headline.toLowerCase()}."`,
        `2. "I turned '${headline}' into live audio-reactive motion in 10 seconds."`,
        `3. "Turn your sound up: ${secondLine.toLowerCase()}."`
      ],
      [
        `1. "POV: Your audio controls every frame (${mood.name})."`,
        `2. "Nobody talks about how hard '${closingLine}' hits on a bass drop."`,
        `3. "Watch the typography react in real time — zero keyframes used."`
      ],
      [
        `1. "Stop scrolling if you love ${mood.vibeAdjective} visuals."`,
        `2. "${headline} — synced frame-by-frame to live FFT bass energy."`,
        `3. "Save this look for your next reel or stage visual."`
      ]
    ];

    const seedIdx = Math.abs(variantSeed || 0) % hookVariants.length;
    const hooks = hookVariants[seedIdx].join("\n");

    const igCaption =
      `${headline} ⚡\n\n` +
      `Built this ${mood.vibeAdjective} sequence live inside VibeSync Studio — every word slam and silhouette pulse is driven directly by real-time bass frequencies.\n\n` +
      `Full sequence: "${cleanLines.slice(0, 3).join(" / ")}"\n` +
      `Drop a 🔥 if you want the preset breakdown!`;

    const tiktokCaption =
      `${headline} 🔊 Watch the frames snap on every kick drum. ` +
      `Mood: ${mood.name}. Made 100% in the browser — ${closingLine.toLowerCase()}!`;

    const linkedinCaption =
      `Real-time audio-reactive motion graphics directly in the browser.\n\n` +
      `For "${headline}", we paired Web Audio API FFT frequency analysis with high-DPI HTML5 Canvas kinetic typography in a ${mood.name} visual system.\n\n` +
      `Key takeaway: creators and live event teams don't need heavy render queues to ship beat-synced visual storytelling.`;

    const mergedTags = Array.from(
      new Set([...mood.hashtags, ...tagFromKeywords, "#VibeSyncStudio", "#CreativeCoding"])
    ).slice(0, 9);

    return {
      source: "Smart Local",
      hooks,
      instagram: igCaption,
      tiktok: tiktokCaption,
      linkedin: linkedinCaption,
      hashtags: mergedTags.join(" "),
      postingTip: `Pro Tip (${mood.name}): ${mood.postingTip}`
    };
  }

  /**
   * Optional live Gemini REST API generator when user supplies an API key.
   */
  async function generateGeminiSocialPackage(lines, moodKey, apiKey) {
    const cleanLines = lines.map((l) => l.trim()).filter(Boolean);
    const mood = MOOD_PROFILES[moodKey] || MOOD_PROFILES.cyberpunk;

    const prompt = [
      "You are an expert short-form social media strategist.",
      `Visual Mood: ${mood.name} (${mood.vibeAdjective})`,
      `Kinetic Reel Script Lines:\n${cleanLines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`,
      "",
      "Return ONLY valid JSON with these exact string keys:",
      "{",
      '  "hooks": "3 numbered scroll-stopping hooks separated by newlines",',
      '  "instagram": "engaging Instagram Reels caption with CTA",',
      '  "tiktok": "punchy TikTok / YouTube Shorts caption",',
      '  "linkedin": "concise professional LinkedIn post",',
      '  "hashtags": "8 space-separated hashtags",',
      '  "postingTip": "1 concise actionable posting tip"',
      "}"
    ].join("\n");

    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" +
      encodeURIComponent(apiKey.trim());

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 140)}`);
    }

    const payload = await response.json();
    const rawText =
      payload &&
      payload.candidates &&
      payload.candidates[0] &&
      payload.candidates[0].content &&
      payload.candidates[0].content.parts &&
      payload.candidates[0].content.parts[0] &&
      payload.candidates[0].content.parts[0].text;

    if (!rawText) {
      throw new Error("Empty response from Gemini API");
    }

    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);

    return {
      source: "Gemini Live",
      hooks: String(parsed.hooks || ""),
      instagram: String(parsed.instagram || ""),
      tiktok: String(parsed.tiktok || ""),
      linkedin: String(parsed.linkedin || ""),
      hashtags: String(parsed.hashtags || ""),
      postingTip: String(parsed.postingTip || "")
    };
  }

  global.VibeSyncPresets = {
    SCRIPT_PRESETS,
    MOOD_PROFILES,
    generateLocalSocialPackage,
    generateGeminiSocialPackage
  };
})(window);
