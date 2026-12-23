import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, View, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Text } from "@/components/AppText";
import { Stack, router } from "expo-router";
import * as NativeCap from "@/native";
import { startRecording, playAudio, type Playback, type Recording } from "@/native/voice";
import {
  Card,
  Icon,
  IconBadge,
  NavRow,
  SectionHeader,
  SmallButton,
  Surface,
} from "@/components/ui";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";

/** Device capabilities: each native feature as a tappable row, grouped in Pro UI cards. */
export default function DeviceScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [recorder, setRecorder] = useState<Recording | null>(null);
  const [lastVoice, setLastVoice] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [locText, setLocText] = useState<string | null>(null);
  const [contactsCount, setContactsCount] = useState<number | null>(null);
  const [pickedFile, setPickedFile] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const playbackRef = useRef<Playback | null>(null);

  useEffect(() => {
    return () => {
      playbackRef.current?.stop();
      playbackRef.current = null;
    };
  }, []);

  const wrap = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const value = (text: string) => (
    <View
      style={{
        paddingHorizontal: t.spacing.md,
        paddingVertical: t.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: t.colors.hairline,
        backgroundColor: t.colors.surfaceLevel1,
      }}
    >
      <Text
        style={[
          t.typography.small,
          t.tabularNums,
          { color: t.colors.mutedFg, letterSpacing: 0 },
        ]}
        numberOfLines={2}
      >
        {text}
      </Text>
    </View>
  );

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Device capabilities" }} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.lg,
          paddingBottom: Math.max(insets.bottom + 24, 40),
        }}
      >
        <Surface level={1} padded>
          <SectionHeader
            title="Native hardware & bridges"
            subtitle="Test camera, files, scanners, voice, location, and sync"
            right={<IconBadge icon="phone-portrait-outline" tone="brand" size={36} />}
          />
        </Surface>

        {actionError ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              padding: t.spacing.md,
              borderRadius: t.radius.lg,
              backgroundColor: t.colors.destructiveMuted,
              borderWidth: 1,
              borderColor: t.colors.destructive,
            }}
          >
            <Icon name="alert-circle-outline" size="sm" color={t.colors.destructiveFg} />
            <Text
              style={[
                t.typography.small,
                { color: t.colors.destructiveFg, flex: 1, minWidth: 0, letterSpacing: 0 },
              ]}
              numberOfLines={3}
            >
              {actionError}
            </Text>
            <SmallButton title="Dismiss" variant="outline" onPress={() => setActionError(null)} />
          </View>
        ) : null}

        <Section title="Media">
          <NavRow
            first
            icon="camera-outline"
            title="Take photo"
            onPress={() =>
              void wrap(async () => {
                const a = await NativeCap.Camera.takePhoto();
                if (a) setPhotoUri(a.uri);
              })
            }
          />
          <NavRow
            icon="images-outline"
            title="Pick from gallery"
            onPress={() =>
              void wrap(async () => {
                const [a] = await NativeCap.Camera.pickFromGallery({ multiple: false });
                if (a) setPhotoUri(a.uri);
              })
            }
          />
          <NavRow
            icon="document-text-outline"
            title="Scan document"
            onPress={() =>
              void wrap(async () => {
                const a = await NativeCap.Camera.scanDocument();
                if (a) setPhotoUri(a.uri);
              })
            }
          />
          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              contentFit="cover"
              transition={150}
              onError={() => setPhotoUri(null)}
              style={{
                height: 200,
                margin: t.spacing.md,
                borderRadius: t.radius.md,
                borderWidth: 1,
                borderColor: t.colors.border,
                backgroundColor: t.colors.muted,
              }}
            />
          ) : null}
        </Section>

        <Section title="Files & share">
          <NavRow
            first
            icon="attach-outline"
            title="Pick file"
            onPress={() =>
              void wrap(async () => {
                const files = await NativeCap.Files.pickFiles({ multiple: false });
                if (files[0]) {
                  setPickedFile(`${files[0].name} (${files[0].size ?? "?"} bytes)`);
                }
              })
            }
          />
          <NavRow
            icon="share-outline"
            title="Share text"
            onPress={() =>
              void wrap(() => NativeCap.Files.shareText("Hello from SwiftChat", "Share note"))
            }
          />
          {pickedFile ? value(pickedFile) : null}
        </Section>

        <Section title="Scanners">
          <NavRow
            first
            icon="qr-code-outline"
            title="QR scanner"
            onPress={() => router.push({ pathname: "/scanner", params: { mode: "qr" } })}
          />
          <NavRow
            icon="barcode-outline"
            title="Barcode scanner"
            onPress={() => router.push({ pathname: "/scanner", params: { mode: "barcode" } })}
          />
        </Section>

        <Section title="Voice">
          {!recorder ? (
            <NavRow
              first
              icon="mic-outline"
              title="Start recording"
              onPress={() =>
                void wrap(async () => {
                  playbackRef.current?.stop();
                  playbackRef.current = null;
                  setPlaying(false);
                  setRecorder(await startRecording());
                })
              }
            />
          ) : (
            <NavRow
              first
              icon="stop-circle-outline"
              title="Stop recording"
              onPress={() =>
                void wrap(async () => {
                  const r = await recorder.stop();
                  setLastVoice(r.uri);
                  setRecorder(null);
                })
              }
            />
          )}
          {lastVoice ? (
            <NavRow
              icon={playing ? "stop-outline" : "play-outline"}
              title={playing ? "Stop playback" : "Play last recording"}
              onPress={() =>
                void wrap(async () => {
                  if (playing) {
                    playbackRef.current?.stop();
                    playbackRef.current = null;
                    setPlaying(false);
                    return;
                  }
                  setPlaying(true);
                  playbackRef.current = playAudio(lastVoice, () => {
                    playbackRef.current = null;
                    setPlaying(false);
                  });
                })
              }
            />
          ) : null}
        </Section>

        <Section title="Location">
          <NavRow
            first
            icon="location-outline"
            title="Get current location"
            onPress={() =>
              void wrap(async () => {
                const c = await NativeCap.Location.getCurrentLocation({ highAccuracy: true });
                const place = await NativeCap.Location.reverseGeocode(c).catch(() => null);
                setLocText(
                  `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}${place?.city ? ` — ${place.city}` : ""}`,
                );
              })
            }
          />
          {locText ? value(locText) : null}
        </Section>

        <Section title="Contacts">
          <NavRow
            first
            icon="people-outline"
            title="Load contacts"
            onPress={() =>
              void wrap(async () => {
                const list = await NativeCap.Contacts.listContacts({ limit: 500 });
                setContactsCount(list.length);
              })
            }
          />
          {contactsCount !== null ? value(`${contactsCount} contacts loaded`) : null}
        </Section>

        <Section title="Sync">
          <NavRow
            first
            icon="sync-outline"
            title="Register background sync"
            onPress={() =>
              void wrap(async () => {
                const ok = await NativeCap.Background.registerBackgroundSync();
                Alert.alert("Background sync", ok ? "Registered" : "Denied or restricted");
              })
            }
          />
          <NavRow
            icon="link-outline"
            title="Copy shareable deep link"
            onPress={() =>
              void wrap(async () => {
                const link = NativeCap.Links.createShareableLink("/device");
                await NativeCap.Files.shareText(link, "Share link");
              })
            }
          />
        </Section>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <SectionHeader title={title} />
      <Card>{children}</Card>
    </View>
  );
}
