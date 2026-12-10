import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app";

describe("Entron API security smoke tests", () => {
  it("rejects protected routes without an access token", async () => {
    const response = await request(app).get("/api/v1/events");
    expect(response.status).toBe(401);
  });

  it("rejects scheduled-message processing without the cron secret", async () => {
    const response = await request(app).post("/api/v1/scheduled/process");
    expect(response.status).toBe(401);
  });

  it("returns the API 404 shape for unknown routes", async () => {
    const response = await request(app).get("/api/v1/unknown-route");
    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  it("rejects an invalid refresh token", async () => {
    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "invalid-refresh-token" });
    expect(response.status).toBe(401);
  });
});
