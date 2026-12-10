const SCHEDULE_OPTIONS = [
  "Weekday Evenings (18:00+)",
  "Mornings (9:00 to 12:00)",
  "Weekend Afternoons",
  "Fri & Sat Nights"
];

const SCENARIOS = {
  lukas: {
    sourceBadge: "Friends Circle · 400m",
    time: "18:30",
    headline: "Lukas is free 400m away",
    quote:
      "Your running shoes are waiting at home. Lukas is free at 18:30 and wants to go for a 5 km run. Should I message him to meet at Weihenstephan Park Gate?",
    quoteDe:
      "Deine Laufschuhe stehen zu Hause bereit. Lukas hat um 18:30 Uhr Zeit für eine 5 km Runde. Soll ich ein Treffen am Weihenstephaner Parktor abmachen?",
    tags: ["Classmate", "5 km Run", "Running Shoes"],
    planTitle: "Lukas Weber · 5 km Park Run",
    planMeta: "Today 18:30 · Weihenstephan Park Gate · 400m",
    icebreaker: "Ask Lukas how his week at uni went so far.",
    callTopic: "About going for a 5 km run with Lukas at 18:30"
  },
  ahmed: {
    sourceBadge: "Nearby Student · 600m",
    time: "19:00",
    headline: "Ahmed is heading to ZHS Gym",
    quote:
      "You mentioned wanting to work out after class. Ahmed, another Master's student at your level, is going to ZHS Campus Gym at 19:00. Want me to set that up?",
    quoteDe:
      "Du wolltest nach der Vorlesung noch trainieren. Ahmed studiert auch hier und geht um 19:00 Uhr ins ZHS Studio. Soll ich euch verabreden?",
    tags: ["HSWT Student", "Gym", "ZHS Campus"],
    planTitle: "Ahmed Hassan · ZHS Campus Gym",
    planMeta: "Today 19:00 · ZHS Gym Entrance · 600m",
    icebreaker: "Ask Ahmed about his workout split.",
    callTopic: "About hitting ZHS Gym with Ahmed at 19:00"
  },
  peter: {
    sourceBadge: "Neighbor · 500m",
    time: "10:30",
    headline: "Peter is walking in Sichtungsgarten",
    quote:
      "It is sunny outside and morning walks always help. Your neighbor Peter lives 500m away and is walking at 10:30. Want to meet at the garden gate?",
    quoteDe:
      "Draußen scheint die Sonne und ein Morgenspaziergang tut gut. Dein Nachbar Peter geht um 10:30 Uhr in den Sichtungsgarten. Wollt ihr zusammen gehen?",
    tags: ["Neighbor", "Morning Walk", "Outside"],
    planTitle: "Peter Klein · Morning Garden Walk",
    planMeta: "Wed 10:30 · Sichtungsgarten Gate · 500m",
    icebreaker: "Ask Peter about his balcony tomatoes.",
    callTopic: "About a sunny 10:30 morning walk with Peter"
  }
};

const VOICE_TO_GEMINI = {
  "Warm Female": "Aoede",
  "Calm Male": "Orus",
  "Friendly Neutral": "Puck"
};

const state = {
  activeTab: "nudge",
  initiationLevel: "popup",
  scenario: "lukas",
  callTopicOverride: null,
  audioEnabled: true,
  language: "en",
  voice: "Warm Female",
  tone: "Playful & Friendly",
  customTone: "",
  callBubblePaused: false,
  callSecondsElapsed: 0,
  callTimerId: null,
  ringDelayId: null,
  ringSecondsLeft: 0,
  ringChimeId: null,
  speakingTimerId: null,
  radiusKm: 2,
  allowCircle: true,
  allowPeers: true,
  profileName: "Tom Ebid",
  profileHandle: "@tom.fs",
  profileBio: "M.Sc. Student at HSWT. Usually free after 18:00 for running, gym, or casual pizza.",
  hobbiesText: "I enjoy morning or evening runs in the park, hitting ZHS gym, grabbing coffee and walking with friends.",
  hobbyTags: ["Running", "Gym", "Coffee & Walk"],
  schedules: ["Weekday Evenings (18:00+)", "Weekend Afternoons"],
  gear: ["Running Shoes", "ZHS Gym Card"],
  circle: [
    { name: "Lukas Weber", rel: "Classmate", shared: "Running, Campus Gym", auto: true },
    { name: "Sara Ebid", rel: "Family", shared: "Sunday Walk, Coffee", auto: true },
    { name: "Maya Patel", rel: "Close Friend", shared: "Pizza, Study Break", auto: true }
  ],
  plans: [
    {
      id: "p-ahmed",
      title: "Ahmed Hassan · ZHS Campus Gym",
      meta: "Thu 19:00 · ZHS Gym Entrance · 600m",
      icebreaker: "Ask Ahmed about his workout split.",
      status: "Confirmed"
    },
    {
      id: "p-sara",
      title: "Sara Ebid · Coffee & Walk",
      meta: "Sat 10:30 · Freising Domberg · Family",
      icebreaker: "Catch up on family news over coffee.",
      status: "Confirmed"
    }
  ]
};

// Local-only optional Gemini key (never embedded in git)
function getGeminiKey() {
  try {
    return (window.localStorage.getItem("piq_gemini_key") || "").trim();
  } catch {
    return "";
  }
}

function getGeminiModel() {
  try {
    return (window.localStorage.getItem("piq_gemini_model") || "models/gemini-2.5-flash-native-audio-preview-09-2025").trim();
  } catch {
    return "models/gemini-2.5-flash-native-audio-preview-09-2025";
  }
}

const announcer = document.getElementById("live-announcer");
const audioToggle = document.getElementById("audio-toggle");
let audioCtx = null;
let liveWs = null;
let micStream = null;
let micProcessor = null;
let micSource = null;
let nextPlayTime = 0;

function announce(msg) {
  announcer.textContent = "";
  window.setTimeout(() => {
    announcer.textContent = msg;
  }, 40);
}

function getActiveToneDescription() {
  if (state.tone === "Custom" && state.customTone.trim()) return state.customTone.trim();
  if (state.tone === "Mean / Tough Push") {
    return "playfully tough, teasing, high-energy friend who pushes gently without being hurtful";
  }
  return state.tone;
}

function pickNaturalBrowserVoice(langPrefix, styleName) {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const matchingLang = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pool = matchingLang.length > 0 ? matchingLang : voices;

  const qualityScore = (v) => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase();
    let score = 0;
    if (n.includes("google")) score += 40;
    if (n.includes("natural") || n.includes("neural") || n.includes("enhanced") || n.includes("premium")) score += 35;
    if (n.includes("siri") || n.includes("samantha") || n.includes("ava") || n.includes("daniel") || n.includes("anna") || n.includes("petra")) score += 25;
    if (styleName === "Warm Female" && (n.includes("female") || n.includes("samantha") || n.includes("ava") || n.includes("anna") || n.includes("petra") || n.includes("google uk english female"))) score += 20;
    if (styleName === "Calm Male" && (n.includes("male") || n.includes("daniel") || n.includes("martin") || n.includes("victor") || n.includes("google uk english male"))) score += 20;
    return score;
  };

  return [...pool].sort((a, b) => qualityScore(b) - qualityScore(a))[0] || null;
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

function playSoftChime() {
  if (!state.audioEnabled) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.22 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.38);
    });
  } catch {
    // Ignore when audio is restricted
  }
}

function setCallOrbTalking(talking, customStatus) {
  const orb = document.getElementById("active-voice-orb");
  const stages = document.querySelectorAll(".call-bubble-stage");
  const stateLabel = document.getElementById("active-call-state");
  window.clearTimeout(state.speakingTimerId);

  if (talking && !state.callBubblePaused) {
    orb.classList.add("is-talking");
    stages.forEach((s) => s.classList.add("is-animated"));
    stateLabel.textContent = customStatus || "PIQ is talking to you...";
    state.speakingTimerId = window.setTimeout(() => {
      orb.classList.remove("is-talking");
      stages.forEach((s) => s.classList.remove("is-animated"));
      stateLabel.textContent = liveWs ? "Live audio on. Speak freely anytime." : "Your turn. Pick a reply or tap Mic.";
    }, 4500);
  } else {
    orb.classList.remove("is-talking");
    stages.forEach((s) => s.classList.remove("is-animated"));
    stateLabel.textContent = customStatus || (liveWs ? "Live audio on. Speak freely anytime." : "Your turn. Pick a reply or tap Mic.");
  }
}

function speak(text, forActiveCall = false) {
  if (forActiveCall) setCallOrbTalking(true);
  if (!state.audioEnabled || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const langPrefix = state.language === "de" ? "de" : "en";
    u.lang = state.language === "de" ? "de-DE" : "en-US";
    const bestVoice = pickNaturalBrowserVoice(langPrefix, state.voice);
    if (bestVoice) u.voice = bestVoice;
    u.rate = state.voice === "Calm Male" ? 0.95 : 1.02;
    u.pitch = state.voice === "Warm Female" ? 1.05 : state.voice === "Calm Male" ? 0.92 : 1.0;
    if (forActiveCall) {
      u.onend = () => setCallOrbTalking(false);
    }
    window.speechSynthesis.speak(u);
  } catch {
    // Silent fallback
  }
}

// --- Optional Gemini Live Sound-to-Sound Audio Engine ---
function downsampleFloat32ToInt16Base64(float32Array, inputSampleRate) {
  const targetRate = 16000;
  let resampled;
  if (inputSampleRate === targetRate) {
    resampled = float32Array;
  } else {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.floor(float32Array.length / ratio);
    resampled = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      resampled[i] = float32Array[Math.floor(i * ratio)];
    }
  }
  const buffer = new ArrayBuffer(resampled.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function playGeminiPcm24k(base64Data) {
  if (!state.audioEnabled) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

    const binary = window.atob(base64Data);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    const samples = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) float32[i] = samples[i] / 32768.0;

    const audioBuffer = audioCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);
    const src = audioCtx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(audioCtx.destination);

    const startAt = Math.max(audioCtx.currentTime + 0.02, nextPlayTime);
    src.start(startAt);
    nextPlayTime = startAt + audioBuffer.duration;
    setCallOrbTalking(true, "PIQ (Live Gemini) is speaking...");
  } catch {
    // Audio playback skipped
  }
}

function teardownGeminiLive() {
  if (micProcessor) {
    try { micProcessor.disconnect(); } catch {}
    micProcessor = null;
  }
  if (micSource) {
    try { micSource.disconnect(); } catch {}
    micSource = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  if (liveWs) {
    try { liveWs.close(); } catch {}
    liveWs = null;
  }
  nextPlayTime = 0;
}

async function startGeminiLiveSession(initialPrompt, captionEl, hintEl) {
  const apiKey = getGeminiKey();
  if (!apiKey) return false;
  const model = getGeminiModel();
  const voiceName = VOICE_TO_GEMINI[state.voice] || "Aoede";
  const langRule = state.language === "de" ? "Respond naturally in German (Deutsch)." : "Respond naturally in friendly everyday English.";

  const systemPrompt = [
    `You are PIQ, a warm human-sounding personal social companion calling ${state.profileName}.`,
    langRule,
    `Personality tone requested by user: ${getActiveToneDescription()}.`,
    `User hobbies: ${state.hobbiesText}. Tags: ${state.hobbyTags.join(", ")}.`,
    `Usual free schedule: ${state.schedules.join(", ")}.`,
    `Things user bought lately: ${state.gear.join(", ") || "none yet"}.`,
    `Current situation to bring up right away: ${initialPrompt}`,
    "Keep each spoken turn short (1 to 3 sentences), warm, and conversational like a real phone call."
  ].join(" ");

  try {
    hintEl.textContent = "Connecting live sound-to-sound voice...";
    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;
    liveWs = new WebSocket(wsUrl);

    liveWs.onopen = async () => {
      const setupPayload = {
        setup: {
          model,
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          },
          systemInstruction: {
            parts: [{ text: systemPrompt }]
          }
        }
      };
      liveWs.send(JSON.stringify(setupPayload));

      // Trigger PIQ to speak the opening greeting
      window.setTimeout(() => {
        if (!liveWs || liveWs.readyState !== 1) return;
        liveWs.send(JSON.stringify({
          clientContent: {
            turns: [{ role: "user", parts: [{ text: `I just picked up the call. Greet me and mention: ${initialPrompt}` }] }],
            turnComplete: true
          }
        }));
      }, 250);

      // Stream user microphone PCM 16kHz -> Gemini Live
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!audioCtx) audioCtx = new AudioCtor();
        if (audioCtx.state === "suspended") await audioCtx.resume();
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micSource = audioCtx.createMediaStreamSource(micStream);
        micProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
        micProcessor.onaudioprocess = (ev) => {
          if (!liveWs || liveWs.readyState !== 1) return;
          const pcmBase64 = downsampleFloat32ToInt16Base64(ev.inputBuffer.getChannelData(0), audioCtx.sampleRate);
          liveWs.send(JSON.stringify({
            realtimeInput: {
              mediaChunks: [{ mimeType: "audio/pcm;rate=16000", data: pcmBase64 }]
            }
          }));
        };
        micSource.connect(micProcessor);
        micProcessor.connect(audioCtx.destination);
        hintEl.textContent = "Live microphone & sound-to-sound connected.";
      } catch {
        hintEl.textContent = "Live audio output connected (mic permission needed to talk hands-free).";
      }
    };

    liveWs.onmessage = async (event) => {
      try {
        const raw = typeof event.data === "string" ? event.data : await event.data.text();
        const msg = JSON.parse(raw);
        const parts = msg.serverContent?.modelTurn?.parts || [];
        for (const p of parts) {
          if (p.inlineData?.data && p.inlineData?.mimeType?.startsWith("audio/pcm")) {
            playGeminiPcm24k(p.inlineData.data);
          }
          if (p.text) {
            captionEl.textContent = p.text;
          }
        }
        if (msg.serverContent?.outputTranscription?.text) {
          captionEl.textContent = msg.serverContent.outputTranscription.text;
        }
      } catch {
        // Ignore non-JSON frame
      }
    };

    liveWs.onerror = () => {
      hintEl.textContent = "Could not reach Gemini Live (check API key or model in Settings). Using built-in voice.";
      teardownGeminiLive();
      speak(initialPrompt, true);
    };

    liveWs.onclose = () => {
      teardownGeminiLive();
    };
    return true;
  } catch {
    teardownGeminiLive();
    return false;
  }
}

function getInitials(name) {
  return name
    .replace(/^@/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function formatClock(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function parseFreeNote(text) {
  const lower = text.toLowerCase();
  const hobbyKeywords = [
    ["run", "Running"],
    ["jog", "Running"],
    ["gym", "Gym"],
    ["lift", "Gym"],
    ["coffee", "Coffee & Walk"],
    ["walk", "Coffee & Walk"],
    ["football", "Football"],
    ["soccer", "Football"],
    ["bike", "Cycling"],
    ["cycl", "Cycling"],
    ["tennis", "Table Tennis"],
    ["cook", "Cooking"],
    ["pasta", "Cooking"],
    ["chess", "Chess"],
    ["photo", "Photography"],
    ["dance", "Dancing"]
  ];
  hobbyKeywords.forEach(([kw, label]) => {
    if (lower.includes(kw) && !state.hobbyTags.includes(label)) {
      state.hobbyTags.push(label);
    }
  });
}

function renderScheduleChips(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.innerHTML = "";
  const combined = Array.from(new Set([...SCHEDULE_OPTIONS, ...state.schedules]));
  combined.forEach((item) => {
    const selected = state.schedules.includes(item);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `choice-chip${selected ? " is-selected" : ""}`;
    btn.setAttribute("aria-pressed", String(selected));
    btn.textContent = item;
    btn.addEventListener("click", () => {
      if (state.schedules.includes(item)) {
        state.schedules = state.schedules.filter((x) => x !== item);
      } else {
        state.schedules.push(item);
      }
      renderSchedulesEverywhere();
    });
    wrap.appendChild(btn);
  });
}

function renderSchedulesEverywhere() {
  renderScheduleChips("setup-schedule-chips");
  renderScheduleChips("profile-schedule-chips");
}

function renderHobbyTags(listId) {
  const list = document.getElementById(listId);
  if (!list) return;
  list.innerHTML = "";
  if (state.hobbyTags.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "Add a hobby above";
    list.appendChild(empty);
    return;
  }
  state.hobbyTags.forEach((tag, idx) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = tag;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "tag-remove";
    rm.setAttribute("aria-label", `Remove ${tag}`);
    rm.textContent = "×";
    rm.addEventListener("click", () => {
      state.hobbyTags.splice(idx, 1);
      renderHobbiesEverywhere();
    });
    li.append(span, rm);
    list.appendChild(li);
  });
}

function renderHobbiesEverywhere() {
  renderHobbyTags("companion-hobby-tags");
  renderHobbyTags("profile-hobby-tags");
  const ta = document.getElementById("hobbies-textarea");
  if (ta && ta.value !== state.hobbiesText) ta.value = state.hobbiesText;
  const ptxt = document.getElementById("profile-hobbies-text");
  if (ptxt) ptxt.textContent = state.hobbiesText;
}

function buildNudgeQuote() {
  const sc = SCENARIOS[state.scenario];
  if (state.language === "de") return sc.quoteDe;
  if (state.scenario === "lukas" && state.gear[0]) {
    const item = state.gear[0];
    const plural = item.toLowerCase().endsWith("s");
    let toneLine = "";
    if (state.tone === "Mean / Tough Push") {
      toneLine = "Stop sitting on the sofa! ";
    } else if (state.tone === "Custom" && state.customTone.trim()) {
      toneLine = "";
    }
    return `${toneLine}Your ${item} ${plural ? "are" : "is"} waiting at home. Lukas is free at 18:30 and wants to go for a 5 km run. Should I message him to meet at Weihenstephan Park Gate?`;
  }
  return sc.quote;
}

function renderNudge() {
  const sc = SCENARIOS[state.scenario];
  const quoteText = buildNudgeQuote();

  document.getElementById("nudge-source-badge").textContent = sc.sourceBadge;
  document.getElementById("nudge-time-chip").textContent = sc.time;
  document.getElementById("nudge-headline").textContent = sc.headline;
  document.getElementById("nudge-quote").textContent = `"${quoteText}"`;

  const tagsEl = document.getElementById("nudge-tags");
  tagsEl.innerHTML = "";
  const displayTags = state.scenario === "lukas" && state.gear[0]
    ? [sc.tags[0], sc.tags[1], state.gear[0]]
    : sc.tags;
  for (const t of displayTags) {
    const s = document.createElement("span");
    s.textContent = t;
    tagsEl.appendChild(s);
  }

  document.getElementById("call-ring-bar").hidden = state.initiationLevel !== "call";
  document.querySelectorAll(".level-strip .mini-pill").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.level === state.initiationLevel);
  });
  document.querySelectorAll(".scen-pill").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.scen === state.scenario);
  });
}

function renderPlans() {
  const preview = document.getElementById("nudge-upcoming-list");
  const full = document.getElementById("plans-list");
  preview.innerHTML = "";
  full.innerHTML = "";

  if (state.plans.length === 0) {
    const empty = document.createElement("li");
    empty.className = "plan-row";
    empty.innerHTML = '<div class="plan-main"><strong>No scheduled meetups yet</strong><span class="plan-meta">Accept a suggestion to save your next plan.</span></div>';
    preview.appendChild(empty.cloneNode(true));
    full.appendChild(empty);
    return;
  }

  state.plans.slice(0, 2).forEach((p) => {
    const li = document.createElement("li");
    li.className = "plan-row";
    const info = document.createElement("div");
    info.className = "plan-main";
    const title = document.createElement("strong");
    title.textContent = p.title;
    const meta = document.createElement("span");
    meta.className = "plan-meta";
    meta.textContent = p.meta;
    info.append(title, meta);

    const badge = document.createElement("span");
    badge.className = p.status === "Confirmed" ? "badge-sage" : "badge-amber";
    badge.textContent = p.status;
    li.append(info, badge);
    preview.appendChild(li);
  });

  state.plans.forEach((p) => {
    const li = document.createElement("li");
    li.className = "plan-full-card";

    const top = document.createElement("div");
    top.className = "plan-full-top";
    const info = document.createElement("div");
    info.className = "plan-main";
    const title = document.createElement("strong");
    title.textContent = p.title;
    const meta = document.createElement("span");
    meta.className = "plan-meta";
    meta.textContent = p.meta;
    info.append(title, meta);

    const badge = document.createElement("span");
    badge.className = p.status === "Confirmed" ? "badge-sage" : "badge-amber";
    badge.textContent = p.status;
    top.append(info, badge);

    const ice = document.createElement("p");
    ice.className = "plan-ice";
    ice.textContent = `Conversation idea: ${p.icebreaker}`;

    const actions = document.createElement("div");
    actions.className = "plan-full-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ghost-sm-btn";
    cancelBtn.textContent = p.status === "Confirmed" ? "Cancel Meetup" : "Remove";
    cancelBtn.addEventListener("click", () => {
      state.plans = state.plans.filter((item) => item.id !== p.id);
      renderPlans();
      announce(`Removed ${p.title} from scheduled meetups.`);
    });
    actions.appendChild(cancelBtn);

    li.append(top, ice, actions);
    full.appendChild(li);
  });
}

function renderCircle() {
  const list = document.getElementById("circle-list");
  list.innerHTML = "";
  state.circle.forEach((person, idx) => {
    const li = document.createElement("li");
    li.className = "circle-item";

    const left = document.createElement("div");
    left.className = "circle-left";
    const av = document.createElement("div");
    av.className = "initials";
    av.setAttribute("aria-hidden", "true");
    av.textContent = getInitials(person.name);

    const txt = document.createElement("div");
    txt.className = "circle-text";
    const nm = document.createElement("strong");
    nm.textContent = person.name;
    const sub = document.createElement("span");
    sub.textContent = `${person.rel} · ${person.shared}`;
    txt.append(nm, sub);
    left.append(av, txt);

    const sw = document.createElement("input");
    sw.type = "checkbox";
    sw.setAttribute("switch", "");
    sw.checked = person.auto;
    sw.setAttribute("aria-label", `Match with ${person.name} when both are free`);
    if (!("switch" in HTMLInputElement.prototype)) {
      sw.setAttribute("role", "switch");
      sw.classList.add("switch-fallback");
    }
    sw.addEventListener("change", () => {
      state.circle[idx].auto = sw.checked;
      announce(`${person.name} matching ${sw.checked ? "on" : "paused"}.`);
    });

    li.append(left, sw);
    list.appendChild(li);
  });
}

function renderProfile() {
  document.getElementById("profile-display-name").textContent = state.profileName;
  document.getElementById("profile-handle").textContent = `${state.profileHandle} · Freising (${state.radiusKm} km)`;
  document.getElementById("profile-bio").textContent = state.profileBio;
  document.getElementById("header-area-text").textContent = `Freising · ${state.radiusKm} km`;
  document.getElementById("radius-value").textContent = `${state.radiusKm} km`;

  document.getElementById("pref-voice-val").textContent = `${state.voice} (${state.language.toUpperCase()})`;
  document.getElementById("pref-tone-val").textContent = state.tone === "Custom" && state.customTone ? state.customTone : state.tone;
  document.getElementById("pref-radius-val").textContent = `${state.radiusKm} km`;
  document.getElementById("pref-level-val").textContent = state.initiationLevel === "call" ? "Phone Call" : "Message";

  const hasKey = Boolean(getGeminiKey());
  const pill = document.getElementById("engine-status-pill");
  pill.className = hasKey ? "badge-sage" : "badge-amber";
  pill.textContent = hasKey ? "Gemini Live Audio" : "Browser Voice";

  renderHobbiesEverywhere();
  renderSchedulesEverywhere();

  const gearList = document.getElementById("gear-list");
  gearList.innerHTML = "";
  if (state.gear.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No items added yet";
    gearList.appendChild(empty);
    return;
  }
  state.gear.forEach((g, idx) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = g;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "tag-remove";
    rm.setAttribute("aria-label", `Remove ${g}`);
    rm.textContent = "×";
    rm.addEventListener("click", () => {
      state.gear.splice(idx, 1);
      renderProfile();
      renderNudge();
    });
    li.append(span, rm);
    gearList.appendChild(li);
  });
}

function applyTabDOM(tab) {
  state.activeTab = tab;
  ["nudge", "plans", "circle", "companion", "profile"].forEach((t) => {
    const view = document.getElementById(`view-${t}`);
    const btn = document.querySelector(`.tab-btn[data-tab="${t}"]`);
    const active = t === tab;
    if (view) view.hidden = !active;
    if (btn) {
      btn.classList.toggle("is-current", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
  });
  window.scrollTo({ top: 0, behavior: "auto" });
}

function switchTab(tab) {
  const focusHead = () => {
    const h = document.getElementById(`h-${tab}`);
    h?.focus();
    announce(`${h?.textContent || tab} view`);
  };
  if (!document.startViewTransition) {
    applyTabDOM(tab);
    focusHead();
  } else {
    const tr = document.startViewTransition(() => applyTabDOM(tab));
    tr.finished.finally(focusHead);
  }
}

document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

// Reach mode switcher (Message vs Call)
document.querySelectorAll(".level-strip .mini-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.initiationLevel = btn.dataset.level;
    renderNudge();
    renderProfile();
  });
});

document.querySelectorAll(".scen-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.scenario = btn.dataset.scen;
    state.callTopicOverride = null;
    document.getElementById("nudge-status-banner").hidden = true;
    renderNudge();
  });
});

audioToggle.addEventListener("change", () => {
  state.audioEnabled = audioToggle.checked;
  if (!state.audioEnabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
});

document.getElementById("replay-nudge-btn").addEventListener("click", () => {
  speak(buildNudgeQuote());
});

document.getElementById("nudge-accept-btn").addEventListener("click", () => {
  const sc = SCENARIOS[state.scenario];
  const exists = state.plans.some((p) => p.title === sc.planTitle);
  if (!exists) {
    state.plans.unshift({
      id: `p-${Date.now()}`,
      title: sc.planTitle,
      meta: sc.planMeta,
      icebreaker: sc.icebreaker,
      status: "Confirmed"
    });
  }
  renderPlans();
  const banner = document.getElementById("nudge-status-banner");
  banner.className = "status-banner";
  banner.textContent = `Confirmed: ${sc.planTitle}. Conversation idea: "${sc.icebreaker}"`;
  banner.hidden = false;
  speak(`All set! ${sc.planTitle}.`);
  announce(banner.textContent);
});

document.getElementById("nudge-later-btn").addEventListener("click", () => {
  const banner = document.getElementById("nudge-status-banner");
  banner.className = "status-banner is-info";
  banner.textContent = "I asked to move it to 19:30 and will let you know when they reply.";
  banner.hidden = false;
  speak(banner.textContent);
});

document.getElementById("nudge-skip-btn").addEventListener("click", () => {
  const banner = document.getElementById("nudge-status-banner");
  banner.className = "status-banner is-info";
  banner.textContent = "No problem, enjoy your evening. I will check in tomorrow.";
  banner.hidden = false;
  speak(banner.textContent);
});

// Sick cancellation simulation + instant conversational AI hook
document.getElementById("sim-sick-btn").addEventListener("click", () => {
  const ahmed = state.plans.find((p) => p.id === "p-ahmed");
  if (ahmed) ahmed.status = "Canceled (Sick)";
  renderPlans();
  document.getElementById("sick-alert-box").hidden = false;
  const line = "Hey Tom, Ahmed felt sick today and had to cancel the 19:00 gym meetup. Should I check if Lukas wants to go instead?";
  speak(line);
});

document.getElementById("talk-sick-btn").addEventListener("click", () => {
  state.callTopicOverride =
    "Ahmed just felt sick today and canceled the 19:00 ZHS Campus Gym meetup. Should I ask your classmate Lukas to take his spot, or find someone else nearby?";
  startActiveCall();
});

document.getElementById("rebook-match-btn").addEventListener("click", () => {
  state.plans = state.plans.filter((p) => p.id !== "p-ahmed");
  state.plans.unshift({
    id: `p-rebook-${Date.now()}`,
    title: "Lukas Weber · Backup Gym Session",
    meta: "Thu 19:00 · ZHS Gym Entrance · Classmate",
    icebreaker: "Thanks for jumping in on short notice!",
    status: "Confirmed"
  });
  document.getElementById("sick-alert-box").hidden = true;
  renderPlans();
  announce("Rebooked Thursday 19:00 gym with Lukas.");
});

document.getElementById("dismiss-alert-btn").addEventListener("click", () => {
  document.getElementById("sick-alert-box").hidden = true;
});

// Companion Setup page controls
document.getElementById("lang-select").addEventListener("change", (e) => {
  state.language = e.target.value;
  renderProfile();
  renderNudge();
});

document.getElementById("voice-select").addEventListener("change", (e) => {
  state.voice = e.target.value;
  renderProfile();
});

document.getElementById("tone-select").addEventListener("change", (e) => {
  state.tone = e.target.value;
  document.getElementById("custom-tone-wrap").hidden = state.tone !== "Custom";
  renderProfile();
  renderNudge();
});

document.getElementById("custom-tone-input").addEventListener("input", (e) => {
  state.customTone = e.target.value;
  renderProfile();
});

document.getElementById("play-intro-btn").addEventListener("click", () => {
  let sample = "";
  if (state.language === "de") {
    sample = "Hallo Tom! Ich bin dein PIQ Begleiter. Erzähl mir einfach kurz, worauf du heute Lust hast.";
  } else if (state.tone === "Mean / Tough Push") {
    sample = "Hey Tom! Are you really staying on the couch again with brand new shoes? Lukas is ready at 18:30, let's move!";
  } else {
    sample = "Hey Tom! I am your PIQ companion. Tell me what you enjoy doing and when you are free, and I will handle setting up your meetups.";
  }
  speak(sample);
  announce("Playing sample voice.");
});

document.getElementById("open-key-settings-btn").addEventListener("click", () => {
  document.getElementById("settings-dialog").showModal();
});

document.getElementById("hobbies-textarea").addEventListener("input", (e) => {
  state.hobbiesText = e.target.value;
  parseFreeNote(state.hobbiesText);
  renderHobbyTags("companion-hobby-tags");
  renderHobbyTags("profile-hobby-tags");
  const ptxt = document.getElementById("profile-hobbies-text");
  if (ptxt) ptxt.textContent = state.hobbiesText;
});

document.getElementById("add-custom-hobby-btn").addEventListener("click", () => {
  const inp = document.getElementById("custom-hobby-input");
  const val = inp.value.trim();
  if (!val) return;
  if (!state.hobbyTags.includes(val)) state.hobbyTags.push(val);
  inp.value = "";
  renderHobbiesEverywhere();
});

document.getElementById("setup-add-schedule-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const si = document.getElementById("setup-schedule-input");
  const val = si.value.trim();
  if (!val) return;
  if (!state.schedules.includes(val)) state.schedules.push(val);
  si.value = "";
  renderSchedulesEverywhere();
});

document.getElementById("mic-input-btn").addEventListener("click", () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const st = document.getElementById("voice-mic-status");
  if (!SR) {
    st.textContent = "Speech-to-text requires Chrome or iOS Safari over HTTPS. You can also type right inside the box.";
    return;
  }
  const rec = new SR();
  rec.lang = state.language === "de" ? "de-DE" : "en-US";
  st.textContent = "Listening... tell PIQ your hobbies.";
  rec.onresult = (ev) => {
    const transcript = ev.results?.[0]?.[0]?.transcript || "";
    const ta = document.getElementById("hobbies-textarea");
    ta.value = ta.value ? `${ta.value.trim()} ${transcript}` : transcript;
    state.hobbiesText = ta.value;
    parseFreeNote(state.hobbiesText);
    renderHobbiesEverywhere();
    st.textContent = "Added your spoken hobbies!";
  };
  rec.onerror = () => {
    st.textContent = "Microphone unavailable right now. You can type directly above.";
  };
  rec.start();
});

document.getElementById("save-companion-btn").addEventListener("click", () => {
  renderProfile();
  renderNudge();
  switchTab("profile");
  announce("Saved companion setup.");
});

// Add friend / family
document.getElementById("add-friend-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const nameIn = document.getElementById("friend-name-input");
  const relSel = document.getElementById("friend-rel-select");
  const actIn = document.getElementById("friend-activity-input");
  const rawName = nameIn.value.trim();
  if (!rawName) return;
  state.circle.unshift({
    name: rawName,
    rel: relSel.value,
    shared: actIn.value.trim() || "Walk, Coffee",
    auto: true
  });
  nameIn.value = "";
  actIn.value = "";
  renderCircle();
  announce(`Added ${rawName} to your ${relSel.value} list.`);
});

document.getElementById("copy-invite-btn").addEventListener("click", () => {
  const btn = document.getElementById("copy-invite-btn");
  if (navigator.clipboard) {
    navigator.clipboard.writeText("https://abdelrahmanebid.github.io/piq-companion-prototype/").catch(() => {});
  }
  btn.textContent = "Copied!";
  window.setTimeout(() => {
    btn.textContent = "Copy Invite Link";
  }, 1800);
});

// Add bought item & schedule time on Profile
document.getElementById("add-gear-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const gi = document.getElementById("gear-input");
  const val = gi.value.trim();
  if (!val) return;
  state.gear.unshift(val);
  gi.value = "";
  renderProfile();
  renderNudge();
  announce(`Added ${val}.`);
});

document.getElementById("add-schedule-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const si = document.getElementById("schedule-input");
  const val = si.value.trim();
  if (!val) return;
  if (!state.schedules.includes(val)) state.schedules.push(val);
  si.value = "";
  renderSchedulesEverywhere();
  announce(`Added free time: ${val}`);
});

// Call Flow & Timers
const signupDlg = document.getElementById("signup-dialog");
const ringTimerDlg = document.getElementById("ring-timer-dialog");
const incomingCallDlg = document.getElementById("incoming-call-dialog");
const activeCallDlg = document.getElementById("active-call-dialog");
const settingsDlg = document.getElementById("settings-dialog");
const editProfDlg = document.getElementById("edit-profile-dialog");
const qrDlg = document.getElementById("qr-dialog");

function stopCountdownTimer() {
  window.clearInterval(state.ringDelayId);
  state.ringDelayId = null;
  state.ringSecondsLeft = 0;
  document.getElementById("call-countdown-badge").hidden = true;
}

function stopCallChime() {
  window.clearInterval(state.ringChimeId);
  state.ringChimeId = null;
}

function startIncomingCall() {
  stopCountdownTimer();
  const sc = SCENARIOS[state.scenario];
  document.getElementById("inc-caller-sub").textContent = `${state.voice} · ${sc.callTopic}`;
  if (!incomingCallDlg.open) incomingCallDlg.showModal();
  document.querySelectorAll("#incoming-call-dialog .call-bubble-stage").forEach((s) => s.classList.add("is-animated"));
  playSoftChime();
  if (navigator.vibrate) navigator.vibrate([220, 140, 220]);
  stopCallChime();
  state.ringChimeId = window.setInterval(() => {
    if (!incomingCallDlg.open) {
      stopCallChime();
      return;
    }
    playSoftChime();
  }, 2400);
}

function scheduleCallAfter(seconds) {
  stopCountdownTimer();
  playSoftChime();
  if (seconds <= 0) {
    startIncomingCall();
    return;
  }
  state.ringSecondsLeft = seconds;
  const badge = document.getElementById("call-countdown-badge");
  const txt = document.getElementById("call-countdown-text");
  badge.hidden = false;
  txt.textContent = formatClock(state.ringSecondsLeft);
  announce(`Test call scheduled in ${seconds} seconds.`);

  state.ringDelayId = window.setInterval(() => {
    state.ringSecondsLeft -= 1;
    if (state.ringSecondsLeft <= 0) {
      startIncomingCall();
    } else {
      txt.textContent = formatClock(state.ringSecondsLeft);
    }
  }, 1000);
}

async function startActiveCall() {
  stopCallChime();
  teardownGeminiLive();
  if (incomingCallDlg.open) incomingCallDlg.close();
  state.callSecondsElapsed = 0;
  document.getElementById("call-duration").textContent = `00:00 · ${state.voice}`;

  const firstTopic = state.callTopicOverride || buildNudgeQuote();
  state.callTopicOverride = null;
  const greeting = state.language === "de"
    ? `Hey ${state.profileName.split(" ")[0]}! ${firstTopic}`
    : `Hey ${state.profileName.split(" ")[0]}! ${firstTopic}`;

  const captionEl = document.getElementById("active-call-caption");
  const hintEl = document.getElementById("live-call-mic-hint");
  captionEl.textContent = `"${greeting}"`;
  hintEl.textContent = "";
  activeCallDlg.showModal();

  const usedGemini = await startGeminiLiveSession(firstTopic, captionEl, hintEl);
  document.getElementById("call-quick-replies").hidden = usedGemini;
  if (!usedGemini) {
    speak(greeting, true);
  }

  window.clearInterval(state.callTimerId);
  state.callTimerId = window.setInterval(() => {
    if (!activeCallDlg.open) {
      window.clearInterval(state.callTimerId);
      return;
    }
    state.callSecondsElapsed += 1;
    document.getElementById("call-duration").textContent = `${formatClock(state.callSecondsElapsed)} · ${state.voice}`;
  }, 1000);
}

function endActiveCall() {
  teardownGeminiLive();
  window.clearInterval(state.callTimerId);
  window.clearTimeout(state.speakingTimerId);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (activeCallDlg.open) activeCallDlg.close();
}

document.getElementById("answer-call-btn").addEventListener("click", () => startIncomingCall());
document.getElementById("cancel-timer-top-btn").addEventListener("click", () => stopCountdownTimer());

document.querySelectorAll(".timer-chip").forEach((btn) => {
  btn.addEventListener("click", () => scheduleCallAfter(Number(btn.dataset.seconds)));
});

document.getElementById("open-ring-timer-btn").addEventListener("click", () => ringTimerDlg.showModal());
document.querySelectorAll(".timer-pick-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    ringTimerDlg.close();
    scheduleCallAfter(Number(btn.dataset.seconds));
  });
});

document.getElementById("inc-decline-btn").addEventListener("click", () => {
  stopCallChime();
  incomingCallDlg.close();
  announce("Call declined.");
});

document.getElementById("inc-answer-btn").addEventListener("click", () => startActiveCall());

document.getElementById("pause-call-bubble-btn").addEventListener("click", (e) => {
  state.callBubblePaused = !state.callBubblePaused;
  const orb = document.getElementById("active-voice-orb");
  orb.classList.toggle("is-paused", state.callBubblePaused);
  e.currentTarget.textContent = state.callBubblePaused ? "Move bubble" : "Pause bubble";
  if (state.callBubblePaused) setCallOrbTalking(false);
});

document.getElementById("end-call-btn").addEventListener("click", () => endActiveCall());
document.getElementById("close-call-x-btn").addEventListener("click", () => endActiveCall());

function handleCallReply(kind, spokenUserText = "") {
  const sc = SCENARIOS[state.scenario];
  const caption = document.getElementById("active-call-caption");
  let aiReply = "";

  if (kind === "book") {
    if (!state.plans.some((p) => p.title === sc.planTitle)) {
      state.plans.unshift({
        id: `p-${Date.now()}`,
        title: sc.planTitle,
        meta: sc.planMeta,
        icebreaker: sc.icebreaker,
        status: "Confirmed"
      });
      renderPlans();
    }
    aiReply = state.language === "de"
      ? "Super! Ich habe das Treffen gespeichert. Viel Spaß!"
      : `Awesome! I sent the note to ${sc.planTitle.split(" · ")[0]} and saved it to your Plans. See you there!`;
  } else if (kind === "later") {
    aiReply = state.language === "de"
      ? "Alles klar, ich frage wegen 19:30 Uhr nach."
      : "Got it. I will ask if an hour later works and let you know as soon as they confirm.";
  } else if (kind === "other") {
    aiReply = state.language === "de"
      ? "Ahmed geht um 19:00 Uhr ins Studio und Peter geht morgen früh spazieren."
      : "Ahmed is also heading to ZHS Campus Gym at 19:00, or your neighbor Peter walks at 10:30 tomorrow.";
  } else {
    aiReply = `I heard "${spokenUserText}". Should I go ahead and set up the meetup for you?`;
  }

  caption.textContent = `"${aiReply}"`;
  speak(aiReply, true);
}

document.querySelectorAll(".reply-chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => handleCallReply(btn.dataset.reply));
});

document.getElementById("call-speak-btn").addEventListener("click", () => {
  const hint = document.getElementById("live-call-mic-hint");
  if (liveWs) {
    hint.textContent = "Live mic is already streaming. Just speak normally.";
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    hint.textContent = "Tap one of the quick reply options above, or add a Gemini key in Settings for live audio.";
    return;
  }
  const rec = new SR();
  rec.lang = state.language === "de" ? "de-DE" : "en-US";
  hint.textContent = "Listening to you...";
  rec.onresult = (ev) => {
    const said = ev.results?.[0]?.[0]?.transcript || "";
    hint.textContent = `You said: "${said}"`;
    const lower = said.toLowerCase();
    if (lower.includes("yes") || lower.includes("ja") || lower.includes("book") || lower.includes("ok")) {
      handleCallReply("book", said);
    } else if (lower.includes("later") || lower.includes("später") || lower.includes("19:30")) {
      handleCallReply("later", said);
    } else {
      handleCallReply("custom", said);
    }
  };
  rec.onerror = () => {
    hint.textContent = "Mic unavailable right now. Tap one of the replies above.";
  };
  rec.start();
});

// Top-right X close buttons & Account / Settings / Profile dialogs
document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dlg = document.getElementById(btn.dataset.closeDialog);
    dlg?.close();
  });
});

document.getElementById("open-signup-btn").addEventListener("click", () => signupDlg.showModal());
document.getElementById("signup-cancel-btn").addEventListener("click", () => signupDlg.close());
document.querySelectorAll(".auth-close-trigger").forEach((b) =>
  b.addEventListener("click", () => {
    signupDlg.close();
    switchTab("companion");
  })
);
document.getElementById("signup-form").addEventListener("submit", (e) => {
  e.preventDefault();
  signupDlg.close();
  switchTab("companion");
});

document.getElementById("open-settings-btn").addEventListener("click", () => {
  document.getElementById("gemini-key-input").value = getGeminiKey();
  document.getElementById("gemini-model-input").value = getGeminiModel();
  settingsDlg.showModal();
});
document.getElementById("radius-pill-btn").addEventListener("click", () => settingsDlg.showModal());

document.getElementById("radius-range").addEventListener("input", (e) => {
  state.radiusKm = Number(e.target.value);
  renderProfile();
});

document.querySelectorAll('input[name="init-level"]').forEach((r) => {
  r.addEventListener("change", () => {
    state.initiationLevel = r.value;
    renderNudge();
    renderProfile();
  });
});

document.getElementById("settings-save-btn").addEventListener("click", () => {
  try {
    const k = document.getElementById("gemini-key-input").value.trim();
    const m = document.getElementById("gemini-model-input").value.trim();
    if (k) window.localStorage.setItem("piq_gemini_key", k);
    else window.localStorage.removeItem("piq_gemini_key");
    if (m) window.localStorage.setItem("piq_gemini_model", m);
  } catch {
    // Ignore storage quota/privacy restrictions
  }
  renderProfile();
  settingsDlg.close();
  announce("Settings saved.");
});

document.getElementById("clear-memory-btn").addEventListener("click", () => {
  state.gear = [];
  state.hobbyTags = [];
  state.hobbiesText = "";
  state.schedules = [];
  renderProfile();
  renderNudge();
  settingsDlg.close();
  announce("Saved items, hobbies, and free times cleared.");
});

document.getElementById("edit-profile-btn").addEventListener("click", () => editProfDlg.showModal());
document.getElementById("edit-prof-cancel").addEventListener("click", () => editProfDlg.close());
document.getElementById("edit-profile-form").addEventListener("submit", (e) => {
  e.preventDefault();
  state.profileName = document.getElementById("edit-name-input").value.trim() || state.profileName;
  state.profileBio = document.getElementById("edit-bio-input").value.trim() || state.profileBio;
  renderProfile();
  editProfDlg.close();
});

document.getElementById("show-qr-btn").addEventListener("click", () => qrDlg.showModal());

for (const d of [signupDlg, ringTimerDlg, incomingCallDlg, activeCallDlg, settingsDlg, editProfDlg, qrDlg]) {
  d.addEventListener("close", () => {
    d.returnValue = "";
    if (d === incomingCallDlg) stopCallChime();
    if (d === activeCallDlg) {
      teardownGeminiLive();
      window.clearInterval(state.callTimerId);
      window.clearTimeout(state.speakingTimerId);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  });
}

if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

if (!("switch" in HTMLInputElement.prototype)) {
  document.querySelectorAll('input[type="checkbox"][switch]').forEach((el) => {
    el.setAttribute("role", "switch");
    el.classList.add("switch-fallback");
  });
}

// URL shortcuts (?tab=nudge|plans|circle|companion|profile&dialog=signup|ring|incoming|call|settings)
const params = new URLSearchParams(window.location.search);
const initTab = params.get("tab");
const initDlg = params.get("dialog");

renderNudge();
renderPlans();
renderCircle();
renderProfile();

if (initTab && ["nudge", "plans", "circle", "companion", "profile"].includes(initTab)) {
  applyTabDOM(initTab);
}
if (initDlg === "signup") signupDlg.showModal();
if (initDlg === "ring") ringTimerDlg.showModal();
if (initDlg === "incoming") startIncomingCall();
if (initDlg === "call") startActiveCall();
if (initDlg === "settings") settingsDlg.showModal();
