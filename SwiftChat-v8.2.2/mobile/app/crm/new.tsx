import { useContext, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { Text } from "@/components/AppText";
import { Screen } from "@/components/Screen";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { Card, IconBadge, Segmented, type IconBadgeTone, type IconName } from "@/components/ui";
import { queryClient } from "@/api/queryClient";
import { createContact, createCompany, createLead } from "@/api/crm";

type Kind = "contact" | "company" | "lead";

const KIND_META: Record<
  Kind,
  { title: string; section: string; subtitle: string; icon: IconName; tone: IconBadgeTone }
> = {
  contact: {
    title: "New contact",
    section: "Contact details",
    subtitle: "Enter a name or email address to create a customer record.",
    icon: "person-add-outline",
    tone: "brand",
  },
  company: {
    title: "New company",
    section: "Company details",
    subtitle: "Add an organization to link contacts and deals.",
    icon: "business-outline",
    tone: "blue",
  },
  lead: {
    title: "New lead",
    section: "Lead details",
    subtitle: "Capture an incoming prospect for follow-up.",
    icon: "locate-outline",
    tone: "purple",
  },
};

export default function CRMNew() {
  const t = useTheme();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  // The dashboard's quick actions open this screen on a given kind (?kind=lead).
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<Kind>(
    params.kind === "company" || params.kind === "lead" ? params.kind : "contact",
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (k: string) => (v: string) => {
    if (error) setError(null);
    setValues((cur) => ({ ...cur, [k]: v }));
  };

  function validate(): string | null {
    if (kind === "contact") {
      const hasName = Boolean(values.first_name?.trim() || values.last_name?.trim());
      const hasEmail = Boolean(values.email?.trim());
      if (!hasName && !hasEmail) return "Enter a first/last name or email address.";
    } else if (kind === "company") {
      if (!values.name?.trim()) return "Company name is required.";
    } else {
      if (!values.name?.trim() && !values.email?.trim()) {
        return "Lead name or email is required.";
      }
    }
    return null;
  }

  async function save() {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    try {
      let res;
      if (kind === "contact") {
        const first = values.first_name?.trim() || null;
        const last = values.last_name?.trim() || null;
        res = await createContact({
          display_name: [first, last].filter(Boolean).join(" ") || values.email?.trim() || null,
          first_name: first,
          last_name: last,
          email: values.email?.trim() || null,
          phone: values.phone?.trim() || null,
        });
      } else if (kind === "company") {
        res = await createCompany({
          name: values.name.trim(),
          industry: values.industry?.trim() || null,
          website: values.website?.trim() || null,
        });
      } else {
        res = await createLead({
          name: values.name?.trim() || values.email?.trim() || "Lead",
          email: values.email?.trim() || null,
          phone: values.phone?.trim() || null,
          source: values.source?.trim() || null,
        });
      }
      queryClient.invalidateQueries({ queryKey: ["crm"] });
      if (res.queued) Alert.alert("Saved offline", "This change will sync when you reconnect.");
      router.back();
    } catch (e) {
      Alert.alert("Save failed", e instanceof Error ? e.message : "Unknown error");
    } finally {
      setSaving(false);
    }
  }

  const meta = KIND_META[kind];

  return (
    <Screen safeBottom style={{ padding: 0 }}>
      <Stack.Screen options={{ title: meta.title }} />
      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <View style={{ minWidth: 0 }}>
          <Segmented
            options={[
              { key: "contact", label: "Contact" },
              { key: "company", label: "Company" },
              { key: "lead", label: "Lead" },
            ]}
            value={kind}
            onChange={(next) => {
              setError(null);
              setKind(next);
            }}
          />
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight : 0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md, paddingBottom: 40 }}
        >
          <Card padded style={{ gap: t.spacing.md }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingBottom: t.spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: t.colors.hairline,
              }}
            >
              <IconBadge icon={meta.icon} tone={meta.tone} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
                  {meta.section}
                </Text>
                <Text style={[t.typography.small, { color: t.colors.mutedFg }]} numberOfLines={2}>
                  {meta.subtitle}
                </Text>
              </View>
            </View>

            {kind === "contact" ? (
              <>
                <Input
                  label="First name"
                  value={values.first_name ?? ""}
                  onChangeText={set("first_name")}
                  error={error ?? undefined}
                />
                <Input
                  label="Last name"
                  value={values.last_name ?? ""}
                  onChangeText={set("last_name")}
                />
                <Input
                  label="Email"
                  value={values.email ?? ""}
                  onChangeText={set("email")}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <Input
                  label="Phone"
                  value={values.phone ?? ""}
                  onChangeText={set("phone")}
                  keyboardType="phone-pad"
                />
              </>
            ) : kind === "company" ? (
              <>
                <Input
                  label="Company name"
                  value={values.name ?? ""}
                  onChangeText={set("name")}
                  error={error ?? undefined}
                />
                <Input
                  label="Industry"
                  value={values.industry ?? ""}
                  onChangeText={set("industry")}
                />
                <Input
                  label="Website"
                  value={values.website ?? ""}
                  onChangeText={set("website")}
                  autoCapitalize="none"
                  keyboardType="url"
                />
              </>
            ) : (
              <>
                <Input
                  label="Lead name"
                  value={values.name ?? ""}
                  onChangeText={set("name")}
                  error={error ?? undefined}
                />
                <Input
                  label="Email"
                  value={values.email ?? ""}
                  onChangeText={set("email")}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <Input
                  label="Phone"
                  value={values.phone ?? ""}
                  onChangeText={set("phone")}
                  keyboardType="phone-pad"
                />
                <Input label="Source" value={values.source ?? ""} onChangeText={set("source")} />
              </>
            )}
          </Card>

          <Button title={`Create ${kind}`} onPress={save} loading={saving} fullWidth pill />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
