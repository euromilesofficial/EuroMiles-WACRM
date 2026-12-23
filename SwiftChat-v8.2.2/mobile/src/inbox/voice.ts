/**
 * Voice notes for conversations. Produces an m4a/aac file that Supabase
 * Storage accepts; the backend transcodes per provider as needed.
 */
import { File } from 'expo-file-system';
import { supabase } from '@/api/supabase';
import { startRecording as startRec, type Recording } from '@/native/voice';
import { useAppStore } from '@/stores/appStore';

let current: Recording | null = null;

export async function startRecording() {
  current = await startRec();
}

export async function stopRecording(): Promise<{ uri: string; durationMs: number } | null> {
  if (!current) return null;
  const rec = current;
  current = null;
  const { uri, durationMs } = await rec.stop();
  return { uri, durationMs };
}

export async function cancelRecording() {
  if (!current) return;
  await current.cancel();
  current = null;
}

export async function uploadVoiceNote(
  uri: string,
  conversationId: string,
  workspaceId?: string | null,
) {
  const file = new File(uri);
  if (!file.exists) throw new Error('Recording file missing');

  let wsId = workspaceId ?? useAppStore.getState().activeWorkspace;
  if (!wsId) {
    const { data: convo } = await supabase
      .from('conversations')
      .select('workspace_id')
      .eq('id', conversationId)
      .maybeSingle();
    wsId = (convo as { workspace_id?: string | null } | null)?.workspace_id ?? null;
  }
  if (!wsId) throw new Error('No active workspace for attachment upload');

  const bytes = await file.bytes();
  const path = `${wsId}/voice/${conversationId}/${Date.now()}.m4a`;
  const { error } = await supabase.storage.from('attachments').upload(path, bytes, {
    contentType: 'audio/mp4',
    upsert: false,
  });
  if (error) throw error;
  const { data: signed } = await supabase.storage
    .from('attachments')
    .createSignedUrl(path, 60 * 60 * 24 * 7);
  const url =
    signed?.signedUrl ?? supabase.storage.from('attachments').getPublicUrl(path).data.publicUrl;
  return { url, path, size_bytes: file.size ?? 0 };
}
