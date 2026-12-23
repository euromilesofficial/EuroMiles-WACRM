import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Text, TextInput } from "@/components/AppText";
import { Icon, type IconName } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import {
  suggestReply,
  type AiReplyAction,
  type AiReplyEditMode,
  type AiReplyTone,
} from "@/inbox/ai";
import { startRecording, stopRecording } from "@/inbox/voice";
import { transcribeAudio } from "@/api/ai";

const TONES: Array<{ id: AiReplyTone; label: string; description: string }> = [
  { id: "default", label: "Default", description: "Balanced workspace voice" },
  { id: "friendly", label: "Friendly", description: "Warm, approachable & conversational" },
  { id: "professional", label: "Professional", description: "Polite, clear & business-ready" },
  { id: "empathetic", label: "Empathetic", description: "Understanding & supportive" },
  { id: "concise", label: "Concise", description: "Brief and straight to the point" },
];

const STYLES: Array<{ id: AiReplyEditMode; label: string; description: string }> = [
  { id: "default", label: "Default", description: "Natural length and structure" },
  { id: "shorten", label: "Shorten", description: "Make the reply more compact" },
  { id: "expand", label: "Expand", description: "Add helpful detail and context" },
  { id: "rephrase", label: "Rephrase", description: "Fresh wording with the same meaning" },
  { id: "fix_grammar", label: "Fix grammar", description: "Polish spelling & punctuation" },
];

const LANGUAGES = [
  "Spanish",
  "Portuguese",
  "French",
  "German",
  "Arabic",
  "Bangla",
  "Hindi",
  "Indonesian",
  "Japanese",
  "Chinese",
  "Turkish",
  "Italian",
] as const;

const SUGGESTED_GROUPS: Array<{
  group: string;
  items: Array<{ label: string; instruction: string }>;
}> = [
  {
    group: "Answer",
    items: [
      { label: "Answer clearly", instruction: "Answer the customer's question clearly and directly." },
      { label: "Answer in detail", instruction: "Give a thorough, step-by-step explanation." },
      { label: "Explain pricing", instruction: "Explain pricing options clearly and politely." },
    ],
  },
  {
    group: "Move it forward",
    items: [
      { label: "Ask for details", instruction: "Politely ask for the missing details needed to proceed." },
      { label: "Give a status update", instruction: "Share a clear update on current progress and next steps." },
      { label: "Ask availability", instruction: "Ask when they are available for a quick follow-up." },
    ],
  },
  {
    group: "Difficult moments",
    items: [
      { label: "Apologize and resolve", instruction: "Acknowledge the issue sincerely and propose a clear fix." },
      { label: "Explain a delay", instruction: "Apologize for the delay and provide a realistic timeline." },
      { label: "De-escalate calmly", instruction: "Respond calmly, validate their concern, and offer help." },
    ],
  },
  {
    group: "Follow up",
    items: [
      { label: "Follow up politely", instruction: "Send a warm, polite check-in to see if they need help." },
      { label: "Close warmly", instruction: "Thank the customer and close the conversation warmly." },
    ],
  },
];

const AI_ACCENT = "#8B5CF6";
const AI_ACCENT_END = "#D946EF";

type ActivePicker = "tone" | "style" | "suggested" | null;

function AiOrb({ size, busy }: { size: number; busy?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="aiOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={AI_ACCENT} />
            <Stop offset="100%" stopColor={AI_ACCENT_END} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} fill="url(#aiOrbGrad)" />
      </Svg>
      {busy ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <Icon name="sparkles" size={Math.round(size * 0.45)} color="#FFFFFF" />
      )}
    </View>
  );
}

function DropdownTrigger({
  prefix,
  valueLabel,
  active,
  disabled,
  aiBorder,
  aiSoftBg,
  onPress,
}: {
  prefix: string;
  valueLabel: string;
  active: boolean;
  disabled?: boolean;
  aiBorder: string;
  aiSoftBg: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${prefix}: ${valueLabel}`}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        height: 36,
        paddingHorizontal: 10,
        borderRadius: t.radius.md,
        borderWidth: 1,
        borderColor: active ? aiBorder : t.colors.border,
        backgroundColor: pressed
          ? t.colors.muted
          : active
            ? aiSoftBg
            : t.colors.surfaceLevel1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
        opacity: disabled ? t.disabledOpacity : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text
          style={{
            fontSize: 12,
            fontWeight: "500",
            color: t.colors.mutedFg,
            flexShrink: 0,
          }}
        >
          {prefix}:
        </Text>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: "600",
            color: t.colors.foreground,
            flexShrink: 1,
          }}
          numberOfLines={1}
        >
          {valueLabel}
        </Text>
      </View>
      <Icon name="chevron-down" size={14} color={t.colors.mutedFg} />
    </Pressable>
  );
}

function LanguagePill({
  label,
  active,
  accentBorder,
  accentBg,
  accentText,
  onPress,
}: {
  label: string;
  active: boolean;
  accentBorder: string;
  accentBg: string;
  accentText: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        height: 34,
        paddingHorizontal: 13,
        borderRadius: t.radius.full,
        borderWidth: 1,
        borderColor: active ? accentBorder : t.colors.border,
        backgroundColor: pressed ? t.colors.muted : active ? accentBg : t.colors.card,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Text
        style={{
          fontSize: 13,
          fontWeight: active ? "600" : "500",
          letterSpacing: 0,
          color: active ? accentText : t.colors.foreground,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function PickerOptionRow({
  title,
  subtitle,
  selected,
  icon,
  aiBorder,
  aiSoftBg,
  aiText,
  onPress,
}: {
  title: string;
  subtitle?: string;
  selected?: boolean;
  icon?: IconName;
  aiBorder: string;
  aiSoftBg: string;
  aiText: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
        borderRadius: t.radius.lg,
        borderWidth: 1,
        borderColor: selected ? aiBorder : t.colors.border,
        backgroundColor: pressed ? t.colors.muted : selected ? aiSoftBg : t.colors.card,
      })}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? aiText : t.colors.mutedFg} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: selected ? "600" : "500",
            color: selected ? aiText : t.colors.foreground,
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 1 }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="checkmark-circle" size={18} color={aiText} /> : null}
    </Pressable>
  );
}

export function AiReplySheet({
  visible,
  conversationId,
  draft,
  onClose,
  onApply,
}: {
  visible: boolean;
  conversationId: string;
  draft: string;
  onClose: () => void;
  onApply: (text: string) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const modal = t.surfaces.modal;

  const [tone, setTone] = useState<AiReplyTone>("default");
  const [editMode, setEditMode] = useState<AiReplyEditMode>("default");
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [langSearch, setLangSearch] = useState("");
  const [customBoxOpen, setCustomBoxOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [promptFocused, setPromptFocused] = useState(false);
  const [result, setResult] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<AiReplyAction | null>(null);
  const [lastAction, setLastAction] = useState<{
    action: AiReplyAction;
    language?: string;
    customInstruction?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const customInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const isBusy = busyAction !== null;
  const activeDraft = result.trim() || draft.trim();
  const hasPreset = tone !== "default" || editMode !== "default";

  const aiSoftBg = t.isDark ? "rgba(139, 92, 246, 0.16)" : "rgba(139, 92, 246, 0.10)";
  const aiBorder = t.isDark ? "rgba(167, 139, 250, 0.42)" : "rgba(139, 92, 246, 0.32)";
  const aiText = t.isDark ? "#C4B5FD" : "#6D28D9";

  const toneLabel = TONES.find((o) => o.id === tone)?.label ?? "Default";
  const styleLabel = STYLES.find((o) => o.id === editMode)?.label ?? "Default";

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter((l) => l.toLowerCase().includes(q));
  }, [langSearch]);

  useEffect(() => {
    if (!visible) {
      abortRef.current?.abort();
      abortRef.current = null;
      setBusyAction(null);
      setTranslateOpen(false);
      setActivePicker(null);
      setLangSearch("");
    }
  }, [visible]);

  const cancelGeneration = () => {
    seqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBusyAction(null);
  };

  const run = async (
    action: AiReplyAction,
    opts?: {
      language?: string;
      customInstruction?: string;
      overrideTone?: AiReplyTone;
      overrideEditMode?: AiReplyEditMode;
    },
  ) => {
    cancelGeneration();
    const mySeq = seqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setBusyAction(action);
    setLastAction({
      action,
      language: opts?.language,
      customInstruction: opts?.customInstruction,
    });

    try {
      const text = await suggestReply(conversationId, {
        action,
        tone: opts?.overrideTone ?? tone,
        editMode: opts?.overrideEditMode ?? editMode,
        language: opts?.language,
        customInstruction: opts?.customInstruction,
        draft: activeDraft || undefined,
        signal: controller.signal,
      });
      if (seqRef.current !== mySeq) return;
      if (text) setResult(text);
    } catch (e: unknown) {
      if (seqRef.current !== mySeq) return;
      if (e instanceof Error && e.name === "AbortError") return;
      setErrorMsg(e instanceof Error ? e.message : "Could not generate reply");
    } finally {
      if (seqRef.current === mySeq) {
        abortRef.current = null;
        setBusyAction(null);
      }
    }
  };

  const toggleVoiceInstruction = async () => {
    if (dictating) {
      setDictating(false);
      setTranscribing(true);
      try {
        const rec = await stopRecording();
        if (rec?.uri) {
          const text = await transcribeAudio(rec.uri);
          if (text.trim()) {
            setCustomPrompt((cur) => (cur.trim() ? `${cur.trim()} ${text.trim()}` : text.trim()));
          }
        }
      } catch (e) {
        Alert.alert("Voice input failed", e instanceof Error ? e.message : "Try again");
      } finally {
        setTranscribing(false);
      }
      return;
    }

    try {
      setCustomBoxOpen(true);
      await startRecording();
      setDictating(true);
    } catch (e) {
      Alert.alert("Microphone error", e instanceof Error ? e.message : "Permission required");
    }
  };

  const showCustomEditor = customBoxOpen || dictating || transcribing;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: modal.backdropColor,
            justifyContent: "flex-end",
          }}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          <View
            style={{
              backgroundColor: modal.background,
              borderColor: modal.border,
              borderWidth: modal.borderWidth,
              borderTopLeftRadius: modal.radius,
              borderTopRightRadius: modal.radius,
              maxHeight: "90%",
              overflow: "hidden",
            }}
          >
            {/* Aurora gradient header */}
            <View
              style={{
                borderBottomWidth: 1,
                borderBottomColor: t.colors.hairline,
                overflow: "hidden",
              }}
            >
              <Svg
                width="100%"
                height="100%"
                style={StyleSheet.absoluteFill}
                preserveAspectRatio="none"
              >
                <Defs>
                  <LinearGradient id="aiHeaderGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <Stop
                      offset="0%"
                      stopColor={AI_ACCENT}
                      stopOpacity={t.isDark ? 0.22 : 0.14}
                    />
                    <Stop
                      offset="55%"
                      stopColor={AI_ACCENT_END}
                      stopOpacity={t.isDark ? 0.16 : 0.1}
                    />
                    <Stop
                      offset="100%"
                      stopColor={AI_ACCENT}
                      stopOpacity={t.isDark ? 0.06 : 0.04}
                    />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#aiHeaderGrad)" />
              </Svg>

              <View style={{ paddingTop: 10, paddingBottom: 14, paddingHorizontal: t.spacing.lg }}>
                <View
                  style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: t.colors.borderStrong,
                    alignSelf: "center",
                    marginBottom: 12,
                  }}
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <AiOrb size={34} busy={isBusy} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[t.typography.h3, { color: modal.foreground }]}
                      numberOfLines={1}
                    >
                      AI Reply Assistant
                    </Text>
                    <Text
                      style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 1 }]}
                      numberOfLines={1}
                    >
                      {isBusy ? "Crafting response…" : "Draft, refine tone, or translate"}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {isBusy ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Stop generating"
                        onPress={cancelGeneration}
                        style={({ pressed }) => ({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          height: 34,
                          paddingHorizontal: 11,
                          borderRadius: t.radius.full,
                          backgroundColor: pressed
                            ? t.colors.muted
                            : t.colors.destructiveMuted,
                          borderWidth: 1,
                          borderColor: t.colors.destructive,
                        })}
                      >
                        <Icon name="stop" size={11} color={t.colors.destructiveFg} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: t.colors.destructiveFg,
                          }}
                        >
                          Stop
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Translate"
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setTranslateOpen((v) => !v);
                      }}
                      style={({ pressed }) => ({
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: 1,
                        borderColor: translateOpen ? aiBorder : t.colors.border,
                        backgroundColor: pressed
                          ? t.colors.muted
                          : translateOpen
                            ? aiSoftBg
                            : t.colors.card,
                      })}
                    >
                      <Icon
                        name="language-outline"
                        size={18}
                        color={translateOpen ? aiText : t.colors.foreground}
                      />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close"
                      onPress={onClose}
                      style={({ pressed }) => ({
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: 1,
                        borderColor: t.colors.border,
                        backgroundColor: pressed ? t.colors.muted : t.colors.card,
                      })}
                    >
                      <Icon name="close" size={18} color={t.colors.foreground} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>

            {/* Scrollable body */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: t.spacing.lg,
                gap: 14,
              }}
            >
              {/* Translate drawer */}
              {translateOpen ? (
                <View
                  style={{
                    backgroundColor: t.colors.surfaceLevel1,
                    borderWidth: 1,
                    borderColor: aiBorder,
                    borderRadius: t.radius.xl,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Icon name="language-outline" size={16} color={aiText} />
                      <Text style={[t.typography.title, { color: t.colors.foreground }]}>
                        Translate reply
                      </Text>
                    </View>
                    <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>
                      {activeDraft ? "Uses current draft" : "Auto-drafts first"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      height: 38,
                      paddingHorizontal: 10,
                      borderRadius: t.radius.md,
                      borderWidth: 1,
                      borderColor: t.components.input.borderColor,
                      backgroundColor: t.components.input.background,
                    }}
                  >
                    <Icon name="search-outline" size={15} color={t.colors.mutedFg} />
                    <TextInput
                      value={langSearch}
                      onChangeText={setLangSearch}
                      placeholder="Filter languages…"
                      placeholderTextColor={t.components.input.placeholderColor}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 13.5,
                        color: t.components.input.text,
                        paddingVertical: 0,
                      }}
                    />
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {filteredLanguages.map((lang) => (
                      <LanguagePill
                        key={lang}
                        label={lang}
                        active={lastAction?.action === "translate" && lastAction.language === lang}
                        accentBorder={aiBorder}
                        accentBg={aiSoftBg}
                        accentText={aiText}
                        onPress={() => {
                          setTranslateOpen(false);
                          void run("translate", { language: lang });
                        }}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {/* Error banner */}
              {errorMsg ? (
                <View
                  style={{
                    backgroundColor: t.colors.destructiveMuted,
                    borderWidth: 1,
                    borderColor: t.colors.destructive,
                    borderRadius: t.radius.lg,
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <Icon name="alert-circle-outline" size={18} color={t.colors.destructiveFg} />
                  <Text style={[t.typography.small, { color: t.colors.destructiveFg, flex: 1 }]}>
                    {errorMsg}
                  </Text>
                  <Pressable onPress={() => setErrorMsg(null)} hitSlop={8}>
                    <Icon name="close" size={16} color={t.colors.destructiveFg} />
                  </Pressable>
                </View>
              ) : null}

              {/* Suggestion preview */}
              {result ? (
                <View
                  style={{
                    backgroundColor: t.colors.card,
                    borderWidth: 1.5,
                    borderColor: aiBorder,
                    borderRadius: t.radius.xl,
                    padding: 16,
                    gap: 14,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: t.radius.full,
                          backgroundColor: aiSoftBg,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: aiText }}>
                          Suggested reply
                        </Text>
                      </View>
                      {lastAction?.language ? (
                        <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>
                          · {lastAction.language}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[t.typography.small, t.tabularNums, { color: t.colors.mutedFg }]}>
                      {result.length} chars
                    </Text>
                  </View>

                  <Text
                    selectable
                    style={{
                      fontSize: 15.5,
                      lineHeight: 23,
                      color: t.colors.foreground,
                      letterSpacing: 0,
                    }}
                  >
                    {result}
                  </Text>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        onApply(result);
                        onClose();
                      }}
                      style={({ pressed }) => ({
                        flex: 1,
                        height: 40,
                        borderRadius: t.radius.full,
                        backgroundColor: pressed ? "#7C3AED" : AI_ACCENT,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        paddingHorizontal: 14,
                      })}
                    >
                      <Icon name="checkmark" size={16} color="#FFFFFF" />
                      <Text style={{ fontSize: 13.5, fontWeight: "600", color: "#FFFFFF" }}>
                        Use reply
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        if (isBusy) {
                          cancelGeneration();
                        } else {
                          const prev = lastAction ?? { action: "generate" as const };
                          void run(prev.action, prev);
                        }
                      }}
                      style={({ pressed }) => ({
                        height: 40,
                        borderRadius: t.radius.full,
                        borderWidth: 1,
                        borderColor: isBusy ? t.colors.destructive : aiBorder,
                        backgroundColor: pressed
                          ? t.colors.muted
                          : isBusy
                            ? t.colors.destructiveMuted
                            : t.colors.card,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        paddingHorizontal: 14,
                      })}
                    >
                      <Icon
                        name={isBusy ? "stop" : "refresh-outline"}
                        size={15}
                        color={isBusy ? t.colors.destructiveFg : aiText}
                      />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: isBusy ? t.colors.destructiveFg : aiText,
                        }}
                      >
                        {isBusy ? "Stop" : "Retry"}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Copy reply"
                      onPress={async () => {
                        await Clipboard.setStringAsync(result);
                        Haptics.selectionAsync().catch(() => {});
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      }}
                      style={({ pressed }) => ({
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: t.colors.border,
                        backgroundColor: pressed ? t.colors.muted : t.colors.card,
                        alignItems: "center",
                        justifyContent: "center",
                      })}
                    >
                      <Icon
                        name={copied ? "checkmark" : "copy-outline"}
                        size={17}
                        color={copied ? t.colors.success : t.colors.foreground}
                      />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear result"
                      onPress={() => setResult("")}
                      style={({ pressed }) => ({
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: t.colors.border,
                        backgroundColor: pressed ? t.colors.muted : t.colors.card,
                        alignItems: "center",
                        justifyContent: "center",
                      })}
                    >
                      <Icon name="close" size={17} color={t.colors.mutedFg} />
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {/* Hero Generate reply + Tone & Style dropdown row (matches web) */}
              <View
                style={{
                  backgroundColor: t.colors.card,
                  borderWidth: 1.5,
                  borderColor:
                    isBusy && busyAction === "generate" ? AI_ACCENT : aiBorder,
                  borderRadius: t.radius.xl,
                  padding: 16,
                  gap: 14,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <AiOrb size={42} busy={isBusy && busyAction === "generate"} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={[t.typography.title, { color: t.colors.foreground }]}>
                        {isBusy && busyAction === "generate"
                          ? "Generating reply…"
                          : "Generate reply"}
                      </Text>
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: t.radius.full,
                          backgroundColor: aiSoftBg,
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: aiText }}>
                          AI
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
                      numberOfLines={2}
                    >
                      {activeDraft
                        ? "Refines your draft with the selected tone and style"
                        : "Reads recent messages to draft a contextual reply"}
                    </Text>
                  </View>

                  {isBusy && busyAction === "generate" ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={cancelGeneration}
                      style={({ pressed }) => ({
                        height: 36,
                        paddingHorizontal: 14,
                        borderRadius: t.radius.full,
                        backgroundColor: pressed
                          ? t.colors.destructive
                          : t.colors.destructiveMuted,
                        borderWidth: 1,
                        borderColor: t.colors.destructive,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      })}
                    >
                      <Icon name="stop" size={12} color={t.colors.destructiveFg} />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: t.colors.destructiveFg,
                        }}
                      >
                        Stop
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        void run("generate");
                      }}
                      style={({ pressed }) => ({
                        height: 36,
                        paddingHorizontal: 14,
                        borderRadius: t.radius.full,
                        backgroundColor: pressed ? AI_ACCENT : aiSoftBg,
                        borderWidth: 1,
                        borderColor: aiBorder,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        opacity: isBusy ? t.disabledOpacity : 1,
                      })}
                    >
                      {({ pressed }) => (
                        <>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: "600",
                              color: pressed ? "#FFFFFF" : aiText,
                            }}
                          >
                            {activeDraft ? "Refine" : "Generate"}
                          </Text>
                          <Icon
                            name="arrow-forward"
                            size={14}
                            color={pressed ? "#FFFFFF" : aiText}
                          />
                        </>
                      )}
                    </Pressable>
                  )}
                </View>

                {/* Integrated Tone & Style dropdown triggers inside Generate reply card */}
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: t.colors.hairline,
                    paddingTop: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <DropdownTrigger
                    prefix="Tone"
                    valueLabel={toneLabel}
                    active={tone !== "default"}
                    disabled={isBusy}
                    aiBorder={aiBorder}
                    aiSoftBg={aiSoftBg}
                    onPress={() => setActivePicker("tone")}
                  />
                  <DropdownTrigger
                    prefix="Style"
                    valueLabel={styleLabel}
                    active={editMode !== "default"}
                    disabled={isBusy}
                    aiBorder={aiBorder}
                    aiSoftBg={aiSoftBg}
                    onPress={() => setActivePicker("style")}
                  />
                  {hasPreset ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setTone("default");
                        setEditMode("default");
                      }}
                      style={({ pressed }) => ({
                        height: 36,
                        paddingHorizontal: 8,
                        borderRadius: t.radius.md,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: pressed ? t.colors.muted : "transparent",
                      })}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "600", color: aiText }}>
                        Reset
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* Expandable Custom Instruction Textarea box (opened via Type / Edit or Mic) */}
              {showCustomEditor ? (
                <View
                  style={{
                    backgroundColor: t.colors.card,
                    borderWidth: 1,
                    borderColor: promptFocused ? aiBorder : t.colors.border,
                    borderRadius: t.radius.xl,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {transcribing ? (
                        <>
                          <ActivityIndicator size="small" color={t.colors.primary} />
                          <Text style={[t.typography.small, { color: t.colors.primary, fontWeight: "600" }]}>
                            Transcribing voice…
                          </Text>
                        </>
                      ) : dictating ? (
                        <>
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: t.colors.destructive,
                            }}
                          />
                          <Text style={[t.typography.small, { color: t.colors.destructive, fontWeight: "600" }]}>
                            Listening… tap mic to stop
                          </Text>
                        </>
                      ) : (
                        <Text style={[t.typography.label, { color: t.colors.foreground }]}>
                          Custom instruction
                        </Text>
                      )}
                    </View>

                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      {customPrompt.length > 0 ? (
                        <Pressable
                          disabled={isBusy}
                          hitSlop={6}
                          onPress={() => {
                            setCustomPrompt("");
                            customInputRef.current?.focus();
                          }}
                        >
                          <Text style={[t.typography.small, { color: t.colors.mutedFg, fontWeight: "600" }]}>
                            Clear
                          </Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        hitSlop={6}
                        onPress={() => {
                          if (!dictating && !transcribing) setCustomBoxOpen(false);
                        }}
                      >
                        <Icon name="close" size={16} color={t.colors.mutedFg} />
                      </Pressable>
                    </View>
                  </View>

                  <TextInput
                    ref={customInputRef}
                    value={customPrompt}
                    onChangeText={setCustomPrompt}
                    onFocus={() => setPromptFocused(true)}
                    onBlur={() => setPromptFocused(false)}
                    editable={!isBusy}
                    multiline
                    placeholder="e.g., Politely let them know we'll ship tomorrow and offer 10% off next order…"
                    placeholderTextColor={t.components.input.placeholderColor}
                    textAlignVertical="top"
                    style={{
                      minHeight: 96,
                      maxHeight: 160,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: t.radius.md,
                      borderWidth: 1,
                      borderColor: promptFocused ? aiBorder : t.components.input.borderColor,
                      backgroundColor: t.components.input.background,
                      color: t.components.input.text,
                      fontSize: 14.5,
                      lineHeight: 20,
                      letterSpacing: 0,
                    }}
                  />

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <Text style={[t.typography.small, { color: t.colors.mutedFg, flex: 1 }]}>
                      Type your instruction, then apply
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy || !customPrompt.trim()}
                      onPress={() => {
                        const prompt = customPrompt.trim();
                        if (!prompt) return;
                        void run("custom", { customInstruction: prompt });
                      }}
                      style={({ pressed }) => ({
                        height: 34,
                        paddingHorizontal: 12,
                        borderRadius: t.radius.full,
                        backgroundColor: pressed ? "#7C3AED" : t.colors.primary,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        opacity: isBusy || !customPrompt.trim() ? 0.5 : 1,
                      })}
                    >
                      <Icon name="sparkles" size={13} color={t.colors.primaryFg} />
                      <Text style={{ fontSize: 12.5, fontWeight: "600", color: t.colors.primaryFg }}>
                        Generate with this
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Pinned bottom Custom instruction bar: [Mic] [Suggested instructions ⌄] [Send] */}
            <View
              style={{
                backgroundColor: t.colors.surfaceLevel1,
                borderTopWidth: 1,
                borderTopColor: t.colors.hairline,
                paddingHorizontal: t.spacing.lg,
                paddingTop: 12,
                paddingBottom: Math.max(insets.bottom, 16),
                gap: 10,
              }}
            >
              {/* Header row: Custom instruction on left, Type/Edit pill on right */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "600", color: t.colors.mutedFg }}>
                  Custom instruction
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={isBusy}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setCustomBoxOpen((v) => {
                      const next = !v;
                      if (next) {
                        setTimeout(() => customInputRef.current?.focus(), 120);
                      }
                      return next;
                    });
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: t.radius.full,
                    backgroundColor: pressed
                      ? t.colors.muted
                      : showCustomEditor || customPrompt.trim()
                        ? aiSoftBg
                        : "transparent",
                  })}
                >
                  <Icon
                    name="create-outline"
                    size={13}
                    color={showCustomEditor || customPrompt.trim() ? aiText : t.colors.mutedFg}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: showCustomEditor || customPrompt.trim() ? aiText : t.colors.mutedFg,
                    }}
                  >
                    {customPrompt.trim() ? "Edit" : "Type"}
                  </Text>
                </Pressable>
              </View>

              {/* Action row: [Mic] [Suggested instructions ⌄] [Send] */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={dictating ? "Stop voice input" : "Voice instruction"}
                  disabled={isBusy || transcribing}
                  onPress={() => {
                    void toggleVoiceInstruction();
                  }}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: dictating ? t.colors.destructive : t.colors.border,
                    backgroundColor: dictating
                      ? t.colors.destructive
                      : pressed
                        ? t.colors.muted
                        : t.colors.card,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: isBusy || transcribing ? t.disabledOpacity : 1,
                  })}
                >
                  <Icon
                    name={
                      transcribing
                        ? "hourglass-outline"
                        : dictating
                          ? "stop"
                          : "mic-outline"
                    }
                    size={18}
                    color={dictating ? "#FFFFFF" : t.colors.foreground}
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Suggested instructions"
                  disabled={isBusy}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setActivePicker("suggested");
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minWidth: 0,
                    height: 40,
                    paddingHorizontal: 14,
                    borderRadius: t.radius.full,
                    borderWidth: 1,
                    borderColor: customPrompt.trim() ? aiBorder : t.colors.border,
                    backgroundColor: pressed ? t.colors.muted : t.colors.card,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    opacity: isBusy ? t.disabledOpacity : 1,
                  })}
                >
                  <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Icon name="bulb-outline" size={16} color="#F59E0B" />
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "500",
                        color: t.colors.foreground,
                        flexShrink: 1,
                      }}
                      numberOfLines={1}
                    >
                      {customPrompt.trim() || "Suggested instructions"}
                    </Text>
                  </View>
                  <Icon name="chevron-down" size={15} color={t.colors.mutedFg} />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBusy && busyAction === "custom" ? "Stop generating" : "Run instruction"
                  }
                  disabled={!(isBusy && busyAction === "custom") && (isBusy || !customPrompt.trim())}
                  onPress={() => {
                    if (isBusy && busyAction === "custom") {
                      cancelGeneration();
                      return;
                    }
                    const prompt = customPrompt.trim();
                    if (!prompt) return;
                    void run("custom", { customInstruction: prompt });
                  }}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor:
                      isBusy && busyAction === "custom"
                        ? t.colors.destructive
                        : customPrompt.trim()
                          ? pressed
                            ? "#7C3AED"
                            : t.colors.primary
                          : t.colors.muted,
                    opacity:
                      !(isBusy && busyAction === "custom") && (isBusy || !customPrompt.trim())
                        ? 0.55
                        : 1,
                  })}
                >
                  <Icon
                    name={isBusy && busyAction === "custom" ? "stop" : "arrow-forward"}
                    size={17}
                    color={
                      (isBusy && busyAction === "custom") || customPrompt.trim()
                        ? "#FFFFFF"
                        : t.colors.mutedFg
                    }
                  />
                </Pressable>
              </View>
            </View>
          </View>

          {/* In-modal Dropdown Sheet for Tone / Style / Suggested instructions */}
          {activePicker ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: modal.backdropColor,
                  justifyContent: "flex-end",
                },
              ]}
            >
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => setActivePicker(null)}
              />
              <View
                style={{
                  backgroundColor: modal.background,
                  borderColor: modal.border,
                  borderWidth: modal.borderWidth,
                  borderTopLeftRadius: modal.radius,
                  borderTopRightRadius: modal.radius,
                  paddingHorizontal: t.spacing.lg,
                  paddingTop: 12,
                  paddingBottom: Math.max(insets.bottom, 20),
                  maxHeight: "75%",
                  gap: 12,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: t.colors.borderStrong,
                    alignSelf: "center",
                  }}
                />
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={[t.typography.h3, { color: modal.foreground }]}>
                    {activePicker === "tone"
                      ? "Select tone"
                      : activePicker === "style"
                        ? "Select style"
                        : "Suggested instructions"}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setActivePicker(null)}
                    style={({ pressed }) => ({
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: t.colors.border,
                      backgroundColor: pressed ? t.colors.muted : t.colors.card,
                    })}
                  >
                    <Icon name="close" size={17} color={t.colors.foreground} />
                  </Pressable>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingBottom: 6 }}
                >
                  {activePicker === "tone"
                    ? TONES.map((item) => (
                        <PickerOptionRow
                          key={item.id}
                          title={item.label}
                          subtitle={item.description}
                          selected={tone === item.id}
                          aiBorder={aiBorder}
                          aiSoftBg={aiSoftBg}
                          aiText={aiText}
                          onPress={() => {
                            setTone(item.id);
                            setActivePicker(null);
                            if (activeDraft && item.id !== "default") {
                              void run("generate", { overrideTone: item.id });
                            }
                          }}
                        />
                      ))
                    : null}

                  {activePicker === "style"
                    ? STYLES.map((item) => (
                        <PickerOptionRow
                          key={item.id}
                          title={item.label}
                          subtitle={item.description}
                          selected={editMode === item.id}
                          aiBorder={aiBorder}
                          aiSoftBg={aiSoftBg}
                          aiText={aiText}
                          onPress={() => {
                            setEditMode(item.id);
                            setActivePicker(null);
                            if (activeDraft && item.id !== "default") {
                              void run(item.id, { overrideEditMode: item.id });
                            }
                          }}
                        />
                      ))
                    : null}

                  {activePicker === "suggested"
                    ? SUGGESTED_GROUPS.map((grp) => (
                        <View key={grp.group} style={{ gap: 6, marginTop: 4 }}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              textTransform: "uppercase",
                              color: t.colors.mutedFg,
                              paddingHorizontal: 4,
                            }}
                          >
                            {grp.group}
                          </Text>
                          {grp.items.map((h) => (
                            <PickerOptionRow
                              key={h.label}
                              title={h.label}
                              subtitle={h.instruction}
                              icon="bulb-outline"
                              selected={customPrompt.trim() === h.instruction}
                              aiBorder={aiBorder}
                              aiSoftBg={aiSoftBg}
                              aiText={aiText}
                              onPress={() => {
                                setCustomPrompt(h.instruction);
                                setActivePicker(null);
                                void run("custom", { customInstruction: h.instruction });
                              }}
                            />
                          ))}
                        </View>
                      ))
                    : null}
                </ScrollView>
              </View>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
