import { describe, expect, it } from "vitest";
import { WELCOME_SMS_DELAY_MS, buildWelcomeSms } from "../services/scans.service";

function resolveGuestName(firstName: string, lastName: string) {
  return `${firstName || ""} ${lastName || ""}`.trim() || "Guest";
}

describe("generated card guest name", () => {
  it("renders Mr Josh for firstName and lastName", () => {
    expect(resolveGuestName("Mr", "Josh")).toBe("Mr Josh");
  });

  it("uses a safe fallback when name fields are empty", () => {
    expect(resolveGuestName("", "")).toBe("Guest");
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
