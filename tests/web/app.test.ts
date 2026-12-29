// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { initApp } from "../../src/web/app";

describe("web app DOM integration", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
    window.location.hash = "";
  });

  it("renders routes and synchronizes language without loading Phaser", () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    window.location.hash = "#/";
    initApp();

    expect(document.querySelectorAll(".game-card")).toHaveLength(3);
    expect(document.documentElement.lang).toBe("zh-CN");

    const search = document.getElementById("search-input") as HTMLInputElement;
    search.value = "snake";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    // jsdom does not consistently dispatch hashchange for programmatic hashes.
    window.dispatchEvent(new Event("hashchange"));

    expect(window.location.hash).toBe("#/search?q=snake");
    expect(document.querySelectorAll(".game-card")).toHaveLength(1);

    document.getElementById("lang-toggle")!.click();
    expect(document.documentElement.lang).toBe("en");
    expect((document.getElementById("search-input") as HTMLInputElement).placeholder).toBe(
      "Search games...",
    );
  });
});
