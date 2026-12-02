import { expect, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "../../playwright.config";

export async function unlock(page: Page) {
  await page.goto("/unlock");
  await page.getByLabel("Şifre").fill(E2E_PASSWORD);
  await page.getByTestId("enter").click();
  await page.waitForURL("**/");
  await expect(page.getByTestId("open-box")).toBeVisible();
}

export async function enterStory(page: Page) {
  await unlock(page);
  await page.getByTestId("open-box").click();
  await page.getByTestId("open-letter").click();
  await expect(page.locator('[data-scene="0"]')).toBeVisible();
}
