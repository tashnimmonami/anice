import { test as base } from "@playwright/test";

export { expect, type Page } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      // These journeys exercise an existing workspace. A legacy default keeps
      // first-run onboarding out of the way without overriding other fixtures.
      if (localStorage.getItem("anice.black-canvas") === null) {
        localStorage.setItem("anice.black-canvas", "false");
      }
    });
    await use(page);
  },
});
