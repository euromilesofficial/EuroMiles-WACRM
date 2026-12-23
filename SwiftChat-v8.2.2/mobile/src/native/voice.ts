/**
 * Single expo-audio wrapper (expo-av was removed from the Expo SDK).
 * Every recorder / player in the app goes through here.
 */
import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';

export type Recording = {
  stop: () => Promise<{ uri: string; durationMs: number; mimeType: string }>;
  cancel: () => Promise<void>;
};

export async function startRecording(): Promise<Recording> {
  const perm = await requestRecordingPermissionsAsync();
  if (!perm.granted) throw new Error('Microphone permission denied');
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const rec = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
  await rec.prepareToRecordAsync();
  rec.record();
  const startedAt = Date.now();
  return {
    stop: async () => {
      await rec.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = rec.uri;
      if (!uri) throw new Error('Recording had no URI');
      const mime = uri.endsWith('.m4a') ? 'audio/m4a' : uri.endsWith('.mp4') ? 'audio/mp4' : 'audio/mpeg';
      return { uri, durationMs: Date.now() - startedAt, mimeType: mime };
    },
    cancel: async () => {
      await rec.stop().catch(() => {});
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    },
  };
}

export type Playback = { stop: () => void };

export function playAudio(uri: string, onEnd?: () => void): Playback {
  const player: AudioPlayer = createAudioPlayer({ uri });
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    sub.remove();
    player.remove();
  };
  const sub = player.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish) {
      release();
      onEnd?.();
    }
  });
  player.play();
  return { stop: release };
}
