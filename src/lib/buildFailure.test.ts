// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// A build that fails says so and ends with an error: the scripts are run with an npm that fails. Each system runs its own script.
import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const windows = process.platform === "win32";
const script = windows ? "build.bat" : "build.sh";
let folder = "";
afterEach(() => { rmSync(folder, { recursive: true, force: true }); });

/** Runs a copy of the build script with an npm that ends with `code` for the named command and with 0 otherwise. */
function build(failing: string, code: number) {
  folder = mkdtempSync(join(tmpdir(), "urtc-build-"));
  copyFileSync(resolve(__dirname, "../..", script), join(folder, script));
  copyFileSync(resolve(__dirname, "../..", "urtc.project.json"), join(folder, "urtc.project.json"));
  if (windows) {
    writeFileSync(join(folder, "npm.cmd"), `@echo off\r\nif "%1"=="${failing}" exit /b ${code}\r\nexit /b 0\r\n`);
  } else {
    writeFileSync(join(folder, "npm"), `#!/bin/sh\n[ "$1" = "${failing}" ] && exit ${code}\nexit 0\n`);
    chmodSync(join(folder, "npm"), 0o755);
  }
  const environment: NodeJS.ProcessEnv = { ...process.env, CI: "1", PRETTY_RUN: "1" };
  const pathName = Object.keys(environment).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
  environment[pathName] = `${folder}${delimiter}${environment[pathName] ?? ""}`;
  return spawnSync(windows ? "cmd" : "bash", windows ? ["/d", "/c", script] : [script], { cwd: folder, env: environment, encoding: "utf8", timeout: 60_000 });
}

describe("the build script of this system", () => {
  for (const failing of ["ci", "run"]) {
    it(`does not say it built when "npm ${failing}" fails`, () => {
      const result = build(failing, 3);
      expect(result.stdout).not.toContain("Build complete!");
      expect(result.stdout).toContain("BUILD FAILED");
      expect(result.status).toBe(1);
    });
  }

  it("ends well when every step does", () => {
    const result = build("nothing", 3);
    expect(result.stdout).toContain("Build complete!");
    expect(result.status).toBe(0);
  });
});
