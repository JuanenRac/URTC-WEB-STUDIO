// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { afterEach, describe, expect, it, vi } from "vitest";
import { REVOKE_DELAY_MS, downloadBlob } from "./download";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("saving a blob as a file", () => {
  it("attaches the link while it is clicked, takes it away, and releases the address only later", () => {
    const events: string[] = [];
    const link = {
      href: "",
      download: "",
      style: { display: "" },
      click: () => events.push("click"),
      remove: () => events.push("remove"),
    };
    const env = {
      document: { createElement: vi.fn(() => link), body: { appendChild: vi.fn(() => events.push("append")) } } as unknown as Pick<Document, "createElement" | "body">,
      url: { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn(() => events.push("revoke")) },
      later: vi.fn((fn: () => void, ms: number) => {
        events.push(`later ${ms}`);
        fn();
        return 1;
      }),
    };
    downloadBlob(new Blob(["x"]), "file.json", env);
    expect(link.href).toBe("blob:x");
    expect(link.download).toBe("file.json");
    expect(link.style.display).toBe("none");
    expect(events).toEqual(["append", "click", "remove", `later ${REVOKE_DELAY_MS}`, "revoke"]);
    expect(env.url.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });

  it("uses the page, the URL object and a timer when no environment is given", () => {
    vi.useFakeTimers();
    const events: string[] = [];
    const link = { href: "", download: "", style: { display: "" }, click: () => events.push("click"), remove: () => events.push("remove") };
    vi.stubGlobal("document", { createElement: () => link, body: { appendChild: () => events.push("append") } });
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:page");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    downloadBlob(new Blob(["x"]), "a.txt");
    expect(create).toHaveBeenCalledTimes(1);
    expect(link.download).toBe("a.txt");
    expect(events).toEqual(["append", "click", "remove"]);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_DELAY_MS - 1);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith("blob:page");
  });
});
