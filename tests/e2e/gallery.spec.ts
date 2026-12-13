import { expect, test } from "./workspace-fixture";
import { styles } from "../../src/app/appearance";

test("Professional Dark starts before assets and keeps its slate canvas", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("anice.style-family", "professional");
    localStorage.setItem("anice.appearance", "dark");
    localStorage.setItem("anice.black-canvas", "true");
  });
  await page.route("**/assets/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(14, 19, 27)",
  );
});

for (const style of styles) {
  test(
    style.label +
      " gallery uses readable rendered controls and preserves drafts",
    async ({ page }) => {
      await page.setViewportSize({
        width: style.appearance === "dark" ? 320 : 1440,
        height: 800,
      });
      await page.goto("/design-preview");
      await page.getByRole("tab", { name: "Component states" }).click();
      const gallery = page.getByRole("tabpanel", { name: "Component states" });
      const draft = gallery.getByRole("textbox", { name: /Practice draft/ });
      await draft.fill("Local working draft");
      const input = gallery.getByRole("textbox", { name: "Note title" });
      await input.fill("Field study");
      const styleControl = gallery.getByLabel("Workspace style");
      await styleControl.selectOption(style.value);
      await expect(page.locator("html")).toHaveAttribute(
        "data-family",
        style.family,
      );
      await expect(page.locator("html")).toHaveAttribute(
        "data-appearance",
        style.appearance,
      );
      await expect(draft).toHaveValue("Local working draft");
      await expect(input).toHaveValue("Field study");
      await expect(
        page.getByRole("tab", { name: "Component states" }),
      ).toHaveAttribute("aria-selected", "true");
      await expect(
        gallery
          .getByRole("status")
          .filter({ hasText: "Connection unavailable" }),
      ).toBeVisible();
      const activity = gallery.getByText("View activity counts", {
        exact: true,
      });
      await activity.click();
      await expect(
        gallery
          .getByRole("table", { name: "Daily activity by week" })
          .getByRole("row"),
      ).toHaveCount(13);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(await page.evaluate(() => innerWidth));
      await page.keyboard.press("Tab");
      await input.focus();
      await expect(input).toBeFocused();
      await expect(input).toHaveCSS("outline-style", "solid");
      const results = await page.evaluate(() => {
        const node = (selector: string) =>
          document.querySelector<HTMLElement>(selector)!;
        const background = (element: HTMLElement): string => {
          const color = getComputedStyle(element).backgroundColor;
          return color === "rgba(0, 0, 0, 0)" && element.parentElement
            ? background(element.parentElement)
            : color;
        };
        function contrast(first: string, second: string) {
          const lightness = (color: string) => {
            const channels = color
              .match(/[\d.]+/g)!
              .slice(0, 3)
              .map((value) => Number(value) / 255);
            return channels.reduce(
              (sum, c, index) =>
                sum +
                (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) *
                  [0.2126, 0.7152, 0.0722][index]!,
              0,
            );
          };
          const a = lightness(first) + 0.05,
            b = lightness(second) + 0.05;
          return Math.max(a, b) / Math.min(a, b);
        }
        return [
          ["main h1", "color", 3],
          [".topbar .primary", "color", 4.5],
          [".page-search input", "borderTopColor", 3],
          [".page-search input", "placeholder", 4.5],
          [".gallery-heading select", "color", 4.5],
          [".gallery-fields textarea", "color", 4.5],
          [".gallery-fields input:focus", "outlineColor", 3],
          [".gallery-check input", "accentColor", 3],
          [".state-offline p", "color", 4.5],
          [".state-error h2", "color", 4.5],
          [".spinner", "borderTopColor", 3],
          [".gallery-nav [aria-current=page]", "indicator", 3],
          [".tabs [aria-selected=true]", "borderBottomColor", 3],
        ].map(([selector, property, min]) => {
          const element = node(String(selector));
          const computed = getComputedStyle(element);
          const color =
            property === "placeholder"
              ? getComputedStyle(element, "::placeholder").color
              : property === "indicator"
                ? computed.boxShadow.match(/rgb\([^)]+\)/)![0]
                : computed[property as "color"];
          return {
            selector,
            min: Number(min),
            ratio: contrast(color, background(element)),
          };
        });
      });
      for (const item of results)
        expect(item.ratio, String(item.selector)).toBeGreaterThanOrEqual(
          item.min,
        );

      const trigger = gallery.getByRole("button", { name: "Preview removal" });
      await trigger.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Remove example note?" });
      const remove = dialog.getByRole("button", { name: "Remove sample" });
      await expect(
        dialog.getByRole("button", { name: "Close dialog" }),
      ).toBeFocused();
      const ratio = await remove.evaluate((element) => {
        const css = getComputedStyle(element);
        const luminance = (value: string) =>
          value
            .match(/\d+/g)!
            .map(Number)
            .slice(0, 3)
            .reduce((sum, n, index) => {
              const c = n / 255;
              return (
                sum +
                (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) *
                  [0.2126, 0.7152, 0.0722][index]!
              );
            }, 0.05);
        const first = luminance(css.color),
          second = luminance(css.backgroundColor);
        return Math.max(first, second) / Math.min(first, second);
      });
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      await remove.click();
      await expect(trigger).toBeFocused();
      await expect(
        gallery.getByText("Sample removed from this gallery."),
      ).toBeVisible();
      await gallery.getByRole("button", { name: "Undo removal" }).click();
      await expect(
        gallery.getByText("Fieldwork draft is in this gallery."),
      ).toBeVisible();
      await page.reload();
      await page.getByRole("tab", { name: "Component states" }).click();
      await expect(styleControl).toHaveValue(style.value);
    },
  );
}
