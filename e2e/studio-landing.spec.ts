import { expect, test } from "@playwright/test";

test("vitrine : essai sans compte, application installable, accès à l'inscription", async ({ page }) => {
  await page.goto("/studio/");
  await expect(page.getByTestId("landing")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("3D");
  // Essai sans compte : vêtement, couleur et texte.
  await page.getByRole("button", { name: "Hoodie" }).click();
  await expect(page.getByRole("button", { name: "Hoodie" })).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("lp-text").fill("Sommet");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  // Application installable : manifeste, icônes et service worker servis par la même origine.
  const manifest = await (await page.request.get("/studio/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/studio/");
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200);
  expect((await page.request.get("/studio/sw.js")).status()).toBe(200);
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration("/studio/")))).toBe(true);
  await expect(page.getByTestId("lp-install").first()).toBeVisible();
  await page.getByRole("link", { name: "Créer mon vêtement" }).first().click();
  await expect(page).toHaveURL(/\/studio\/signup/);
});
