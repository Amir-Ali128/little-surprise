import { expect, test } from "@playwright/test";
import { unlock } from "./helpers";

test.describe("private access", () => {
  test("story, models and APIs are unreachable without a session", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/unlock$/);
    for (const path of ["/api/note", "/models/tone/meta.json", "/models/recommend/tfidf.json", "/models/vision/model.onnx"]) {
      const r = await request.get(path);
      expect(r.status(), path).toBe(401);
    }
    const html = await (await request.get("/unlock")).text();
    // personal story text must not be in the public entrance page
    for (const s of ["Melek olduğunu", "Hepsi bu.", "Tannaz", "Bunu bulacağını"]) expect(html).not.toContain(s);
  });

  test("wrong password shows the original V2 error; right password opens the gift", async ({ page }) => {
    await page.goto("/unlock");
    await page.getByTestId("enter").click();
    await expect(page.getByText("Önce şifreyi yazmalısın.")).toBeVisible();
    await page.getByLabel("Şifre").fill("not-it");
    await page.getByTestId("enter").click();
    await expect(page.getByText("Şifre doğru değil.")).toBeVisible();
    await unlock(page);
    await expect(page.getByText("for Tannaz · برای تو")).toBeVisible();
  });

  test("session cookie is HttpOnly + SameSite=Strict and logout clears it", async ({ page, context }) => {
    await unlock(page);
    const cookie = (await context.cookies()).find((c) => c.name === "ls_session")!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Strict");
    const r = await page.request.post("/api/lock", { headers: { Origin: new URL(page.url()).origin } });
    expect(r.ok()).toBe(true);
    await page.goto("/");
    await expect(page).toHaveURL(/\/unlock$/);
  });

  test("security headers and no indexing", async ({ request }) => {
    const r = await request.get("/unlock");
    const h = r.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-robots-tag"]).toContain("noindex");
    expect(h["referrer-policy"]).toBe("no-referrer");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
    expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  });

  test("cross-site unlock attempts are refused and attempts are rate-limited", async ({ request }) => {
    const cross = await request.post("/api/unlock", { data: { password: "x" }, headers: { "Sec-Fetch-Site": "cross-site" } });
    expect(cross.status()).toBe(403);
    const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) {
      const r = await request.post("/api/unlock", { data: { password: `guess-${i}` }, headers: { "X-Forwarded-For": ip } });
      statuses.push(r.status());
    }
    expect(statuses.slice(0, 6).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(6)).toEqual([429, 429]);
  });
});
