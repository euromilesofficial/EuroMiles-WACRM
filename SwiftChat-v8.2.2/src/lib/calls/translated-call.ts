/**
 * Shared vocabulary for the translated voice call feature.
 *
 * A call is one agent (inside the inbox) and one guest (a contact who opened
 * the public /call/$roomId link in any browser). Audio flows peer-to-peer
 * over WebRTC; Supabase Realtime broadcast is only the signalling rail
 * (SDP/ICE exchange, hangup, live captions). Nothing is persisted — a room
 * id is a random UUID that exists only while both tabs are open.
 *
 * All Azure Speech usage happens on the agent's side (it is the
 * authenticated one): the agent's mic and the guest's incoming audio are
 * both recognized + translated there, and the guest merely receives caption
 * text over the broadcast channel. The guest page therefore needs no Azure
 * token at all, which keeps the public page abuse-proof.
 */
import { isLiteralPrivateIp } from "@/lib/link-preview/allowlist";
import { SITE_URL } from "@/lib/marketing/landing-content";

export const CALL_CHANNEL_PREFIX = "trcall:";

/** Everything that travels over the signalling channel. */
export type CallSignal =
  | { kind: "join" } // guest is on the page and ready
  | { kind: "offer"; sdp: string; video?: boolean }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit }
  | { kind: "hangup"; by: "agent" | "guest" }
  // Consent notice: the agent started/stopped recording the call.
  | { kind: "recording"; on: boolean }
  | {
      kind: "caption";
      /** Who spoke. */
      who: "agent" | "guest";
      /** What they said, in the speaker's own language. */
      original: string;
      /** The same utterance in the listener's language. */
      translated: string;
      /** False while the recognizer is still revising this phrase. */
      final: boolean;
      /** Identity of the phrase, so partials replace instead of append. */
      id: string;
      /** Translation target code of `translated` (e.g. "en"), for guest TTS. */
      lang: string;
    };

export type CaptionEntry = {
  id: string;
  who: "agent" | "guest";
  original: string;
  translated: string;
  final: boolean;
};

/**
 * Languages offered in the call UI. `locale` feeds Azure speech recognition;
 * `target` is the matching text-translation target code.
 */
export const CALL_LANGUAGES: { locale: string; target: string; label: string }[] = [
  { locale: "bn-IN", target: "bn", label: "বাংলা (Bengali)" },
  { locale: "hi-IN", target: "hi", label: "हिन्दी (Hindi)" },
  { locale: "en-US", target: "en", label: "English" },
  { locale: "ar-SA", target: "ar", label: "العربية (Arabic)" },
  { locale: "he-IL", target: "he", label: "עברית (Hebrew)" },
  { locale: "es-ES", target: "es", label: "Español (Spanish)" },
  { locale: "de-DE", target: "de", label: "Deutsch (German)" },
  { locale: "fr-FR", target: "fr", label: "Français (French)" },
  { locale: "pt-BR", target: "pt", label: "Português (Portuguese)" },
  { locale: "id-ID", target: "id", label: "Bahasa Indonesia" },
];

export function callLanguage(locale: string) {
  return CALL_LANGUAGES.find((l) => l.locale === locale) ?? CALL_LANGUAGES[2]!;
}

/**
 * Azure neural voice per translation target, for speech-to-speech dubbing.
 * One pleasant default voice per language; the browser-TTS fallback below
 * covers synthesis failures.
 */
export const NEURAL_VOICE_BY_TARGET: Record<string, string> = {
  bn: "bn-IN-TanishaaNeural",
  hi: "hi-IN-SwaraNeural",
  en: "en-US-JennyNeural",
  ar: "ar-SA-ZariyahNeural",
  he: "he-IL-HilaNeural",
  es: "es-ES-ElviraNeural",
  de: "de-DE-KatjaNeural",
  fr: "fr-FR-DeniseNeural",
  pt: "pt-BR-FranciscaNeural",
  id: "id-ID-GadisNeural",
};

/**
 * Tiny protocol for shipping synthesized MP3 phrases over the WebRTC data
 * channel (agent → guest): a text frame "TTS:<byteLength>" announces a
 * phrase, then binary frames follow until that many bytes have arrived.
 */
export const TTS_CHANNEL_LABEL = "tts";
export const TTS_HEADER_PREFIX = "TTS:";
export const TTS_CHUNK_BYTES = 16_000;

/** STUN-only fallback, used when TURN credentials cannot be fetched. */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

/**
 * The real ICE config for a call: STUN plus Cloudflare TURN relay
 * credentials when the server has them configured. Never throws — a failed
 * fetch degrades to STUN-only (exactly the pre-TURN behaviour).
 */
export async function fetchRtcConfig(): Promise<RTCConfiguration> {
  try {
    const { getCallIceServers } = await import("@/lib/calls/turn.functions");
    const { iceServers } = await getCallIceServers();
    return iceServers?.length ? { iceServers } : RTC_CONFIG;
  } catch {
    return RTC_CONFIG;
  }
}

/**
 * Mic capture constraints for both sides of a call.
 *
 * `audio: true` leaves echo cancellation to the browser's default, and that
 * default is not dependable once a page plays audio from several elements at
 * once — which an interpreted call always does (the other side's voice plus
 * the dub). Without cancellation the dub leaves the speaker, re-enters the
 * mic, gets recognized as fresh speech and is translated again: the howling
 * feedback loop this call feature was reported with.
 */
export const AUDIO_CAPTURE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

/**
 * How loud the speaker's own voice stays while the interpretation plays over
 * it. Silencing it outright loses tone and turn-taking cues; leaving it at
 * full volume is what made both sides unintelligible, since two languages
 * were spoken over each other at the same level.
 */
export const DUCKED_VOLUME = 0.08;

const DUB_RELEASE_HOLD_MS = 450;

export type DubQueue = {
  /** Play one dubbed phrase after whatever is already queued. */
  enqueue: (audio: ArrayBuffer) => void;
  /** Drop everything pending and restore full volume. */
  stop: () => void;
  /**
   * The element carrying the other side's untranslated voice. It is ducked
   * while a dub plays and restored when the queue drains.
   */
  attachRawAudio: (el: HTMLAudioElement | null) => void;
  /** Update the volume used for raw audio while a dub is playing (0 = mute). */
  setDuckVolume: (volume: number) => void;
  /** True while dubbed speech is actively playing (including release tail). */
  isPlaying: () => boolean;
};

/**
 * Plays dubbed phrases strictly one after another, ducking the raw voice
 * underneath with a short release tail so consecutive sentences do not pump
 * volume up and down or re-trigger the local microphone immediately.
 */
export function createDubQueue(opts?: {
  onPlaybackChange?: (playing: boolean) => void;
  duckVolume?: number;
}): DubQueue {
  const pending: string[] = [];
  let playing = false;
  let activeHold = false;
  let duckVol = opts?.duckVolume ?? DUCKED_VOLUME;
  let current: HTMLAudioElement | null = null;
  let raw: HTMLAudioElement | null = null;
  let releaseTimer: ReturnType<typeof setTimeout> | null = null;

  const setActive = (on: boolean) => {
    if (releaseTimer) {
      clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    if (on) {
      if (raw) raw.volume = duckVol;
      if (!activeHold) {
        activeHold = true;
        opts?.onPlaybackChange?.(true);
      }
      return;
    }
    releaseTimer = setTimeout(() => {
      releaseTimer = null;
      if (playing) return;
      if (raw) raw.volume = 1;
      if (activeHold) {
        activeHold = false;
        opts?.onPlaybackChange?.(false);
      }
    }, DUB_RELEASE_HOLD_MS);
  };

  const playNext = () => {
    const url = pending.shift();
    if (!url) {
      playing = false;
      current = null;
      setActive(false);
      return;
    }
    playing = true;
    setActive(true);
    const audio = new Audio(url);
    audio.setAttribute("playsinline", "true");
    current = audio;
    let advanced = false;
    const advance = () => {
      if (advanced) return;
      advanced = true;
      URL.revokeObjectURL(url);
      if (current !== audio) return; // stopped, or already moved on
      playNext();
    };
    audio.onended = advance;
    audio.onerror = advance;
    void audio.play().catch(advance);
  };

  return {
    enqueue(data) {
      if (!data.byteLength) return;
      pending.push(URL.createObjectURL(new Blob([data], { type: sniffAudioMime(data) })));
      if (!playing) playNext();
    },
    stop() {
      if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = null;
      }
      pending.forEach((u) => URL.revokeObjectURL(u));
      pending.length = 0;
      playing = false;
      if (current) {
        current.pause();
        current = null;
      }
      if (raw) raw.volume = 1;
      if (activeHold) {
        activeHold = false;
        opts?.onPlaybackChange?.(false);
      }
    },
    attachRawAudio(el) {
      raw = el;
      if (raw) raw.volume = activeHold || playing ? duckVol : 1;
    },
    setDuckVolume(volume) {
      duckVol = Math.max(0, Math.min(1, volume));
      if (raw && (activeHold || playing)) raw.volume = duckVol;
    },
    isPlaying() {
      return playing || activeHold;
    },
  };
}

/** How long a sent call link stays joinable. */
export const CALL_LINK_TTL_MS = 60 * 60 * 1000;

/**
 * The origin a call link must carry. The link leaves this machine — it is sent
 * to the customer over WhatsApp and opened on their phone — so
 * `location.origin` is wrong whenever the agent works against localhost or a
 * LAN address, which still talks to the same Supabase project and therefore
 * the same signalling channel. A link on such an origin is unreachable for the
 * customer, and WhatsApp will not even turn it into a tappable link.
 */
function publicCallOrigin(): string {
  if (typeof window === "undefined") return SITE_URL;
  const { origin, hostname } = window.location;
  return isLiteralPrivateIp(hostname) ? SITE_URL : origin;
}

export function callRoomUrl(roomId: string, expiresAt?: number) {
  const base = `${publicCallOrigin()}/call/${roomId}`;
  // The guest page reads `exp` to refuse stale links with a clear message
  // instead of an endless "waiting" spinner. It is advisory, not security:
  // the room id itself is the credential.
  return expiresAt ? `${base}?exp=${expiresAt}` : base;
}

/**
 * Speech-to-speech: speak a finalized translated phrase aloud through the
 * browser's own speech synthesis. Free, offline-capable and available on
 * both the agent's and the guest's side without shipping any credentials —
 * which is why phase 2 starts here rather than with server-side TTS.
 * `targetLang` is a translation target code like "bn" or "en".
 */
export function speakTranslated(
  text: string,
  targetLang: string,
  opts?: { onStart?: () => void; onEnd?: () => void },
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const voice =
    voices.find((v) => v.lang.toLowerCase().startsWith(`${targetLang}-`)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(targetLang));
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? targetLang;
  utterance.rate = 1.05; // slightly brisk so the dub keeps up with the call
  if (opts?.onStart) utterance.onstart = opts.onStart;
  if (opts?.onEnd) {
    utterance.onend = opts.onEnd;
    utterance.onerror = opts.onEnd;
  }
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Picks the MIME type for a dubbed-audio buffer by sniffing its container.
 *
 * Two sources feed the same playback queue and they do not agree on format:
 * the classic path asks SpeechSynthesizer for MP3, while Live Interpreter's
 * `synthesizing` event returns whatever the service sends (RIFF/WAV in
 * practice; Azure does not document it). Labelling a WAV buffer as audio/mpeg
 * makes playback fail silently, so the bytes decide rather than the caller.
 */
export function sniffAudioMime(buffer: ArrayBuffer): string {
  const b = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
  // "RIFF" .... "WAVE"
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return "audio/wav";
  // "OggS"
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg";
  // "ID3" tag, or an MPEG frame sync (0xFF 0xEx/0xFx)
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return "audio/mpeg";
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "audio/mpeg";
  // Unknown: MP3 is what the classic path has always produced.
  return "audio/mpeg";
}

function findWavDataOffset(bytes: Uint8Array): number {
  if (
    bytes.byteLength < 12 ||
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46
  ) {
    return 0;
  }
  let pos = 12;
  while (pos + 8 <= bytes.byteLength) {
    const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const size =
      bytes[pos + 4] | (bytes[pos + 5] << 8) | (bytes[pos + 6] << 16) | (bytes[pos + 7] << 24);
    if (id === "data") return pos + 8;
    pos += 8 + Math.max(0, size);
  }
  return 44;
}

/**
 * Merges streaming synthesis chunks for a single utterance into one playable
 * buffer. When chunks carry RIFF/WAVE headers, subsequent headers are stripped
 * and the final RIFF + data lengths are rewritten so playback has no clicks.
 */
export function mergeSynthesizedChunks(chunks: ArrayBuffer[]): ArrayBuffer {
  const nonEmpty = chunks.filter((c) => c.byteLength > 0);
  if (nonEmpty.length === 0) return new ArrayBuffer(0);
  if (nonEmpty.length === 1) return nonEmpty[0]!;

  const firstBytes = new Uint8Array(nonEmpty[0]!);
  const firstDataOffset = findWavDataOffset(firstBytes);
  if (firstDataOffset > 0 && firstBytes.byteLength >= firstDataOffset) {
    const pcmParts: Uint8Array[] = [firstBytes.subarray(firstDataOffset)];
    for (let i = 1; i < nonEmpty.length; i++) {
      const b = new Uint8Array(nonEmpty[i]!);
      const off = findWavDataOffset(b);
      pcmParts.push(off > 0 ? b.subarray(off) : b);
    }
    const pcmLen = pcmParts.reduce((sum, p) => sum + p.byteLength, 0);
    const out = new Uint8Array(firstDataOffset + pcmLen);
    out.set(firstBytes.subarray(0, firstDataOffset), 0);
    let cursor = firstDataOffset;
    for (const part of pcmParts) {
      out.set(part, cursor);
      cursor += part.byteLength;
    }
    const view = new DataView(out.buffer);
    view.setUint32(4, out.byteLength - 8, true);
    view.setUint32(firstDataOffset - 4, pcmLen, true);
    return out.buffer;
  }

  const total = nonEmpty.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of nonEmpty) {
    out.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

const NOISE_GATE_HOLD_MS = 260;
const NOISE_GATE_ATTENUATED_GAIN = 0.04;

export type NoiseGateInput = {
  rms: number;
  noiseFloor: number;
  minThreshold: number;
  currentlyOpen: boolean;
  holdRemainingMs: number;
  tickMs: number;
};

export type NoiseGateState = {
  open: boolean;
  targetGain: number;
  nextNoiseFloor: number;
  nextHoldMs: number;
};

/**
 * Pure adaptive noise-gate calculation with hysteresis + hangover tail so
 * steady background noise is suppressed while speech syllables never clip.
 */
export function computeNoiseGateState(input: NoiseGateInput): NoiseGateState {
  const { rms, noiseFloor, minThreshold, currentlyOpen, holdRemainingMs, tickMs } = input;
  const openThreshold = Math.max(minThreshold, noiseFloor * 2.3);
  const closeThreshold = Math.max(minThreshold * 0.65, noiseFloor * 1.45);

  if (rms >= openThreshold) {
    return {
      open: true,
      targetGain: 1,
      nextNoiseFloor: noiseFloor,
      nextHoldMs: NOISE_GATE_HOLD_MS,
    };
  }

  if (currentlyOpen) {
    if (rms >= closeThreshold) {
      return {
        open: true,
        targetGain: 1,
        nextNoiseFloor: noiseFloor,
        nextHoldMs: NOISE_GATE_HOLD_MS,
      };
    }
    const remaining = holdRemainingMs - tickMs;
    if (remaining > 0) {
      return {
        open: true,
        targetGain: 1,
        nextNoiseFloor: noiseFloor,
        nextHoldMs: remaining,
      };
    }
  }

  const nextFloor = Math.min(0.06, noiseFloor * 0.94 + rms * 0.06);
  return {
    open: false,
    targetGain: NOISE_GATE_ATTENUATED_GAIN,
    nextNoiseFloor: nextFloor,
    nextHoldMs: 0,
  };
}

export type MicNoiseProcessor = {
  stream: MediaStream;
  setNoiseReduction: (enabled: boolean) => void;
  setHalfDuplexMuted: (muted: boolean) => void;
  isNoiseReductionEnabled: () => boolean;
  cleanup: () => void;
};

/**
 * Wraps a raw microphone MediaStream in a lightweight Web Audio DSP pipeline
 * (high-pass 95Hz rumble cut, low-pass 7.2kHz hiss trim, dynamics compressor,
 * adaptive noise gate, and click-free half-duplex echo attenuation).
 * Preserves any video tracks on the original stream and falls back cleanly
 * when Web Audio is unavailable.
 */
export function createNoiseReducedMicStream(
  rawStream: MediaStream,
  opts?: { enabled?: boolean; minThreshold?: number },
): MicNoiseProcessor {
  let nrEnabled = opts?.enabled ?? true;
  const minThreshold = opts?.minThreshold ?? 0.011;
  const audioTracks = rawStream.getAudioTracks();
  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx || audioTracks.length === 0) {
    return {
      stream: rawStream,
      setNoiseReduction(enabled) {
        nrEnabled = enabled;
      },
      setHalfDuplexMuted(muted) {
        for (const t of rawStream.getAudioTracks()) t.enabled = !muted;
      },
      isNoiseReductionEnabled: () => nrEnabled,
      cleanup: () => {},
    };
  }

  const ctx = new AudioCtx();
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});

  const source = ctx.createMediaStreamSource(new MediaStream(audioTracks));
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 95;
  highpass.Q.value = 0.7;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 7200;
  lowpass.Q.value = 0.7;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  const samples = new Float32Array(analyser.fftSize);

  const wetGain = ctx.createGain();
  const dryGain = ctx.createGain();
  const echoGain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  // Wet (noise-reduced + gated) path
  source.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(compressor);
  compressor.connect(analyser);
  analyser.connect(wetGain);
  wetGain.connect(echoGain);

  // Dry (bypass) path
  source.connect(dryGain);
  dryGain.connect(echoGain);
  echoGain.connect(dest);

  const syncBypassGains = () => {
    const now = ctx.currentTime;
    wetGain.gain.setTargetAtTime(nrEnabled ? 1 : 0, now, 0.02);
    dryGain.gain.setTargetAtTime(nrEnabled ? 0 : 1, now, 0.02);
  };
  syncBypassGains();

  let gateOpen = true;
  let noiseFloor = minThreshold * 0.5;
  let holdRemainingMs = NOISE_GATE_HOLD_MS;
  const tickMs = 30;

  const gateTimer = setInterval(() => {
    if (!nrEnabled) return;
    analyser.getFloatTimeDomainData(samples);
    let sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]!;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / samples.length);
    const next = computeNoiseGateState({
      rms,
      noiseFloor,
      minThreshold,
      currentlyOpen: gateOpen,
      holdRemainingMs,
      tickMs,
    });
    gateOpen = next.open;
    noiseFloor = next.nextNoiseFloor;
    holdRemainingMs = next.nextHoldMs;
    wetGain.gain.setTargetAtTime(next.targetGain, ctx.currentTime, gateOpen ? 0.012 : 0.045);
  }, tickMs);

  const outStream = new MediaStream([
    ...dest.stream.getAudioTracks(),
    ...rawStream.getVideoTracks(),
  ]);

  return {
    stream: outStream,
    setNoiseReduction(enabled) {
      nrEnabled = enabled;
      syncBypassGains();
    },
    setHalfDuplexMuted(muted) {
      echoGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.015);
    },
    isNoiseReductionEnabled: () => nrEnabled,
    cleanup() {
      clearInterval(gateTimer);
      dest.stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => {});
    },
  };
}
