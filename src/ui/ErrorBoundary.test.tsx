// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

it("catches a failing child and exposes a recovery link without leaking the error", async () => {
  const host = document.createElement("div");
  const root = createRoot(host, { onCaughtError: () => {} });
  function BrokenPage(): never {
    throw new Error("sensitive test detail");
  }
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  try {
    await act(() =>
      root.render(
        <ErrorBoundary>
          <BrokenPage />
        </ErrorBoundary>,
      ),
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "couldn’t open",
    );
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/");
    expect(host.textContent).not.toContain("sensitive test detail");
  } finally {
    await act(() => root.unmount());
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  }
});
