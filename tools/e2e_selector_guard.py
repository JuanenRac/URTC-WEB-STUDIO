#!/usr/bin/env python3
# =============================================================================
# URTC-WEB-STUDIO - tools/e2e_selector_guard.py
# Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
# GPL-3.0-or-later - see LICENSE
# =============================================================================
"""The end-to-end checks must still find, in the source of the page, what they look for.

An end-to-end check names parts of the page by an attribute or an id (a test id, the ``accept`` list of a file input, an ``#id``). When the page
changes and the check does not, the check waits for something that is not there any more and fails (or, worse, nobody runs it for a while and it
goes stale unnoticed). This guard reads the files of ``e2e/`` as text and checks that each of these names still appears in ``src/`` (and in
``index.html``, the shell of the page), without a browser and without the network. Standard library only.

* ``getByTestId('x')`` and ``[data-testid="x"]``: ``data-testid="x"`` must exist (a test id built with ``${...}`` matches by its fixed prefix).
* ``[accept="..."]``: the exact list must be a complete string literal in the source.
* ``#id`` and ``[id="x"]`` in a ``locator('...')``: an ``id="x"`` (or ``id: 'x'``) must exist.

The test files of ``src/`` are not counted as source: a name that only a test mentions is not on the page.

    python tools/e2e_selector_guard.py [--repo PATH]

Prints one line per problem and ``E2E_SELECTORS=PASS`` or ``E2E_SELECTORS=FAIL <n>``; exits 1 on a problem.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

_SOURCE_SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".html", ".css"}
_TEST_FILE = re.compile(r"\.(test|spec)\.|\.dom\.test\.")

_TESTID_CALL = re.compile(r"""getByTestId\(\s*(['"`])(.*?)\1""")
_TESTID_ATTR = re.compile(r"""data-testid(?:=|\\?=)\\?["']?([\w.${}:-]+)""")
_ACCEPT_ATTR = re.compile(r"""\[accept=(?:"([^"]*)"|'([^']*)')\]""")
_LOCATOR = re.compile(r"""locator\(\s*(['"`])(.*?)\1""")
_ID_HASH = re.compile(r"""(?:^|[\s>+~(,])#([A-Za-z_][\w-]*)""")
_ID_ATTR = re.compile(r"""\[id=(?:"([^"]*)"|'([^']*)')\]""")

_SRC_TESTID = re.compile(r"""data-testid=(?:"([^"]+)"|\{\s*["'`]([^"'`]+)["'`]\s*\})""")
_SRC_TESTID_DYNAMIC = re.compile(r"""data-testid=\{`([^`$]*)\$\{""")


def source_text(root: Path) -> str:
    """The text of the source of the page: ``src/`` without its test files, and ``index.html``."""
    parts: list[str] = []
    files = [path for path in sorted((root / "src").rglob("*")) if path.is_file()] if (root / "src").is_dir() else []
    files.append(root / "index.html")
    for path in files:
        if path.suffix not in _SOURCE_SUFFIXES or _TEST_FILE.search(path.name) or not path.is_file():
            continue
        parts.append(path.read_text(encoding="utf-8", errors="replace"))
    return "\n".join(parts)


def used_selectors(text: str) -> dict[str, set[str]]:
    """What one end-to-end file looks for: ``{"testid": {...}, "accept": {...}, "id": {...}}``."""
    found: dict[str, set[str]] = {"testid": set(), "accept": set(), "id": set()}
    for match in _TESTID_CALL.finditer(text):
        found["testid"].add(match.group(2))
    for match in _TESTID_ATTR.finditer(text):
        found["testid"].add(match.group(1))
    for match in _ACCEPT_ATTR.finditer(text):
        found["accept"].add(match.group(1) if match.group(1) is not None else match.group(2))
    for match in _LOCATOR.finditer(text):
        selector = match.group(2)
        found["id"].update(_ID_HASH.findall(selector))
        for attr in _ID_ATTR.finditer(selector):
            found["id"].add(attr.group(1) if attr.group(1) is not None else attr.group(2))
    return found


def check(e2e_text: dict[str, str], source: str) -> list[str]:
    """The problems: one line for each name that an end-to-end file looks for and the source no longer has."""
    testids = {m.group(1) or m.group(2) for m in _SRC_TESTID.finditer(source)}
    prefixes = {m.group(1) for m in _SRC_TESTID_DYNAMIC.finditer(source)}
    problems: list[str] = []
    for name in sorted(e2e_text):
        used = used_selectors(e2e_text[name])
        for testid in sorted(used["testid"]):
            if "${" in testid:
                continue
            if testid not in testids and not any(prefix and testid.startswith(prefix) for prefix in prefixes):
                problems.append(f"{name}: the test id {testid!r} is not in the source of the page")
        for accept in sorted(used["accept"]):
            if not re.search(r"""(["'`])""" + re.escape(accept) + r"""\1""", source):
                problems.append(f"{name}: no file input of the source accepts exactly {accept!r}")
        for ident in sorted(used["id"]):
            if not re.search(r"""\bid\s*[=:]\s*\{?\s*["'`]""" + re.escape(ident) + r"""["'`]""", source):
                problems.append(f"{name}: the id #{ident} is not in the source of the page")
    return problems


def run_in_ci(root: Path) -> list[str]:
    """What the CI of a repository reports about its end-to-end selectors (nothing when it has no ``e2e/`` folder)."""
    folder = root / "e2e"
    if not folder.is_dir():
        return []
    e2e_text = {
        path.relative_to(root).as_posix(): path.read_text(encoding="utf-8", errors="replace")
        for path in sorted(folder.rglob("*.ts"))
    }
    return check(e2e_text, source_text(root))


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repo", type=Path)
    args = parser.parse_args(argv)
    found = run_in_ci(args.repo or Path(__file__).resolve().parents[1])
    for problem in found:
        print(problem)
    print("E2E_SELECTORS=PASS" if not found else f"E2E_SELECTORS=FAIL {len(found)}")
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
