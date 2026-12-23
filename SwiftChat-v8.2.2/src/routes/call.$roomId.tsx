/**
 * Public call page — /call/$roomId
 *
 * The guest half of a translated voice/video call (see
 * src/lib/calls/translated-call.ts for the architecture). This page is
 * deliberately dumb: it answers the agent's WebRTC offer, plays the agent's
 * audio/video, renders the captions the agent's side broadcasts, and — for
 * speech-to-speech — speaks the agent's translated phrases aloud with the
 * browser's own TTS. It never touches Azure and needs no account; the room
 * id in the URL is the only credential, known just to the two people on the
 * call.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createFileRoute } from "@tanstack/react-router";
import {
  AudioLines,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { BRAND_NAME } from "@/lib/branding/brand";
import { OG_IMAGE_URL } from "@/lib/marketing/landing-content";
import {
  CALL_CHANNEL_PREFIX,
  fetchRtcConfig,
  TTS_HEADER_PREFIX,
  type CallSignal,
  type CaptionEntry,
  AUDIO_CAPTURE_CONSTRAINTS,
  DUCKED_VOLUME,
  createDubQueue,
  createNoiseReducedMicStream,
  type DubQueue,
  type MicNoiseProcessor,
} from "@/lib/calls/translated-call";

/**
 * WhatsApp, Messenger and every other chat app build their own link card from
 * the page's OpenGraph tags. Without them an invite lands as a bare URL —
 * unconvincing, and easy to mistake for spam. Nothing here names the room:
 * the id is the call's only credential and must never reach a crawler.
 */
const CALL_OG_TITLE = "Join the call";
const CALL_OG_DESCRIPTION =
  "Tap to join a live voice or video call right in your browser — no app, no account, with live translation.";

export const Route = createFileRoute("/call/$roomId")({
  component: GuestCallPage,
  head: () => ({
    meta: [
      { title: CALL_OG_TITLE },
      { name: "description", content: CALL_OG_DESCRIPTION },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: CALL_OG_TITLE },
      { property: "og:description", content: CALL_OG_DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: BRAND_NAME },
      { property: "og:image", content: OG_IMAGE_URL },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: CALL_OG_TITLE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: CALL_OG_TITLE },
      { name: "twitter:description", content: CALL_OG_DESCRIPTION },
      { name: "twitter:image", content: OG_IMAGE_URL },
    ],
  }),
});

type GuestStatus = "idle" | "joining" | "live" | "ended" | "error";
type CallRoomErrorKey =
  | "callRoom.errors.micDenied"
  | "callRoom.errors.connectionFailed"
  | "callRoom.errors.channelFailed";

function GuestCallPage() {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const { roomId } = Route.useParams();
  const [status, setStatus] = useState<GuestStatus>("idle");
  const [errorKey, setErrorKey] = useState<CallRoomErrorKey | null>(null);
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [muted, setMuted] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [noiseReduction, setNoiseReduction] = useState(true);
  const [muteOriginalOnDub, setMuteOriginalOnDub] = useState(true);
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  // Consent notice: true while the agent's side is recording the call.
  const [recordingNotice, setRecordingNotice] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const micRef = useRef<MediaStream | null>(null);
  const rawMicRef = useRef<MediaStream | null>(null);
  const noiseProcessorRef = useRef<MicNoiseProcessor | null>(null);
  const dubTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const joinTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const noiseReductionRef = useRef(noiseReduction);
  noiseReductionRef.current = noiseReduction;

  // Azure-synthesized speech arrives from the agent's side as MP3 phrases
  // over a WebRTC data channel; a small sequential queue plays them so
  // phrases never talk over each other.
  // Sequential dub playback, ducking the agent's raw voice underneath — the
  // agent's side runs the identical queue. See `createDubQueue`.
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
          if (voiceOnRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(true);
        } else {
          dubTailTimerRef.current = setTimeout(() => {
            dubTailTimerRef.current = null;
            if (!mutedRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(false);
          }, 250);
        }
      },
    });
  }

  const stopDub = useCallback(() => dubQueueRef.current!.stop(), []);
  const enqueueDub = useCallback((audioData: ArrayBuffer) => {
    dubQueueRef.current!.enqueue(audioData);
  }, []);

  const cleanup = useCallback(
    (notifyAgent: boolean) => {
      if (joinTimerRef.current) {
        clearInterval(joinTimerRef.current);
        joinTimerRef.current = null;
      }
      if (notifyAgent) {
        void channelRef.current?.send({
          type: "broadcast",
          event: "signal",
          payload: { kind: "hangup", by: "guest" } satisfies CallSignal,
        });
      }
      if (dubTailTimerRef.current) {
        clearTimeout(dubTailTimerRef.current);
        dubTailTimerRef.current = null;
      }
      pendingIceRef.current = [];
      stopDub();
      peerRef.current?.close();
      peerRef.current = null;
      noiseProcessorRef.current?.cleanup();
      noiseProcessorRef.current = null;
      rawMicRef.current?.getTracks().forEach((t) => t.stop());
      rawMicRef.current = null;
      micRef.current?.getTracks().forEach((t) => t.stop());
      micRef.current = null;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = null;
        remoteAudioRef.current.remove();
        remoteAudioRef.current = null;
      }
      dubQueueRef.current?.attachRawAudio(null);
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      setRemoteStream(null);
      setLocalStream(null);
    },
    [stopDub],
  );

  useEffect(() => () => cleanup(true), [cleanup]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);
  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  // Call timer.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (status !== "live") return;
    const startedAt = Date.now();
    const timerId = setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => clearInterval(timerId);
  }, [status]);
  const numFmt = new Intl.NumberFormat(i18n.language || "en", {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  const timer = `${numFmt.format(Math.floor(elapsed / 60))}:${numFmt.format(elapsed % 60)}`;

  // A long unanswered wait usually means this link is from an older call
  // attempt (the other side restarted theirs) — say so instead of spinning.
  const [waitingLong, setWaitingLong] = useState(false);
  useEffect(() => {
    setWaitingLong(false);
    if (status !== "joining") return;
    const timerId = setTimeout(() => setWaitingLong(true), 20_000);
    return () => clearTimeout(timerId);
  }, [status]);

  // The link carries an advisory `exp` timestamp (see callRoomUrl). A link
  // opened past it gets a clear "expired" screen instead of an endless
  // spinner — but a call that is already live is never cut off by it.
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (status === "live" || status === "ended") return;
    const exp = Number(new URLSearchParams(window.location.search).get("exp") ?? "");
    if (!Number.isFinite(exp) || exp <= 0) return;
    const check = () => {
      if (Date.now() > exp) setExpired(true);
    };
    check();
    const timerId = setInterval(check, 30_000);
    return () => clearInterval(timerId);
  }, [status]);

  // Expiring while still announcing "join" stops the loop and releases the
  // mic — the agent is clearly not coming to this room anymore.
  useEffect(() => {
    if (!expired || status !== "joining") return;
    cleanup(true);
    setStatus("idle");
  }, [expired, status, cleanup]);

  const join = useCallback(async () => {
    setStatus("joining");
    setErrorKey(null);
    let rawMic: MediaStream;
    try {
      rawMic = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CAPTURE_CONSTRAINTS });
    } catch {
      setStatus("error");
      setErrorKey("callRoom.errors.micDenied");
      return;
    }
    rawMicRef.current = rawMic;
    const proc = createNoiseReducedMicStream(rawMic, { enabled: noiseReductionRef.current });
    noiseProcessorRef.current = proc;
    micRef.current = proc.stream;

    // STUN + Cloudflare TURN (when configured) — fetched up front so the
    // peer can relay through strict NATs. Falls back to STUN-only.
    const rtcConfig = await fetchRtcConfig();

    const channel = supabase.channel(`${CALL_CHANNEL_PREFIX}${roomId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    const answerOffer = async (sdp: string, video: boolean) => {
      if (peerRef.current) return; // repeated offer — already answering
      setIsVideoCall(video);
      // On a video call, add our camera alongside the mic (best effort — an
      // audio-only guest is still a valid participant if the camera fails).
      if (video) {
        try {
          const cam = await navigator.mediaDevices.getUserMedia({ video: true });
          cam.getVideoTracks().forEach((t) => micRef.current?.addTrack(t));
        } catch {
          /* no camera — carry on with audio */
        }
      }
      const localMedia = micRef.current!;
      setLocalStream(localMedia);

      const peer = new RTCPeerConnection(rtcConfig);
      peerRef.current = peer;
      for (const track of localMedia.getTracks()) peer.addTrack(track, localMedia);
      peer.onicecandidate = (e) => {
        if (e.candidate) {
          void channel.send({
            type: "broadcast",
            event: "signal",
            payload: { kind: "ice", candidate: e.candidate.toJSON() } satisfies CallSignal,
          });
        }
      };
      // Synthesized speech (the agent's words, dubbed into our language).
      peer.ondatachannel = (e) => {
        const dc = e.channel;
        dc.binaryType = "arraybuffer";
        let expected = 0;
        let received: Uint8Array[] = [];
        let receivedBytes = 0;
        dc.onmessage = (msg) => {
          if (typeof msg.data === "string") {
            if (msg.data.startsWith(TTS_HEADER_PREFIX)) {
              expected = Number(msg.data.slice(TTS_HEADER_PREFIX.length)) || 0;
              received = [];
              receivedBytes = 0;
            }
            return;
          }
          if (!expected) return;
          const chunk = new Uint8Array(msg.data as ArrayBuffer);
          received.push(chunk);
          receivedBytes += chunk.byteLength;
          if (receivedBytes >= expected) {
            const full = new Uint8Array(receivedBytes);
            let offset = 0;
            for (const part of received) {
              full.set(part, offset);
              offset += part.byteLength;
            }
            expected = 0;
            received = [];
            if (voiceOnRef.current) enqueueDub(full.buffer);
          }
        };
      };

      let audioStarted = false;
      peer.ontrack = (e) => {
        const remote = e.streams[0] ?? new MediaStream([e.track]);
        setRemoteStream(remote);
        setStatus("live");
        if (e.track.kind !== "audio" || audioStarted) return;
        audioStarted = true;
        const audioEl = document.createElement("audio");
        audioEl.style.display = "none";
        audioEl.autoplay = true;
        audioEl.setAttribute("playsinline", "true");
        audioEl.srcObject = new MediaStream(remote.getAudioTracks());
        document.body.appendChild(audioEl);
        void audioEl.play().catch(() => {});
        remoteAudioRef.current = audioEl;
        // The agent's own voice is what gets ducked while their words play
        // back in this guest's language.
        dubQueueRef.current!.attachRawAudio(audioEl);
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed") {
          cleanup(true);
          setStatus("error");
          setErrorKey("callRoom.errors.connectionFailed");
        }
      };
      await peer.setRemoteDescription({ type: "offer", sdp });
      const queuedIce = pendingIceRef.current.splice(0);
      for (const c of queuedIce) {
        await peer.addIceCandidate(c).catch(() => {});
      }
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      void channel.send({
        type: "broadcast",
        event: "signal",
        payload: { kind: "answer", sdp: answer.sdp! } satisfies CallSignal,
      });
    };

    channel.on("broadcast", { event: "signal" }, ({ payload }) => {
      const signal = payload as CallSignal;
      if (signal.kind === "offer") {
        if (joinTimerRef.current) {
          clearInterval(joinTimerRef.current);
          joinTimerRef.current = null;
        }
        void answerOffer(signal.sdp, !!signal.video);
      } else if (signal.kind === "ice") {
        const peer = peerRef.current;
        if (peer && peer.remoteDescription) {
          void peer.addIceCandidate(signal.candidate).catch(() => {});
        } else {
          pendingIceRef.current.push(signal.candidate);
        }
      } else if (signal.kind === "hangup" && signal.by === "agent") {
        cleanup(false);
        setStatus("ended");
      } else if (signal.kind === "recording") {
        setRecordingNotice(signal.on);
      } else if (signal.kind === "caption") {
        setCaptions((prev) => {
          const i = prev.findIndex((c) => c.id === signal.id);
          const entry: CaptionEntry = {
            id: signal.id,
            who: signal.who,
            original: signal.original,
            translated: signal.translated,
            final: signal.final,
          };
          if (i === -1) return [...prev.slice(-80), entry];
          const next = prev.slice();
          next[i] = entry;
          return next;
        });
      }
    });

    channel.subscribe((s) => {
      if (s === "SUBSCRIBED") {
        // Keep announcing until the agent's offer arrives — the agent may
        // still be opening their side of the call.
        const announce = () => {
          void channel.send({
            type: "broadcast",
            event: "signal",
            payload: { kind: "join" } satisfies CallSignal,
          });
        };
        announce();
        joinTimerRef.current = setInterval(announce, 2000);

        // The broadcast above only rings an inbox tab that is open and
        // listening. This also pushes an OS-level notification so the agent is
        // reached with the tab backgrounded or closed. Fire-and-forget: push is
        // an enhancement and must never delay or block joining the call.
        void (async () => {
          try {
            const { notifyIncomingCall } = await import("@/lib/push/push.functions");
            await notifyIncomingCall({ data: { room_id: roomId } });
          } catch {
            /* the in-tab ring still works */
          }
        })();
      } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
        cleanup(false);
        setStatus("error");
        setErrorKey("callRoom.errors.channelFailed");
      }
    });
  }, [roomId, cleanup, enqueueDub]);

  const toggleMute = () => {
    const mic = micRef.current;
    if (!mic) return;
    const next = !muted;
    rawMicRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    mic.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMuted(next);
  };

  const toggleVoice = () => {
    setVoiceOn((v) => {
      if (v) {
        stopDub();
        if (!mutedRef.current) noiseProcessorRef.current?.setHalfDuplexMuted(false);
      }
      return !v;
    });
  };

  const toggleNoiseReduction = () => {
    setNoiseReduction((prev) => {
      const next = !prev;
      noiseProcessorRef.current?.setNoiseReduction(next);
      return next;
    });
  };

  const toggleMuteOriginalOnDub = () => {
    setMuteOriginalOnDub((prev) => {
      const next = !prev;
      dubQueueRef.current?.setDuckVolume(next ? 0 : DUCKED_VOLUME);
      return next;
    });
  };

  const leave = () => {
    cleanup(true);
    setStatus("ended");
  };

  // Subtitle overlay: the last phrase from each side.
  const lastAgent = [...captions].reverse().find((c) => c.who === "agent");
  const lastGuest = [...captions].reverse().find((c) => c.who === "guest");
  const hasRemoteVideo = isVideoCall && !!remoteStream?.getVideoTracks().length;
  const linkExpired = expired && (status === "idle" || status === "joining");

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-b from-zinc-900 via-zinc-950 to-black text-zinc-100">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-(--brand-soft) blur-[120px]" />

      {/* Recording consent notice — a small corner badge, not a banner */}
      {recordingNotice && status === "live" && (
        <div
          title={t("callRoom.recordingBadgeTitle")}
          className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-1 text-xs font-medium text-white shadow-lg backdrop-blur"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          {t("callRoom.recordingBadge")}
        </div>
      )}

      {/* Stage */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {hasRemoteVideo ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            // The call's audio already plays through a dedicated element;
            // an unmuted video would double it (echo).
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="relative">
              {status === "live" && (
                <>
                  <span className="absolute inset-0 -m-4 animate-ping rounded-full bg-emerald-500/20" />
                  <span className="absolute inset-0 -m-8 animate-pulse rounded-full bg-(--brand-soft)" />
                </>
              )}
              <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-(--brand-soft) ring-4 ring-white/10 shadow-2xl">
                <Phone className="h-10 w-10 text-emerald-400" />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white">
                {linkExpired && t("callRoom.status.expiredTitle")}
                {!linkExpired && status === "idle" && t("callRoom.status.idleTitle")}
                {!linkExpired && status === "joining" && t("callRoom.status.connectingTitle")}
                {status === "live" && t("callRoom.status.liveTitle")}
                {status === "ended" && t("callRoom.status.endedTitle")}
                {status === "error" && t("common:status.somethingWrong")}
              </h1>
              <p className="mt-1 flex items-center justify-center gap-2 text-base text-zinc-400">
                {linkExpired && t("callRoom.status.expiredBody")}
                {!linkExpired && status === "idle" && t("callRoom.status.idleBody")}
                {!linkExpired && status === "joining" && (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
                    {t("callRoom.status.connectingBody")}
                  </>
                )}
                {status === "live" && (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> {timer}
                  </>
                )}
                {status === "ended" && t("callRoom.status.endedBody")}
              </p>
              {!linkExpired && status === "joining" && waitingLong && (
                <p className="mt-2 max-w-xs text-xs text-zinc-500">
                  {t("callRoom.status.waitingLong")}
                </p>
              )}
            </div>
            {errorKey && (
              <p className="max-w-sm rounded-lg bg-red-500/10 px-4 py-2 text-base text-red-300">
                {t(errorKey)}
              </p>
            )}
            {status === "idle" && !linkExpired && (
              <button
                type="button"
                onClick={() => void join()}
                className="flex h-12 items-center gap-2 rounded-full bg-emerald-600 px-8 text-base font-semibold text-white shadow-lg transition hover:bg-emerald-500 active:scale-95"
              >
                <Phone className="h-4 w-4" /> {t("callRoom.actions.join")}
              </button>
            )}
          </div>
        )}

        {/* Video-call chip + local preview */}
        {hasRemoteVideo && (
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> {timer}
          </div>
        )}
        {isVideoCall && localStream && localStream.getVideoTracks().length > 0 && (
          <div className="absolute bottom-24 right-4 h-28 w-44 overflow-hidden rounded-xl border border-white/15 bg-black/60 shadow-2xl">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full scale-x-[-1] object-cover"
            />
          </div>
        )}
        {isVideoCall && localStream && localStream.getVideoTracks().length === 0 && (
          <div className="absolute bottom-24 right-4 flex h-28 w-44 items-center justify-center rounded-xl border border-white/15 bg-black/60 text-xs text-zinc-400 shadow-2xl">
            <VideoOff className="mr-1.5 h-4 w-4" /> {t("callRoom.noCamera")}
          </div>
        )}

        {/* Subtitle overlay — the guest reads the agent's words in the
            guest's own language, and their own words as spoken. */}
        {(lastAgent || lastGuest) && status === "live" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-col items-center gap-1.5 px-6">
            {lastAgent && (
              <p className="max-w-2xl rounded-xl bg-black/60 px-4 py-2 text-center text-base text-white backdrop-blur">
                <span className="mr-1.5 font-semibold uppercase text-[11px] text-emerald-400">
                  {t("callRoom.them")}
                </span>
                {lastAgent.translated || lastAgent.original}
              </p>
            )}
            {lastGuest && (
              <p className="max-w-2xl rounded-xl bg-black/40 px-4 py-1.5 text-center text-xs text-zinc-300 backdrop-blur">
                <span className="mr-1.5 font-semibold uppercase text-[11px] text-sky-400">
                  {t("callRoom.you")}
                </span>
                {lastGuest.original}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Control bar */}
      {(status === "live" || status === "joining") && (
        <div className="relative z-10 flex items-center justify-center px-4 pb-6 pt-2">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? t("callRoom.controls.unmute") : t("callRoom.controls.mute")}
              aria-label={muted ? t("callRoom.controls.unmute") : t("callRoom.controls.mute")}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95",
                muted ? "bg-white text-zinc-900" : "bg-white/10 text-white hover:bg-white/20",
              )}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={toggleNoiseReduction}
              title={
                noiseReduction
                  ? t("callRoom.controls.noiseReducerOn")
                  : t("callRoom.controls.noiseReducerOff")
              }
              aria-label={
                noiseReduction
                  ? t("callRoom.controls.noiseReducerOn")
                  : t("callRoom.controls.noiseReducerOff")
              }
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95",
                noiseReduction
                  ? "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                  : "bg-white/10 text-zinc-400 hover:bg-white/20",
              )}
            >
              <AudioLines className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleVoice}
              title={voiceOn ? t("callRoom.controls.voiceOn") : t("callRoom.controls.voiceOff")}
              aria-label={t("callRoom.controls.toggleVoiceAriaLabel")}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95",
                !voiceOn ? "bg-white text-zinc-900" : "bg-white/10 text-white hover:bg-white/20",
              )}
            >
              {voiceOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
            {voiceOn && (
              <button
                type="button"
                onClick={toggleMuteOriginalOnDub}
                title={
                  muteOriginalOnDub
                    ? t("callRoom.controls.muteOriginalOn")
                    : t("callRoom.controls.muteOriginalOff")
                }
                aria-label={
                  muteOriginalOnDub
                    ? t("callRoom.controls.muteOriginalOn")
                    : t("callRoom.controls.muteOriginalOff")
                }
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95",
                  muteOriginalOnDub
                    ? "bg-white/10 text-white hover:bg-white/20"
                    : "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30",
                )}
              >
                <Volume1 className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={leave}
              title={t("callRoom.controls.leave")}
              aria-label={t("callRoom.controls.leave")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition hover:bg-red-500 active:scale-95"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
