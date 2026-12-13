import { expect, test } from "@playwright/test";

const title = "What should your workspace feel like?";
const continueLabel = "Continue Locally Without an Account";

for (const width of [320, 820, 1440]) {
  test(
    "both families preview Light and Dark at " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.emulateMedia({
        colorScheme: "light",
        reducedMotion: "reduce",
      });
      await page.goto("/design-preview");
      const onboarding = page.getByRole("dialog", { name: title });
      await expect(onboarding.getByRole("heading")).toBeFocused();
      await expect(onboarding).toHaveCSS("animation-name", "none");
      const palettes = {
        Expressive: { light: "rgb(250, 248, 242)", dark: "rgb(18, 17, 22)" },
        Professional: { light: "rgb(245, 247, 250)", dark: "rgb(14, 19, 27)" },
      } as const;

      for (const choice of ["Light", "Dark"] as const) {
        await onboarding.getByText(choice, { exact: true }).click();
        const appearance = choice === "Dark" ? "dark" : "light";
        for (const family of ["Expressive", "Professional"] as const) {
          await onboarding.getByText(family, { exact: true }).click();
          await expect(
            onboarding.getByRole("radio", { name: family }),
          ).toBeChecked();
          await expect(onboarding).toHaveAttribute(
            "data-appearance",
            appearance,
          );
          await expect(onboarding).toHaveAttribute(
            "data-family",
            family.toLowerCase(),
          );
          await expect(
            onboarding.locator(
              '.style-preview[data-family="' + family.toLowerCase() + '"]',
            ),
          ).toHaveCSS("background-color", palettes[family][appearance]);
        }
      }

      const space = onboarding.locator(".onboarding-body");
      expect(await space.evaluate((element) => element.scrollWidth)).toBe(
        await space.evaluate((element) => element.clientWidth),
      );
      await onboarding.getByText("Compact", { exact: true }).click();
      await expect(
        onboarding.getByRole("radio", { name: "Professional" }),
      ).toBeChecked();
      await expect(onboarding.locator(".preview-sheet").first()).toHaveCSS(
        "padding",
        width === 320 ? "6px" : "8px",
      );
      const slider = onboarding.getByRole("slider", { name: "Note text size" });
      await slider.focus();
      await slider.press("End");
      await expect(
        onboarding.getByText("Ideas worth keeping.").first(),
      ).toHaveCSS("font-size", "24px");
      await onboarding.getByRole("button", { name: continueLabel }).click();
      await expect(onboarding).toBeHidden();
      await expect(page.getByRole("main")).toBeFocused();
      await expect(page).toHaveURL(/design-preview$/);
      await expect(page.locator("html")).toHaveAttribute(
        "data-density",
        "compact",
      );
      await expect(page.locator(".note-card .note-paper")).toHaveCSS(
        "font-size",
        "24px",
      );
      await page.reload();
      await expect(onboarding).toBeHidden();
      await expect(page.locator("html")).toHaveAttribute(
        "data-family",
        "professional",
      );
      await expect(page.locator("html")).toHaveAttribute(
        "data-appearance",
        "dark",
      );
    },
  );
}

test("keyboard preview follows Match Device and skipping discards the draft", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const onboarding = page.getByRole("dialog", { name: title });
  const express = onboarding.getByRole("radio", { name: "Expressive" });
  await expect(onboarding.getByRole("heading")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(express).toBeFocused();
  await expect(onboarding.locator(".family-choice").first()).toHaveCSS(
    "outline-style",
    "solid",
  );
  await page.keyboard.press("ArrowRight");
  await expect(
    onboarding.getByRole("radio", { name: "Professional" }),
  ).toBeChecked();
  await expect(
    onboarding.getByRole("radio", { name: "Match Device" }),
  ).toBeChecked();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(onboarding).toHaveAttribute("data-appearance", "dark");
  const generation = onboarding.getByRole("combobox", {
    name: "Generation (optional)",
  });
  await expect(generation.locator("option").allTextContents()).resolves.toEqual(
    [
      "No selection",
      "Gen Alpha",
      "Gen Z",
      "Millennials / Generation Y",
      "Generation X",
      "Other",
      "Prefer not to say",
    ],
  );
  await generation.selectOption("gen-alpha");
  await expect(
    onboarding.getByRole("button", { name: continueLabel }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(onboarding).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute(
    "data-family",
    "expressive",
  );
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("anice.personalization")!),
    ),
  ).toMatchObject({
    version: 1,
    onboarding: "skipped",
    generation: "",
    preference: "device",
  });
  await page.reload();
  await expect(onboarding).toBeHidden();
});

test("generation stays local, can be edited later and resets without touching workspace data", async ({
  page,
}) => {
  const requests: { method: string; url: string }[] = [];
  page.on("request", (request) =>
    requests.push({ method: request.method(), url: request.url() }),
  );
  await page.goto("/design-preview");
  const onboarding = page.getByRole("dialog", { name: title });
  const generationLabel = "Generation (optional)";
  await onboarding
    .getByRole("combobox", { name: generationLabel })
    .selectOption("gen-z");
  await onboarding.getByText("Professional", { exact: true }).click();
  await onboarding.getByText("Dark", { exact: true }).click();
  await onboarding.getByRole("button", { name: continueLabel }).click();
  expect(
    requests.every(
      ({ method, url }) =>
        method === "GET" && new URL(url).origin === new URL(page.url()).origin,
    ),
  ).toBe(true);
  expect(requests.some(({ url }) => url.includes("gen-z"))).toBe(false);
  await page.reload();

  await page.getByRole("tab", { name: "Component states" }).click();
  const draft = page.getByRole("textbox", { name: /practice draft/i });
  await draft.fill("Keep my current draft");
  await page.evaluate(() =>
    localStorage.setItem("test-workspace-record", "keep"),
  );
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const generation = settings.getByRole("combobox", { name: generationLabel });
  await expect(generation).toHaveValue("gen-z");
  await generation.selectOption("other");
  await settings.getByRole("button", { name: "Reset personalization" }).click();
  await expect(settings.getByRole("button", { name: "Cancel" })).toBeFocused();
  await settings.getByRole("button", { name: "Cancel" }).click();
  await expect(generation).toHaveValue("other");
  await settings.getByRole("button", { name: "Reset personalization" }).click();
  await settings.getByRole("button", { name: "Reset preferences" }).click();
  await expect(generation).toHaveValue("");
  await expect(
    settings.getByRole("checkbox", { name: "Match Device" }),
  ).toBeChecked();
  await expect(
    settings.getByRole("slider", { name: "Note text size" }),
  ).toHaveValue("17");
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(draft).toHaveValue("Keep my current draft");
  await expect(page).toHaveURL(/design-preview$/);
  expect(
    await page.evaluate(() => localStorage.getItem("test-workspace-record")),
  ).toBe("keep");
  await page.reload();
  await expect(onboarding).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute(
    "data-family",
    "expressive",
  );
});

test("legacy preferences survive the first write and the versioned record styles the first frame", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("anice.style-family", "professional");
    localStorage.setItem("anice.appearance", "light");
    localStorage.setItem("anice.density", "compact");
    localStorage.setItem("anice.note-text-size", "23");
  });
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: title })).toBeHidden();
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Workspace style").selectOption("expressive-dark");
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("anice.personalization")!),
    ),
  ).toMatchObject({
    version: 1,
    onboarding: "skipped",
    family: "expressive",
    preference: "dark",
    density: "compact",
    noteSize: 23,
  });
  await page.route("**/assets/**", (route) => route.abort());
  await page.reload();
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(18, 17, 22)",
  );
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
});

test("a failed save still lets users skip and enter the workspace", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota reached", "QuotaExceededError");
    };
  });
  await page.goto("/");
  const onboarding = page.getByRole("dialog", { name: title });
  await onboarding.getByRole("button", { name: "Skip onboarding" }).click();
  await expect(onboarding).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Personalization could not be saved" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation")).toBeVisible();
});

test("an older app preserves a newer personalization record", async ({
  page,
}) => {
  const newer = JSON.stringify({
    version: 2,
    onboarding: "completed",
    later: "keep",
  });
  await page.addInitScript((record) => {
    localStorage.setItem("anice.personalization", record);
  }, newer);
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: title })).toBeHidden();
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings
    .getByLabel("Workspace style")
    .selectOption("professional-dark");
  await expect(page.locator("html")).toHaveAttribute(
    "data-family",
    "professional",
  );
  await expect(
    settings.getByText(/Personalization could not be saved/),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("anice.personalization")),
  ).toBe(newer);
});
