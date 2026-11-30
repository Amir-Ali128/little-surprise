import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { enterStory, unlock } from "./helpers";

test("full story keeps every original sentence in order", async ({ page }) => {
  await enterStory(page);
  const expectScene = async (i: number, texts: string[]) => {
    const scene = page.locator(`[data-scene="${i}"]`);
    await expect(scene).toBeVisible();
    for (const t of texts) await expect(scene).toContainText(t);
  };
  await expectScene(0, ["01 · FOR YOU", "Melek olduğunu", "bilmeyen meleğe.", "Bu sayfa büyük bir şey söylemek için değil."]);
  await page.getByTestId("next").click();
  await expectScene(1, ["02 · A LITTLE THOUGHT", "Bazı insanlar", "fark etmeden iz bırakır."]);
  await page.getByTestId("next").click();
  await expectScene(2, ["فرشته‌ای که نمی‌دانست فرشته است", "Melek olduğunu bilmeyen melek."]);
  await page.getByTestId("next").click();
  await expectScene(3, ["04 · WHY THIS EXISTS", "Bir kutuya sığmayan", "küçük bir parça.", "“bunu gerçekten benim için yapmış”"]);
  await page.getByTestId("next").click();
  await expectScene(4, ["05 · JUST FOR THIS MOMENT", "Yalnızca bu an için."]);
  // no API key in e2e -> the offline fallback shows an ORIGINAL message
  await expect(page.getByTestId("ai-card").locator(".ai-tr")).toBeVisible();
  await page.getByTestId("next").click();
  await expectScene(5, ["06 · THAT'S ALL", "Hepsi bu.", "— Amir", "Bu, kutunun içindeki her şey değildi."]);
});

test("hidden carbon heart still reveals the original message", async ({ page }) => {
  await enterStory(page);
  await page.getByTestId("carbon-heart").focus();
  await page.keyboard.press("Enter");
  const egg = page.getByTestId("easter");
  await expect(egg).toContainText("Bunu bulacağını tahmin etmiştim.");
  await expect(egg).toContainText("پیدایش کردی.");
  await page.keyboard.press("Escape");
  await expect(egg).toBeHidden();
});

test("night lab: manual atmosphere, local tone model and semantic search", async ({ page }) => {
  await enterStory(page);
  await page.getByTestId("open-lab").click();
  const lab = page.getByTestId("lab");
  await lab.getByRole("button", { name: "Takımyıldızı" }).click();
  await expect(lab.getByRole("button", { name: "Takımyıldızı" })).toHaveAttribute("aria-pressed", "true");
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await lab.getByLabel("Bir kelime ya da cümle (TR · FA · EN)").fill("gülüşün ve yıldızlar");
  await page.getByTestId("lab-analyse").click();
  await expect(page.getByTestId("lab-results")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("lab-results").locator("li").first()).toBeVisible();
  // visitor text never leaves the browser: no request carries it
  expect(requests.some((u) => u.includes("yıldız") || u.includes("y%C4%B1ld%C4%B1z"))).toBe(false);
  expect(requests.every((u) => u.startsWith(new URL(page.url()).origin))).toBe(true);
});

test("no horizontal overflow and readable layout on every viewport", async ({ page }) => {
  await enterStory(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const box = await page.locator('[data-scene="0"]').boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
});

test("accessibility: no serious or critical axe violations", async ({ page }) => {
  await page.goto("/unlock");
  let r = await new AxeBuilder({ page: page as never }).analyze();
  expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  await unlock(page);
  await page.getByTestId("open-box").click();
  await page.getByTestId("open-letter").click();
  await expect(page.locator('[data-scene="0"]')).toBeVisible();
  r = await new AxeBuilder({ page: page as never }).exclude("canvas").analyze();
  expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});

test("browser ONNX inference matches the Python export (parity)", async ({ page }) => {
  const cases: { text: string; probs: number[] }[] = JSON.parse(readFileSync(join(__dirname, "../fixtures/tone/onnx_cases.json"), "utf8"));
  await enterStory(page);
  await page.getByTestId("open-lab").click();
  const input = page.getByTestId("lab").getByLabel("Bir kelime ya da cümle (TR · FA · EN)");
  for (const c of cases.filter((x) => x.text.trim()).slice(0, 4)) {
    await input.fill(c.text);
    await page.getByTestId("lab-analyse").click();
    const expected = Math.max(c.probs[0]!, c.probs[1]!);
    await expect
      .poll(async () => Number(await page.getByTestId("lab-results").getAttribute("data-confidence")), { timeout: 60_000 })
      .toBeCloseTo(expected, 4);
  }
});
