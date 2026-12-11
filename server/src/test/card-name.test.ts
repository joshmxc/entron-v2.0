import { describe, expect, it } from "vitest";
import { WELCOME_SMS_DELAY_MS, buildWelcomeSms } from "../services/scans.service";
import { resolveCardGuestName } from "../services/invitations.service";

describe("generated card guest name", () => {
  it("renders Mr Josh for firstName and lastName", () => {
    expect(resolveCardGuestName("Mr", "Josh")).toBe("Mr Josh");
  });

  it("rejects a guest with no name instead of rendering a fallback", () => {
    expect(() => resolveCardGuestName("", "")).toThrow(/without a first or last name/);
  });
});

describe("post-check-in welcome SMS", () => {
  it("uses Entron Cards delay and exact welcome copy", () => {
    expect(WELCOME_SMS_DELAY_MS).toBe(60_000);
    expect(buildWelcomeSms("Sule", "Harusi ya Edward Kiligo")).toBe(
      "Karibu, Sule.\n" +
      "Tunafurahi kuwa nawe kwenye Harusi ya Edward Kiligo. Uthibitisho wa kuingia umekamilika. Tunakutakia wakati Mwema.\n" +
      "Karibu sana."
    );
  });
});
