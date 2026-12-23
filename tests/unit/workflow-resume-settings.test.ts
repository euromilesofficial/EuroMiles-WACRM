import { describe, expect, it } from "vitest";
import {
  CHATBOT_SUPPRESSION_DEFAULT,
  CHATBOT_SUPPRESSION_PREF_KEY,
  parseResumeSuppressesChatbot,
  shouldSkipChatbotAfterResume,
} from "@/lib/workflows/resume-settings";

/**
 * The chatbot-suppression setting: a resumed workflow owns the reply, so the
 * chatbot is skipped — but that is now a workspace preference rather than
 * hardcoded behaviour.
 */
describe("chatbot suppression on resume", () => {
  it("defaults to ON when the workspace has not chosen", () => {
    expect(CHATBOT_SUPPRESSION_DEFAULT).toBe(true);
    expect(parseResumeSuppressesChatbot(undefined)).toBe(true);
    expect(parseResumeSuppressesChatbot(null)).toBe(true);
    expect(parseResumeSuppressesChatbot({})).toBe(true);
  });

  it("honours an explicit false — the workspace wants the chatbot to answer too", () => {
    expect(parseResumeSuppressesChatbot({ [CHATBOT_SUPPRESSION_PREF_KEY]: false })).toBe(false);
  });

  it("honours an explicit true", () => {
    expect(parseResumeSuppressesChatbot({ [CHATBOT_SUPPRESSION_PREF_KEY]: true })).toBe(true);
  });

  it("ignores other preferences and malformed values", () => {
    expect(
      parseResumeSuppressesChatbot({ density: "compact", [CHATBOT_SUPPRESSION_PREF_KEY]: "no" }),
    ).toBe(true);
    expect(parseResumeSuppressesChatbot("not-an-object")).toBe(true);
    expect(parseResumeSuppressesChatbot(["array"])).toBe(true);
    expect(parseResumeSuppressesChatbot({ [CHATBOT_SUPPRESSION_PREF_KEY]: 0 })).toBe(true);
  });

  describe("the decision itself", () => {
    it("skips the chatbot when a reply resumed a run and the setting is ON", () => {
      expect(shouldSkipChatbotAfterResume(true, true)).toBe(true);
    });

    it("lets the chatbot answer when the setting is OFF", () => {
      expect(shouldSkipChatbotAfterResume(true, false)).toBe(false);
    });

    it("never suppresses a message that did not resume anything", () => {
      expect(shouldSkipChatbotAfterResume(false, true)).toBe(false);
      expect(shouldSkipChatbotAfterResume(false, false)).toBe(false);
    });
  });
});
