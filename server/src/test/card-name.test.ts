import { describe, expect, it } from "vitest";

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
