// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { afterEach, describe, expect, it, vi } from "vitest";
import { KEY_STORAGE_NAME, checkSignature, loadOrCreateKey, sessionPayload, signPayload, signingAvailable, signingMessage } from "./recordSigning";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const memoryStore = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(KEY_STORAGE_NAME, initial);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("what a record signs", () => {
  it("is the name, the digest and the size of the log, one per line, whatever type the fields have", () => {
    expect(sessionPayload({ log_file: "a.log", log_sha256: "ab", log_bytes: 7 })).toBe("a.log\nab\n7");
    expect(sessionPayload({ log_file: undefined, log_sha256: null, log_bytes: 0 })).toBe("undefined\nnull\n0");
  });
  it("is the version line, the kind and the payload on three lines", () => {
    expect(new TextDecoder().decode(signingMessage("session", "x\ny"))).toBe("urtc-record/1\nsession\nx\ny");
  });
});

describe("whether this browser can sign", () => {
  it("is yes where Ed25519 can be generated", async () => {
    expect(await signingAvailable()).toBe(true);
  });
  it("is no when the browser refuses the algorithm", async () => {
    vi.stubGlobal("crypto", { subtle: { generateKey: () => Promise.reject(new Error("not supported")) } });
    expect(await signingAvailable()).toBe(false);
  });
});

describe("the key of this browser", () => {
  it("is made once, kept, and read back the second time", async () => {
    const store = memoryStore();
    const first = await loadOrCreateKey(store);
    expect(first?.kty).toBe("OKP");
    expect(store.data.get(KEY_STORAGE_NAME)).toBe(JSON.stringify(first));
    expect(await loadOrCreateKey(store)).toEqual(first);
  });
  it("is replaced when what was kept is not a usable Ed25519 key or not even JSON", async () => {
    for (const kept of ["{ nope", "null", JSON.stringify({ kty: "RSA", crv: "Ed25519", d: "a", x: "b" }), JSON.stringify({ kty: "OKP", crv: "Ed25519", x: "b" }), JSON.stringify({ kty: "OKP", crv: "P-256", d: "a", x: "b" })]) {
      const store = memoryStore(kept);
      const made = await loadOrCreateKey(store);
      expect(made?.d).toBeTruthy();
      expect(store.data.get(KEY_STORAGE_NAME)).toBe(JSON.stringify(made));
    }
  });
  it("is made without being kept where there is no storage, and the default storage is the one of the page", async () => {
    expect((await loadOrCreateKey(null))?.crv).toBe("Ed25519");
    vi.stubGlobal("localStorage", undefined);
    expect((await loadOrCreateKey())?.crv).toBe("Ed25519");
  });
  it("is nothing when the storage throws or the browser cannot make the key", async () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => undefined };
    expect(await loadOrCreateKey(broken)).toBeNull();
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("denied"); } });
    try {
      expect((await loadOrCreateKey())?.crv).toBe("Ed25519");
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
    }
    vi.stubGlobal("crypto", { subtle: { generateKey: () => Promise.reject(new Error("not supported")) } });
    expect(await loadOrCreateKey(memoryStore())).toBeNull();
  });
});

describe("signing and checking a payload", () => {
  it("gives no block without a key, without its public half, or with a key the browser cannot import", async () => {
    expect(await signPayload("session", "p", null)).toBeNull();
    expect(await signPayload("session", "p", {})).toBeNull();
    expect(await signPayload("session", "p", { kty: "OKP", crv: "Ed25519", d: "!", x: "AAAA" })).toBeNull();
  });
  it("checks a block it made as valid and the same block against another payload or kind as invalid", async () => {
    const jwk = await loadOrCreateKey(memoryStore());
    const block = await signPayload("session", "payload", jwk);
    expect(block?.algorithm).toBe("Ed25519");
    expect(block?.key_id).toHaveLength(16);
    expect(block?.public_key).toHaveLength(64);
    expect(block?.signature).toHaveLength(128);
    expect(await checkSignature(block, "session", "payload")).toEqual({ state: "valid", keyId: block?.key_id });
    expect(await checkSignature(block, "session", "other")).toEqual({ state: "invalid" });
    expect(await checkSignature(block, "other", "payload")).toEqual({ state: "invalid" });
  });
  it("calls a block absent when there is none and invalid when it is not shaped like one", async () => {
    expect(await checkSignature(undefined, "session", "p")).toEqual({ state: "absent" });
    expect(await checkSignature(null, "session", "p")).toEqual({ state: "absent" });
    for (const bad of ["text", 5, true]) expect(await checkSignature(bad, "session", "p")).toEqual({ state: "invalid" });
    const good = await signPayload("session", "p", await loadOrCreateKey(memoryStore()));
    expect(good).not.toBeNull();
    const block = good as NonNullable<typeof good>;
    const variants: unknown[] = [
      { ...block, algorithm: "RSA" },
      { ...block, public_key: 5 },
      { ...block, signature: undefined },
      { ...block, key_id: 7 },
      { ...block, public_key: "zz" + block.public_key.slice(2) },
      { ...block, public_key: block.public_key.slice(2) },
      { ...block, public_key: block.public_key + "0" },
      { ...block, signature: block.signature.slice(2) },
      { ...block, signature: "g" + block.signature.slice(1) },
      { ...block, key_id: "0000000000000000" },
      [],
    ];
    for (const variant of variants) expect(await checkSignature(variant, "session", "p")).toEqual({ state: "invalid" });
  });
  it("says unchecked, not invalid, when the browser cannot verify Ed25519", async () => {
    const block = await signPayload("session", "p", await loadOrCreateKey(memoryStore()));
    const real = crypto.subtle;
    vi.stubGlobal("crypto", {
      subtle: { digest: real.digest.bind(real), importKey: () => Promise.reject(new Error("not supported")) },
    });
    expect(await checkSignature(block, "session", "p")).toEqual({ state: "unchecked" });
  });
});
