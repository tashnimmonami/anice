import { expect, test } from "./workspace-fixture";
import { capabilities, focusRoom } from "../../src/app/capabilities";
import branding from "../../config/branding.json" with { type: "json" };

test("keyboard entry, route focus and browser history", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(
    "Workspace overview · " + branding.displayName,
  );
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Browse capabilities" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", {
      name: "Capability directory",
      exact: true,
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Capabilities" }),
  ).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Workspace overview" }),
  ).toBeVisible();
});

test("all registered routes work directly and through the capability directory", async ({
  page,
}) => {
  for (const item of capabilities) {
    await page.goto("/capabilities");
    await page
      .getByRole("main")
      .getByRole("link", { name: new RegExp(item.title) })
      .click();
    await expect(page).toHaveURL(
      new URL(item.path, "http://127.0.0.1:4173").href,
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: item.title, level: 1 }),
    ).toBeVisible();
  }
});

test("small-screen navigation fits and reaches every destination", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  for (const item of capabilities) {
    const link = page
      .getByRole("navigation")
      .getByRole("link", { name: item.navLabel });
    await expect(link).toBeInViewport();
    await link.click();
    await expect(
      page.getByRole("heading", { name: item.title, level: 1 }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    if (item.id === focusRoom.id) {
      await expect(
        page.getByRole("navigation", { name: "Workspace" }),
      ).toBeHidden();
      await page.getByRole("link", { name: "Exit Focus Room" }).click();
      await expect(
        page.getByRole("navigation", { name: "Workspace" }),
      ).toBeVisible();
    }
  }
});

test("unrecognized routes recover to the overview", async ({ page }) => {
  await page.goto("/missing/path");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Return to overview" }).click();
  await expect(
    page.getByRole("heading", { name: "Workspace overview" }),
  ).toBeVisible();
});

test("license and notice downloads contain the published terms", async ({
  page,
  request,
}) => {
  await page.goto("/project");
  for (const [name, text] of [
    ["Application license", "GNU AFFERO GENERAL PUBLIC LICENSE"],
    ["Third-party notices", "Copyright (c) 2013-present Cole Bemis"],
  ] as const) {
    const link = page.getByRole("link", { name });
    const href = await link.getAttribute("href");
    expect(href).toBeTruthy();
    const response = await request.get(href!);
    expect(response.ok()).toBeTruthy();
    expect(await response.text()).toContain(text);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      link.click(),
    ]);
    expect(await download.failure()).toBeNull();
  }
});
