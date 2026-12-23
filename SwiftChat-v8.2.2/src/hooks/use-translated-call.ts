/**
 * Agent side of a translated voice call.
 *
 * Owns the whole call lifecycle: the Supabase Realtime signalling channel,
 * the WebRTC peer connection to the guest, and the two Azure translation
 * recognizers (one on the agent's mic, one on the guest's incoming audio).
 * See `@/lib/calls/translated-call.ts` for the architecture note.
 *
 * The guest page (src/routes/call.$roomId.tsx) is the other half: it only
 * answers the WebRTC offer and renders captions this hook broadcasts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type {
  TranslationRecognizer,
  TranslationRecognitionEventArgs,
  TranslationRecognitionCanceledEventArgs,
  Recognizer,
  SpeechSynthesizer,
} from "microsoft-cognitiveservices-speech-sdk";
import { supabase } from "@/integrations/supabase/client";
import { getAzureSpeechToken } from "@/lib/ai/azure-speech-token.functions";
import { claimMicrophone, releaseMicrophone } from "@/hooks/use-azure-dictation";
import {
  CALL_CHANNEL_PREFIX,
  NEURAL_VOICE_BY_TARGET,
  RTC_CONFIG,
  fetchRtcConfig,
  TTS_CHANNEL_LABEL,
  TTS_CHUNK_BYTES,
  TTS_HEADER_PREFIX,
  callLanguage,
  speakTranslated,
  stopSpeaking,
  type CallSignal,
  type CaptionEntry,
  AUDIO_CAPTURE_CONSTRAINTS,
  DUCKED_VOLUME,
  createDubQueue,
  createNoiseReducedMicStream,
  mergeSynthesizedChunks,
  type DubQueue,
  type MicNoiseProcessor,
} from "@/lib/calls/translated-call";

export type CallStatus =
  | "idle" // dialog open, call not started
  | "waiting" // we are live on the channel, guest hasn't joined yet
  | "connecting" // guest joined, WebRTC handshake in flight
  | "live" // two-way audio established
  | "ended";

type Sdk = typeof import("microsoft-cognitiveservices-speech-sdk");

export function useTranslatedCall(opts: {
  roomId: string;
  /** Azure locale the agent speaks, e.g. "bn-IN". */
  agentLocale: string;
  /** Azure locale the guest speaks, e.g. "en-US". */
  guestLocale: string;
  /** Capture and send camera video as well as audio. Fixed at start. */
  video?: boolean;
  onError?: (message: string) => void;
}) {
  const { roomId, agentLocale, guestLocale, video = false, onError } = opts;
  const [status, setStatus] = useState<CallStatus>("idle");
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  // Speech-to-speech: speak the guest's finalized phrases aloud in the
  // agent's language (browser TTS). On by default; the captions stay either way.
  const [voiceOn, setVoiceOn] = useState(true);
  const [noiseReduction, setNoiseReduction] = useState(true);
  const [muteOriginalOnDub, setMuteOriginalOnDub] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  // Locales are locked in when the call starts; changing them mid-call would
  // need new recognizers, which phase 1 keeps out of scope.
  const agentLocaleRef = useRef(agentLocale);
  agentLocaleRef.current = agentLocale;
  const guestLocaleRef = useRef(guestLocale);
  guestLocaleRef.current = guestLocale;

  const channelRef = useRef<RealtimeChannel | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rawMicStreamRef = useRef<MediaStream | null>(null);
  const noiseProcessorRef = useRef<MicNoiseProcessor | null>(null);
  const recognizersRef = useRef<TranslationRecognizer[]>([]);
  const remoteAudioElRef = useRef<HTMLAudioElement | null>(null);
  // The guest's incoming audio, kept so recognizers can be rebuilt mid-call.
  const remoteAudioStreamRef = useRef<MediaStream | null>(null);
  const offerSentRef = useRef(false);
  const sessionRef = useRef(0);
  // ICE config for this call: STUN + Cloudflare TURN when configured.
  const rtcConfigRef = useRef<RTCConfiguration>(RTC_CONFIG);
  // Azure tokens live ~10 minutes; long calls renew on this timer.
  const tokenRenewTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef<CallStatus>("idle");
  statusRef.current = status;

  const releaseSelfRef = useRef<(() => void) | null>(null);
  const videoRef = useRef(video);
  videoRef.current = video;
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const noiseReductionRef = useRef(noiseReduction);
  noiseReductionRef.current = noiseReduction;

  // --- Speech-to-speech (Azure neural TTS) ---------------------------------
  // One synthesizer per target language, created lazily once the call has an
  // SDK + token. The agent's phrases are synthesized in the guest's language
  // and shipped as MP3 over a WebRTC data channel; the guest's phrases are
  // synthesized in the agent's language and played locally through a small
  // sequential queue (so phrases never talk over each other).
  const sdkCtxRef = useRef<{
    sdk: Sdk;
    token: string;
    region: string;
    endpoint: string;
    liveInterpreter: boolean;
  } | null>(null);
  const synthsRef = useRef<Map<string, SpeechSynthesizer>>(new Map());
  const synthChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const dcSendChainRef = useRef<Promise<void>>(Promise.resolve());
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  // Gate agent speech recognition while local dubbed audio is playing so the
  // mic does not re-transcribe our own speaker output into a feedback loop.
  const dubPlayingRef = useRef(false);
  const dubTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sequential dub playback, ducking the guest's raw voice underneath — see
  // `createDubQueue`. The guest page runs the identical queue.
  const dubQueueRef = useRef<DubQueue | null>(null);
  if (!dubQueueRef.current) {
    dubQueueRef.current = createDubQueue({
      duckVolume: 0,
      onPlaybackChange: (playing) => {
        if (dubTailTimerRef.current) {
          clearTimeout(dubTailTimerRef.current);
          dubTailTimerRef.current = null;
        }
        if (playing) {
          dubPlayingRef.current = true;
          if (voiceOnRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(true);
        } else {
          dubTailTimerRef.current = setTimeout(() => {
            dubTailTimerRef.current = null;
            dubPlayingRef.current = false;
            if (!mutedRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(false);
          }, 250);
        }
      },
    });
  }

  const stopLocalDub = useCallback(() => dubQueueRef.current!.stop(), []);
  const enqueueDub = useCallback((audioData: ArrayBuffer) => {
    dubQueueRef.current!.enqueue(audioData);
  }, []);

  const ensureSynth = useCallback((target: string): SpeechSynthesizer | null => {
    const ctx = sdkCtxRef.current;
    const voice = NEURAL_VOICE_BY_TARGET[target];
    if (!ctx || !voice) return null;
    let synth = synthsRef.current.get(target);
    if (synth) return synth;
    const cfg = ctx.sdk.SpeechConfig.fromAuthorizationToken(ctx.token, ctx.region);
    cfg.speechSynthesisVoiceName = voice;
    cfg.speechSynthesisOutputFormat =
      ctx.sdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3;
    // null audio config: we want the bytes, not immediate speaker playback.
    synth = new ctx.sdk.SpeechSynthesizer(cfg, null as never);
    synthsRef.current.set(target, synth);
    return synth;
  }, []);

  const synthesize = useCallback(
    (text: string, target: string): Promise<ArrayBuffer | null> => {
      const run = () =>
        new Promise<ArrayBuffer | null>((resolve) => {
          const synth = ensureSynth(target);
          if (!synth) return resolve(null);
          synth.speakTextAsync(
            text,
            (result) => resolve(result.audioData?.byteLength ? result.audioData : null),
            () => resolve(null),
          );
        });
      const next = synthChainRef.current.then(run, run);
      synthChainRef.current = next;
      return next;
    },
    [ensureSynth],
  );

  /** The guest spoke: say it in the agent's language, here. */
  const dubForAgent = useCallback(
    async (text: string, target: string) => {
      const audio = await synthesize(text, target);
      if (!voiceOnRef.current) return; // toggled off while synthesizing
      if (audio) enqueueDub(audio);
      else {
        speakTranslated(text, target, {
          onStart: () => {
            if (dubTailTimerRef.current) {
              clearTimeout(dubTailTimerRef.current);
              dubTailTimerRef.current = null;
            }
            dubPlayingRef.current = true;
            if (voiceOnRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(true);
          },
          onEnd: () => {
            if (dubTailTimerRef.current) clearTimeout(dubTailTimerRef.current);
            dubTailTimerRef.current = setTimeout(() => {
              dubTailTimerRef.current = null;
              dubPlayingRef.current = false;
              if (!mutedRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(false);
            }, 300);
          },
        });
      }
    },
    [synthesize, enqueueDub],
  );

  /**
   * Ships one dubbed-audio buffer to the guest over the data channel, as a
   * length header followed by chunks. Serialized so concurrent phrases never
   * interleave frames on the guest receiver.
   */
  const sendDubToGuest = useCallback((audio: ArrayBuffer) => {
    if (!audio.byteLength) return;
    const sendTask = async () => {
      const dc = dataChannelRef.current;
      if (!dc || dc.readyState !== "open") return;
      try {
        dc.send(`${TTS_HEADER_PREFIX}${audio.byteLength}`);
        for (let i = 0; i < audio.byteLength; i += TTS_CHUNK_BYTES) {
          if (dc.readyState !== "open") return;
          if (dc.bufferedAmount > 256_000) {
            await new Promise((r) => setTimeout(r, 20));
          }
          dc.send(audio.slice(i, i + TTS_CHUNK_BYTES));
        }
      } catch {
        /* channel closed mid-send — the captions still carry the words */
      }
    };
    dcSendChainRef.current = dcSendChainRef.current.then(sendTask, sendTask);
  }, []);

  /** The agent spoke: synthesize in the guest's language, ship it over. */
  const dubForGuest = useCallback(
    async (text: string, target: string) => {
      const dc = dataChannelRef.current;
      if (!dc || dc.readyState !== "open") return;
      const audio = await synthesize(text, target);
      if (audio) sendDubToGuest(audio);
    },
    [synthesize, sendDubToGuest],
  );

  const sendSignal = useCallback((signal: CallSignal) => {
    void channelRef.current?.send({ type: "broadcast", event: "signal", payload: signal });
  }, []);

  const upsertCaption = useCallback((entry: CaptionEntry) => {
    setCaptions((prev) => {
      const i = prev.findIndex((c) => c.id === entry.id);
      if (i === -1) return [...prev.slice(-80), entry]; // keep the list bounded
      const next = prev.slice();
      next[i] = entry;
      return next;
    });
  }, []);

  /** Tear everything down. `notify` also tells the guest the call ended. */
  const hangup = useCallback(
    (notify: boolean) => {
      sessionRef.current++;
      if (releaseSelfRef.current) releaseMicrophone(releaseSelfRef.current);
      if (notify && statusRef.current !== "idle" && statusRef.current !== "ended") {
        void channelRef.current?.send({
          type: "broadcast",
          event: "signal",
          payload: { kind: "hangup", by: "agent" } satisfies CallSignal,
        });
      }
      for (const rec of recognizersRef.current) {
        try {
          rec.stopContinuousRecognitionAsync(
            () => rec.close(),
            () => rec.close(),
          );
        } catch {
          /* already gone */
        }
      }
      recognizersRef.current = [];
      if (disconnectTimerRef.current) {
        clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
      if (dubTailTimerRef.current) {
        clearTimeout(dubTailTimerRef.current);
        dubTailTimerRef.current = null;
      }
      dubPlayingRef.current = false;
      pendingIceRef.current = [];
      peerRef.current?.close();
      peerRef.current = null;
      noiseProcessorRef.current?.cleanup();
      noiseProcessorRef.current = null;
      rawMicStreamRef.current?.getTracks().forEach((t) => t.stop());
      rawMicStreamRef.current = null;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      if (remoteAudioElRef.current) {
        remoteAudioElRef.current.srcObject = null;
        remoteAudioElRef.current.remove();
        remoteAudioElRef.current = null;
      }
      dubQueueRef.current?.attachRawAudio(null);
      remoteAudioStreamRef.current = null;
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      offerSentRef.current = false;
      if (tokenRenewTimerRef.current) {
        clearInterval(tokenRenewTimerRef.current);
        tokenRenewTimerRef.current = null;
      }
      stopSpeaking();
      stopLocalDub();
      for (const synth of synthsRef.current.values()) {
        try {
          synth.close();
        } catch {
          /* already gone */
        }
      }
      synthsRef.current.clear();
      sdkCtxRef.current = null;
      dataChannelRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setStatus((s) => (s === "idle" ? "idle" : "ended"));
    },
    [stopLocalDub],
  );

  if (!releaseSelfRef.current) releaseSelfRef.current = () => hangup(true);

  useEffect(() => () => hangup(true), [hangup]);

  /** Build a TranslationRecognizer and surface its output as captions. */
  const startRecognizer = useCallback(
    (
      sdk: Sdk,
      token: string,
      region: string,
      who: "agent" | "guest",
      makeAudio: () => import("microsoft-cognitiveservices-speech-sdk").AudioConfig,
      endpoint: string,
      liveMode: boolean,
    ) => {
      const speakerLocale = who === "agent" ? agentLocaleRef.current : guestLocaleRef.current;
      const listener = callLanguage(
        who === "agent" ? guestLocaleRef.current : agentLocaleRef.current,
      );

      /**
       * Live Interpreter (Phase 2).
       *
       * The classic path is a chain: recognize -> translate -> a *separate*
       * SpeechSynthesizer round trip for the dub, with the input language
       * fixed up front. Live Interpreter collapses that into one socket: the
       * service detects the spoken language on its own (open range, so a
       * speaker switching language mid-call is handled), and returns the
       * translated *audio* on the recognizer's own `synthesizing` event. One
       * fewer network round trip per phrase, and no preset input language.
       *
       * It needs Azure's universal v2 endpoint — the region form of
       * SpeechTranslationConfig cannot reach it — and is not enabled on every
       * resource, so `useLive` gates it and `startContinuousRecognitionAsync`
       * failing falls back to the classic recognizer rather than killing the
       * call's translation entirely.
       */
      const useLive = liveMode && Boolean(NEURAL_VOICE_BY_TARGET[listener.target]);
      const sameLanguage = callLanguage(speakerLocale).target === listener.target;

      let config: import("microsoft-cognitiveservices-speech-sdk").SpeechTranslationConfig;
      let rec: TranslationRecognizer;

      if (useLive) {
        config = sdk.SpeechTranslationConfig.fromEndpoint(new URL(endpoint));
        config.authorizationToken = token;
        config.addTargetLanguage(listener.target);
        config.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs, "650");
        config.setProperty(sdk.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs, "650");
        config.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "5000");
        if (!sameLanguage && NEURAL_VOICE_BY_TARGET[listener.target]) {
          config.voiceName = NEURAL_VOICE_BY_TARGET[listener.target]!;
        }
        rec = sdk.TranslationRecognizer.FromConfig(
          config,
          sdk.AutoDetectSourceLanguageConfig.fromOpenRange(),
          makeAudio(),
        );
      } else {
        config = sdk.SpeechTranslationConfig.fromAuthorizationToken(token, region);
        config.speechRecognitionLanguage = speakerLocale;
        config.addTargetLanguage(listener.target);
        config.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs, "650");
        config.setProperty(sdk.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs, "650");
        config.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "5000");
        rec = new sdk.TranslationRecognizer(config, makeAudio());
      }

      let phraseSeq = 0;
      let currentId = `${who}-${Date.now()}-0`;
      let lastInterimSentAt = 0;
      let lastFinalText = "";
      let lastFinalAt = 0;
      let synthChunks: ArrayBuffer[] = [];

      const flushSynthChunks = () => {
        if (synthChunks.length === 0) return;
        const merged = mergeSynthesizedChunks(synthChunks);
        synthChunks = [];
        if (!merged.byteLength || sameLanguage) return;
        if (who === "guest") {
          if (voiceOnRef.current) enqueueDub(merged);
        } else {
          sendDubToGuest(merged);
        }
      };

      const emit = (e: TranslationRecognitionEventArgs, final: boolean) => {
        // Ignore our own speaker output leaking back into the agent mic while a dub plays.
        if (who === "agent" && dubPlayingRef.current) return;
        const original = e.result.text?.trim();
        if (!original) return;
        const now = Date.now();
        if (final) {
          if (original === lastFinalText && now - lastFinalAt < 2000) return;
          lastFinalText = original;
          lastFinalAt = now;
        }
        const translated = sameLanguage
          ? original
          : (e.result.translations?.get(listener.target) ?? "");
        const entry: CaptionEntry = { id: currentId, who, original, translated, final };
        upsertCaption(entry);
        // Throttle interim broadcasts so fast speech does not flood Supabase Realtime.
        if (final || now - lastInterimSentAt >= 120) {
          lastInterimSentAt = now;
          sendSignal({ kind: "caption", ...entry, lang: listener.target });
        }
        if (final && translated && !useLive && !sameLanguage) {
          if (who === "guest" && voiceOnRef.current) void dubForAgent(translated, listener.target);
          if (who === "agent") void dubForGuest(translated, listener.target);
        }
        if (final) currentId = `${who}-${Date.now()}-${++phraseSeq}`;
      };

      if (useLive) {
        // Live Interpreter streams multiple chunks per utterance ending with a
        // zero-length buffer; merge them into one clean utterance before playback.
        rec.synthesizing = (
          _s: TranslationRecognizer,
          e: import("microsoft-cognitiveservices-speech-sdk").TranslationSynthesisEventArgs,
        ) => {
          if (who === "agent" && dubPlayingRef.current) return;
          const buf = e.result?.audio;
          if (!buf || buf.byteLength === 0) {
            flushSynthChunks();
            return;
          }
          synthChunks.push(buf);
        };
      }

      rec.recognizing = (_s: Recognizer, e: TranslationRecognitionEventArgs) => {
        if (e.result.reason === sdk.ResultReason.TranslatingSpeech) emit(e, false);
      };
      rec.recognized = (_s: Recognizer, e: TranslationRecognitionEventArgs) => {
        if (e.result.reason === sdk.ResultReason.TranslatedSpeech) emit(e, true);
        flushSynthChunks();
      };
      rec.canceled = (_s: Recognizer, e: TranslationRecognitionCanceledEventArgs) => {
        if (e.reason === sdk.CancellationReason.Error) {
          onErrorRef.current?.(e.errorDetails || "Live translation stopped unexpectedly.");
        }
      };
      rec.startContinuousRecognitionAsync(
        () => {},
        (err: string) => {
          // Live Interpreter needs the v2 endpoint and is not enabled on every
          // Azure resource or region. Rather than leaving the call with no
          // translation at all, retry once on the classic path — which is the
          // behaviour this app shipped with — and only surface an error if
          // that fails too.
          if (useLive) {
            try {
              rec.close();
            } catch {
              /* nothing to close */
            }
            recognizersRef.current = recognizersRef.current.filter((r) => r !== rec);
            startRecognizerRef.current?.(sdk, token, region, who, makeAudio, endpoint, false);
            return;
          }
          onErrorRef.current?.(`Live translation could not start (${err}).`);
        },
      );
      recognizersRef.current.push(rec);
    },
    [sendSignal, upsertCaption, dubForAgent, dubForGuest, enqueueDub, sendDubToGuest],
  );

  // `startRecognizer` retries itself on the classic path when Live Interpreter
  // fails to start, which it cannot do by name inside its own definition.
  const startRecognizerRef = useRef<typeof startRecognizer | null>(null);
  startRecognizerRef.current = startRecognizer;

  /** The guest joined: create the peer, add our mic, send the offer. */
  const beginWebRtc = useCallback(
    async (sdk: Sdk, token: string, region: string) => {
      if (offerSentRef.current) return; // a repeated "join" ping — already handled
      offerSentRef.current = true;
      const mySession = sessionRef.current;
      setStatus("connecting");

      const peer = new RTCPeerConnection(rtcConfigRef.current);
      peerRef.current = peer;
      // Carries synthesized speech (agent's words in the guest's language).
      dataChannelRef.current = peer.createDataChannel(TTS_CHANNEL_LABEL);
      for (const track of micStreamRef.current!.getTracks()) {
        peer.addTrack(track, micStreamRef.current!);
      }
      peer.onicecandidate = (e) => {
        if (e.candidate) sendSignal({ kind: "ice", candidate: e.candidate.toJSON() });
      };
      let guestAudioStarted = false;
      peer.ontrack = (e) => {
        if (sessionRef.current !== mySession) return;
        const remote = e.streams[0] ?? new MediaStream([e.track]);
        setRemoteStream(remote);
        setStatus("live");
        // `ontrack` fires once per track (audio and, on video calls, video) —
        // the audio plumbing below must run exactly once.
        if (e.track.kind !== "audio" || guestAudioStarted) return;
        guestAudioStarted = true;
        const remoteAudio = new MediaStream(remote.getAudioTracks());
        remoteAudioStreamRef.current = remoteAudio;
        // Hear the guest via a DOM-attached element so browser AEC tracks playout.
        const audioEl = document.createElement("audio");
        audioEl.style.display = "none";
        audioEl.autoplay = true;
        audioEl.setAttribute("playsinline", "true");
        audioEl.srcObject = remoteAudio;
        document.body.appendChild(audioEl);
        void audioEl.play().catch(() => {});
        remoteAudioElRef.current = audioEl;
        // The guest's own voice is what gets ducked while their words play
        // back in the agent's language.
        dubQueueRef.current!.attachRawAudio(audioEl);
        // Understand the guest: their audio goes into its own recognizer.
        startRecognizer(
          sdk,
          token,
          region,
          "guest",
          () => sdk.AudioConfig.fromStreamInput(remoteAudio),
          // Read from the context rather than closing over `start()`'s locals:
          // this fires whenever the guest's track arrives, which may be after
          // a token renewal has already refreshed the context.
          sdkCtxRef.current?.endpoint ?? "",
          sdkCtxRef.current?.liveInterpreter ?? false,
        );
      };
      peer.onconnectionstatechange = () => {
        if (sessionRef.current !== mySession) return;
        if (peer.connectionState === "connected") {
          if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
          }
        } else if (peer.connectionState === "disconnected") {
          if (!disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              disconnectTimerRef.current = null;
              if (sessionRef.current === mySession && peer.connectionState === "disconnected") {
                peer.restartIce?.();
              }
            }, 3000);
          }
        } else if (peer.connectionState === "failed") {
          onErrorRef.current?.(
            "The audio connection failed — the guest's network may block direct calls.",
          );
          hangup(true);
        }
      };

      const offer = await peer.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: videoRef.current,
      });
      await peer.setLocalDescription(offer);
      if (sessionRef.current !== mySession) return;
      sendSignal({ kind: "offer", sdp: offer.sdp!, video: videoRef.current });
    },
    [sendSignal, startRecognizer, hangup],
  );

  /** Agent presses "Start call": grab mic, open channel, wait for the guest. */
  const start = useCallback(async () => {
    const mySession = ++sessionRef.current;
    const stillCurrent = () => sessionRef.current === mySession;
    setCaptions([]);
    claimMicrophone(releaseSelfRef.current!);

    try {
      const rawMic = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CAPTURE_CONSTRAINTS,
        video: videoRef.current,
      });
      if (!stillCurrent()) {
        rawMic.getTracks().forEach((t) => t.stop());
        return;
      }
      rawMicStreamRef.current = rawMic;
      const proc = createNoiseReducedMicStream(rawMic, { enabled: noiseReductionRef.current });
      noiseProcessorRef.current = proc;
      const mic = proc.stream;
      micStreamRef.current = mic;
      setLocalStream(mic);

      const [sdk, { token, region, endpoint, liveInterpreter }, rtcConfig] = await Promise.all([
        import("microsoft-cognitiveservices-speech-sdk"),
        getAzureSpeechToken({ data: {} }),
        fetchRtcConfig(),
      ]);
      if (!stillCurrent()) return;
      sdkCtxRef.current = { sdk, token, region, endpoint, liveInterpreter };
      rtcConfigRef.current = rtcConfig;

      // Azure auth tokens expire after ~10 minutes; renew every 8 so a long
      // call never loses recognition/synthesis mid-sentence. A failed renew
      // keeps the old token — the next tick simply tries again.
      if (tokenRenewTimerRef.current) clearInterval(tokenRenewTimerRef.current);
      tokenRenewTimerRef.current = setInterval(
        () => {
          void (async () => {
            try {
              const { token: fresh } = await getAzureSpeechToken({ data: {} });
              if (!stillCurrent()) return;
              if (sdkCtxRef.current) sdkCtxRef.current.token = fresh;
              for (const rec of recognizersRef.current) rec.authorizationToken = fresh;
              for (const synth of synthsRef.current.values()) synth.authorizationToken = fresh;
            } catch {
              /* transient — retried on the next tick */
            }
          })();
        },
        8 * 60 * 1000,
      );

      // The agent's own mic feeds its recognizer from the same MediaStream
      // WebRTC uses, so there is exactly one capture. The recognizer only
      // ever sees the audio track, even on video calls.
      startRecognizer(
        sdk,
        token,
        region,
        "agent",
        () => sdk.AudioConfig.fromStreamInput(new MediaStream(mic.getAudioTracks())),
        endpoint,
        liveInterpreter,
      );

      const channel = supabase.channel(`${CALL_CHANNEL_PREFIX}${roomId}`, {
        config: { broadcast: { self: false } },
      });
      channelRef.current = channel;
      channel.on("broadcast", { event: "signal" }, ({ payload }) => {
        if (!stillCurrent()) return;
        const signal = payload as CallSignal;
        // Always hand over the freshest token — the guest may join long
        // after `start()`, past the first token's ~10-minute lifetime.
        if (signal.kind === "join")
          void beginWebRtc(sdk, sdkCtxRef.current?.token ?? token, region);
        else if (signal.kind === "answer") {
          const peer = peerRef.current;
          if (!peer) return;
          void (async () => {
            await peer.setRemoteDescription({ type: "answer", sdp: signal.sdp });
            const queued = pendingIceRef.current.splice(0);
            for (const c of queued) {
              await peer.addIceCandidate(c).catch(() => {});
            }
          })();
        } else if (signal.kind === "ice") {
          const peer = peerRef.current;
          if (peer && peer.remoteDescription) {
            void peer.addIceCandidate(signal.candidate).catch(() => {});
          } else {
            pendingIceRef.current.push(signal.candidate);
          }
        } else if (signal.kind === "hangup" && signal.by === "guest") {
          onErrorRef.current?.("The guest left the call.");
          hangup(false);
        }
      });
      await new Promise<void>((resolve, reject) => {
        channel.subscribe((s) => {
          if (s === "SUBSCRIBED") resolve();
          if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") reject(new Error("signalling failed"));
        });
      });
      if (!stillCurrent()) return;
      setStatus("waiting");
    } catch (e) {
      if (!stillCurrent()) return;
      const raw = e instanceof Error ? e.message : "Could not start the call.";
      onErrorRef.current?.(
        /permission|notallowed|denied/i.test(raw)
          ? "Microphone access denied. Allow microphone access for this site, then try again."
          : raw,
      );
      hangup(false);
      setStatus("idle");
    }
  }, [roomId, beginWebRtc, startRecognizer, hangup]);

  const toggleMute = useCallback(() => {
    const mic = micStreamRef.current;
    if (!mic) return;
    const next = !muted;
    rawMicStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    mic.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (!next && !dubPlayingRef.current) {
      noiseProcessorRef.current?.setHalfDuplexMuted(false);
    }
    setMuted(next);
  }, [muted]);

  const toggleNoiseReduction = useCallback(() => {
    setNoiseReduction((prev) => {
      const next = !prev;
      noiseProcessorRef.current?.setNoiseReduction(next);
      return next;
    });
  }, []);

  const toggleMuteOriginalOnDub = useCallback(() => {
    setMuteOriginalOnDub((prev) => {
      const next = !prev;
      dubQueueRef.current?.setDuckVolume(next ? 0 : DUCKED_VOLUME);
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    const mic = micStreamRef.current;
    if (!mic) return;
    const next = !cameraOff;
    mic.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCameraOff(next);
  }, [cameraOff]);

  const toggleVoice = useCallback(() => {
    setVoiceOn((v) => {
      if (v) {
        if (dubTailTimerRef.current) {
          clearTimeout(dubTailTimerRef.current);
          dubTailTimerRef.current = null;
        }
        dubPlayingRef.current = false;
        stopSpeaking();
        stopLocalDub();
        if (!mutedRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(false);
      }
      return !v;
    });
  }, [stopLocalDub]);

  const end = useCallback(() => hangup(true), [hangup]);

  /** Tell the guest the call is (no longer) being recorded. */
  const notifyRecording = useCallback(
    (on: boolean) => sendSignal({ kind: "recording", on }),
    [sendSignal],
  );

  /**
   * Mid-call language switch: tear down both recognizers and rebuild them
   * with the current locales. Captions keep flowing; the WebRTC audio path
   * is untouched. Synthesizers are per-target and created lazily, so new
   * targets simply get a new synthesizer on the next phrase.
   */
  const restartRecognizers = useCallback(() => {
    const ctx = sdkCtxRef.current;
    if (!ctx) return;
    for (const rec of recognizersRef.current) {
      try {
        rec.stopContinuousRecognitionAsync(
          () => rec.close(),
          () => rec.close(),
        );
      } catch {
        /* already gone */
      }
    }
    recognizersRef.current = [];
    if (micStreamRef.current) {
      startRecognizer(
        ctx.sdk,
        ctx.token,
        ctx.region,
        "agent",
        () =>
          ctx.sdk.AudioConfig.fromStreamInput(
            new MediaStream(micStreamRef.current!.getAudioTracks()),
          ),
        ctx.endpoint,
        ctx.liveInterpreter,
      );
    }
    if (remoteAudioStreamRef.current) {
      startRecognizer(
        ctx.sdk,
        ctx.token,
        ctx.region,
        "guest",
        () => ctx.sdk.AudioConfig.fromStreamInput(remoteAudioStreamRef.current!),
        ctx.endpoint,
        ctx.liveInterpreter,
      );
    }
  }, [startRecognizer]);

  return {
    status,
    captions,
    muted,
    cameraOff,
    voiceOn,
    noiseReduction,
    muteOriginalOnDub,
    localStream,
    remoteStream,
    start,
    end,
    toggleMute,
    toggleCamera,
    toggleVoice,
    toggleNoiseReduction,
    toggleMuteOriginalOnDub,
    notifyRecording,
    restartRecognizers,
  };
}
