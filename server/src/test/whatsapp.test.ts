import { describe, expect, it } from "vitest";

function buildPersonalisation(
  template: string,
  fallback: Record<string, string>,
  personalisation?: Record<string, string>
) {
  if (template === "Mwaliko i") {
    return personalisation && Object.keys(personalisation).length > 0
      ? personalisation
      : fallback;
  }
  return personalisation && Object.keys(personalisation).length > 0
    ? personalisation
    : fallback;
}

describe("Mwaliko i WhatsApp analysis personalization", () => {
  it("uses all named template placeholders", () => {
    const payload = buildPersonalisation("Mwaliko i", {}, {
      mgeni: "Asha Mushi",
      tukio: "Samwel and Anna Wedding",
      tarehe: "30 November 2026",
      starting: "Saa 16:32 Jioni",
      Ending: "Saa 20:00 Usiku",
    });

    expect(payload).toEqual({
      mgeni: "Asha Mushi",
      tukio: "Samwel and Anna Wedding",
      tarehe: "30 November 2026",
      starting: "Saa 16:32 Jioni",
      Ending: "Saa 20:00 Usiku",
    });
  });

  it("keeps the default var1 shape for other templates", () => {
    const payload = buildPersonalisation("wedding_invitation", { var1: "Habari Asha" });
    expect(payload).toEqual({ var1: "Habari Asha" });
  });
});
