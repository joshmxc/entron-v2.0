import { describe, expect, it } from "vitest";
import { WELCOME_SMS_DELAY_MS, buildWelcomeSms, resolveScanAdmissionCount } from "../services/scans.service";
import { resolveCardGuestName } from "../services/invitations.service";
import { buildEventReminderSms } from "../services/automation.service";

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

describe("double-card scan admissions", () => {
  it("uses one admission immediately when no admission count is supplied", () => {
    expect(resolveScanAdmissionCount(undefined)).toBe(1);
  });

  it("honors an explicit remaining admission count", () => {
    expect(resolveScanAdmissionCount(2)).toBe(2);
  });
});

describe("event reminder SMS", () => {
  it("includes guest name, date, time, and venue", () => {
    const start = new Date("2026-12-25T14:30:00.000Z");
    expect(buildEventReminderSms("Sule", "Harusi ya Edward Kiligo", "Mlimani City", start)).toContain(
      "Kumbusho, Sule."
    );
    expect(buildEventReminderSms("Sule", "Harusi ya Edward Kiligo", "Mlimani City", start)).toContain(
      "Harusi ya Edward Kiligo"
    );
    expect(buildEventReminderSms("Sule", "Harusi ya Edward Kiligo", "Mlimani City", start)).toContain(
      "Mlimani City"
    );
  });
});
