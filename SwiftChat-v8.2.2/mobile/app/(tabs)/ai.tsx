/**
 * SwiftChat AI Assistant — mobile companion for the shared AI Provider Engine.
 * Freeform chat, voice input (speech-to-text), voice output (text-to-speech),
 * and quick tools: reply, summary, CRM summary, insights, meeting summary,
 * task suggestions, lead qualification, AI search, and NL commands.
 */
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { Text, TextInput } from "@/components/AppText";
import * as Haptics from "expo-haptics";
import { startRecording, playAudio, type Recording, type Playback } from "@/native/voice";
import * as FileSystem from "expo-file-system/legacy";
import { Screen } from "@/components/Screen";
import { RichText } from "@/components/RichText";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  FilterDropdown,
  Icon,
  IconBadge,
  IconButton,
  type FilterOption,
  type IconName,
} from "@/components/ui";
import { aiApi, synthesizeSpeech, transcribeAudio } from "@/api/ai";

type ChatMsg = { id: string; role: "user" | "assistant"; content: string; isError?: boolean };

const WELCOME_MSG: ChatMsg = {
  id: "sys",
  role: "assistant",
  content:
    "Hi, I'm your SwiftChat AI Assistant. Ask me anything — draft replies, summaries, insights, tasks, lead scoring, or use / for commands.",
};

const QUICK_TOOLS: Array<{
  label: string;
  subtitle: string;
  icon: IconName;
  prompt: string;
}> = [
  {
    label: "Search",
    subtitle: "Search workspace records",
    icon: "search",
    prompt: "/search ",
  },
  {
    label: "Command",
    subtitle: "Run a natural-language action",
    icon: "flash-outline",
    prompt: "/Create a task to ",
  },
  {
    label: "Meeting notes",
    subtitle: "Summarize notes & next steps",
    icon: "document-text-outline",
    prompt: "Summarize this meeting:\n",
  },
  {
    label: "Ideas",
    subtitle: "Suggest tasks for active deals",
    icon: "bulb-outline",
    prompt: "Suggest 5 tasks for my top deals this week",
  },
];

function ThinkingBubble() {
  const t = useTheme();
  const [dots] = useState(() => [
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]);

  useEffect(() => {
    const anims = dots.map((val, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(idx * 140),
          Animated.timing(val, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 360,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay((2 - idx) * 140),
        ]),
      ),
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [dots]);

  return (
    <View style={{ alignItems: "flex-start", marginBottom: t.spacing.md }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          backgroundColor: t.colors.card,
          borderWidth: 1,
          borderColor: t.colors.border,
          paddingHorizontal: t.spacing.md,
          paddingVertical: t.spacing.sm + 2,
          borderRadius: t.radius.lg,
          borderTopLeftRadius: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {dots.map((anim, i) => (
            <Animated.View
              key={i}
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: t.colors.primary,
                opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
                transform: [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -2],
                    }),
                  },
                ],
              }}
            />
          ))}
        </View>
        <Text style={[t.typography.small, { color: t.colors.mutedFg, letterSpacing: 0 }]}>
          Thinking…
        </Text>
      </View>
    </View>
  );
}

export default function AIAssistantScreen() {
  const t = useTheme();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MSG]);
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [speakingLoading, setSpeakingLoading] = useState<string | null>(null);
  const soundRef = useRef<Playback | null>(null);
  const listRef = useRef<FlatList<ChatMsg>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    return () => {
      soundRef.current?.stop();
      soundRef.current = null;
    };
  }, []);

  const send = useCallback(
    async (text: string, opts: { asCommand?: boolean; asSearch?: boolean } = {}) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;
      const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: "user", content: trimmed };
      setMessages((m) => [...m, userMsg]);
      setInput("");
      setBusy(true);
      try {
        let assistantContent = "";
        if (opts.asSearch) {
          const r = await aiApi.search(trimmed);
          const groups = Object.entries(r.results)
            .map(([k, v]) => (v.length ? `*${k}* (${v.length})` : ""))
            .filter(Boolean)
            .join(" · ");
          assistantContent = `${r.commentary || "Results:"}${groups ? `\n\n${groups}` : ""}`;
        } else if (opts.asCommand) {
          const r = await aiApi.command(trimmed);
          assistantContent = `Command:\n${r.content}`;
        } else {
          const history = [...messages, userMsg]
            .filter((m) => m.id !== "sys" && !m.isError)
            .map((m) => ({ role: m.role, content: m.content }));
          const r = await aiApi.chat(history);
          assistantContent = r.content;
        }
        setMessages((m) => [
          ...m,
          { id: `a-${Date.now()}`, role: "assistant", content: assistantContent },
        ]);
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "AI request failed";
        setMessages((m) => [
          ...m,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: msg,
            isError: true,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, messages],
  );

  const handleSendInput = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || busy) return;
    if (trimmed.toLowerCase().startsWith("/search ")) {
      const query = trimmed.slice(8).trim();
      if (!query) return;
      void send(query, { asSearch: true });
      return;
    }
    if (trimmed.startsWith("/")) {
      const cmd = trimmed.slice(1).trim();
      if (!cmd || cmd.toLowerCase() === "search") return;
      void send(cmd, { asCommand: true });
      return;
    }
    void send(trimmed);
  }, [busy, input, send]);

  const startRec = useCallback(async () => {
    try {
      setRecording(await startRecording());
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Microphone unavailable";
      setMessages((m) => [
        ...m,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: msg,
          isError: true,
        },
      ]);
    }
  }, []);

  const stopRec = useCallback(async () => {
    if (!recording) return;
    setBusy(true);
    try {
      const { uri } = await recording.stop();
      setRecording(null);
      if (!uri) return;
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists || (info.size ?? 0) < 2048) throw new Error("Recording too short");
      const text = await transcribeAudio(uri, Platform.OS === "ios" ? "audio/mp4" : "audio/m4a");
      if (text) await send(text);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Speech transcription failed";
      setMessages((m) => [
        ...m,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: msg,
          isError: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }, [recording, send]);

  const speak = useCallback(
    async (msg: ChatMsg) => {
      try {
        if (soundRef.current) {
          soundRef.current.stop();
          soundRef.current = null;
        }
        if (speaking === msg.id) {
          setSpeaking(null);
          return;
        }
        setSpeaking(null);
        setSpeakingLoading(msg.id);
        const dataUri = await synthesizeSpeech(msg.content.slice(0, 4000));
        setSpeakingLoading(null);
        setSpeaking(msg.id);
        soundRef.current = playAudio(dataUri, () => setSpeaking(null));
      } catch (e) {
        setSpeakingLoading(null);
        setSpeaking(null);
        const errText = e instanceof Error ? e.message : "Text-to-speech failed";
        setMessages((m) => [
          ...m,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: errText,
            isError: true,
          },
        ]);
      }
    },
    [speaking],
  );

  const resetChat = useCallback(() => {
    if (busy) return;
    soundRef.current?.stop();
    soundRef.current = null;
    setSpeaking(null);
    setSpeakingLoading(null);
    setMessages([WELCOME_MSG]);
  }, [busy]);

  const renderItem = useCallback(
    ({ item }: { item: ChatMsg }) => {
      const mine = item.role === "user";
      const isErr = Boolean(item.isError);
      const bg = mine ? t.colors.primary : isErr ? t.colors.destructiveMuted : t.colors.card;
      const fg = mine ? t.colors.primaryFg : isErr ? t.colors.destructiveFg : t.colors.foreground;
      const borderColor = isErr ? t.colors.destructive : t.colors.border;
      const isSpeaking = speaking === item.id;
      const isSpeechLoading = speakingLoading === item.id;

      return (
        <View style={{ marginBottom: t.spacing.md, alignItems: mine ? "flex-end" : "flex-start" }}>
          <View
            style={{
              maxWidth: "86%",
              minWidth: 0,
              backgroundColor: bg,
              borderWidth: mine ? 0 : 1,
              borderColor,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: t.radius.lg,
              borderTopRightRadius: mine ? 4 : t.radius.lg,
              borderTopLeftRadius: mine ? t.radius.lg : 4,
            }}
          >
            {isErr ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 }}>
                <Icon name="alert-circle-outline" size="xs" color={fg} />
                <Text
                  style={{
                    color: fg,
                    fontSize: 15,
                    lineHeight: 21,
                    letterSpacing: 0,
                    flexShrink: 1,
                    minWidth: 0,
                  }}
                >
                  {item.content}
                </Text>
              </View>
            ) : mine ? (
              <Text
                style={{
                  color: fg,
                  fontSize: 15,
                  lineHeight: 21,
                  letterSpacing: 0,
                }}
              >
                {item.content}
              </Text>
            ) : (
              <RichText
                value={item.content}
                style={{ color: fg, fontSize: 15, lineHeight: 21, letterSpacing: 0 }}
                linkColor={t.colors.primary}
                selectable
              />
            )}
          </View>
          {!mine && !isErr && item.id !== "sys" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isSpeaking ? "Stop audio playback" : "Listen to response"}
              disabled={isSpeechLoading}
              onPress={() => void speak(item)}
              hitSlop={6}
              style={({ pressed }) => ({
                marginTop: 6,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                height: 28,
                paddingHorizontal: 10,
                borderRadius: t.radius.full,
                borderWidth: 1,
                borderColor: isSpeaking ? t.colors.brandBorder : t.colors.border,
                backgroundColor: pressed
                  ? t.colors.muted
                  : isSpeaking
                    ? t.colors.primaryMuted
                    : t.isDark
                      ? t.colors.surfaceLevel1
                      : t.colors.card,
                opacity: isSpeechLoading ? t.disabledOpacity : 1,
              })}
            >
              {isSpeechLoading ? (
                <ActivityIndicator size="small" color={t.colors.primary} />
              ) : (
                <Icon
                  name={isSpeaking ? "stop-circle" : "volume-medium-outline"}
                  size={14}
                  color={isSpeaking ? t.colors.primary : t.colors.mutedFg}
                />
              )}
              <Text
                style={{
                  color: isSpeaking ? t.colors.primary : t.colors.mutedFg,
                  fontSize: 12,
                  fontWeight: isSpeaking ? "600" : "500",
                  letterSpacing: 0,
                }}
              >
                {isSpeechLoading ? "Loading…" : isSpeaking ? "Stop" : "Listen"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      );
    },
    [t, speak, speaking, speakingLoading],
  );

  const toolOptions = useMemo<FilterOption<string>[]>(
    () =>
      QUICK_TOOLS.map((tool) => ({
        key: tool.label,
        label: tool.label,
        subtitle: tool.subtitle,
        icon: tool.icon,
      })),
    [],
  );

  const inp = t.components.input;
  const trimmedInput = input.trim();
  const canSend =
    trimmedInput.length > 0 && trimmedInput !== "/" && trimmedInput.toLowerCase() !== "/search";

  return (
    <Screen style={{ padding: 0 }}>
      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 }}>
          <IconBadge icon="sparkles" tone="purple" size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
              AI Assistant
            </Text>
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]} numberOfLines={1}>
              Draft replies, search CRM, or /commands
            </Text>
          </View>
          <Badge
            label={recording ? "Listening" : busy ? "Thinking" : "Ready"}
            tone={recording ? "destructive" : busy ? "primary" : "purple"}
            dot
            size="xs"
          />
          {messages.length > 1 ? (
            <IconButton
              icon="refresh-outline"
              label="New chat"
              tone="ghost"
              size="sm"
              disabled={busy}
              onPress={resetChat}
            />
          ) : null}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <FilterDropdown
            title="Quick AI tools"
            value=""
            placeholder="Quick tools & prompts"
            icon="flash-outline"
            iconColor={t.colors.primary}
            trailingIcon="chevron"
            height={38}
            options={toolOptions}
            onChange={(selectedLabel) => {
              const tool = QUICK_TOOLS.find((item) => item.label === selectedLabel);
              if (!tool) return;
              setInput(tool.prompt);
              setTimeout(() => inputRef.current?.focus(), 50);
            }}
            fullWidth
          />
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight : 0}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: t.spacing.lg,
            paddingTop: t.spacing.md,
            paddingBottom: t.spacing.md,
            flexGrow: 1,
          }}
          ListFooterComponent={busy ? <ThinkingBubble /> : undefined}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />

        <View
          style={{
            paddingHorizontal: t.spacing.md,
            paddingTop: t.spacing.xs,
            paddingBottom: t.spacing.sm,
            backgroundColor: "transparent",
          }}
        >
          <View
            style={[
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 52,
                borderRadius: t.radius.xl,
                borderWidth: inp.borderWidth,
                borderColor: recording
                  ? t.colors.destructive
                  : focused
                    ? inp.focusBorderColor
                    : t.colors.border,
                backgroundColor: t.colors.surfaceFloat,
                paddingHorizontal: 6,
                paddingVertical: 4,
              },
              focused
                ? { boxShadow: `0px 0px 0px 3px ${inp.focusHaloColor}` }
                : {
                    boxShadow: t.isDark
                      ? "0px 8px 24px -6px rgba(0, 0, 0, 0.45)"
                      : "0px 8px 24px -8px rgba(15, 23, 42, 0.10)",
                  },
            ]}
          >
            <IconButton
              label={recording ? "Recording — release to stop" : "Hold to talk"}
              icon={recording ? "radio-button-on" : "mic-outline"}
              tone={recording ? "destructive" : "ghost"}
              onPressIn={startRec}
              onPressOut={stopRec}
            />
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={
                recording ? "Listening — release mic to send" : "Ask AI anything (/ for command)"
              }
              placeholderTextColor={recording ? t.colors.destructiveFg : inp.placeholderColor}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 36,
                maxHeight: 110,
                paddingVertical: 6,
                textAlignVertical: "center",
                color: inp.text,
                fontSize: 15,
                letterSpacing: 0,
              }}
              multiline
              editable={!busy}
            />
            {busy ? (
              <View
                style={{
                  width: 40,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <ActivityIndicator size="small" color={t.colors.primary} />
              </View>
            ) : (
              <IconButton
                label="Send"
                icon="send"
                tone="primary"
                disabled={!canSend}
                onPress={handleSendInput}
              />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
