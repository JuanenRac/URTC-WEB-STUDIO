# =============================================================================
# URTC-WEB-STUDIO - tools/test_e2e_selector_guard.py
# Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
# GPL-3.0-or-later - see LICENSE
# =============================================================================
"""Tests of tools/e2e_selector_guard.py (run: python -m unittest discover -s tools -p "test_*.py")."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_selector_guard as guard  # noqa: E402

SOURCE = """
<input type="file" accept=".bin,.json,.imgsig,.downgrade" multiple />
<div id="panel-a" data-testid="trace-viewer"></div>
<span data-testid={`reading-${reading.id}`} />
<input data-testid={'trust-import'} />
"""


def problems(e2e: str, source: str = SOURCE) -> list[str]:
    return guard.check({"e2e/x.e2e.ts": e2e}, source)


class SelectorGuardTest(unittest.TestCase):
    def test_current_selectors_pass(self) -> None:
        e2e = """
        page.getByTestId('trace-viewer');
        page.locator('[data-testid="trace-viewer"] input[type="file"]');
        page.locator('input[type="file"][accept=".bin,.json,.imgsig,.downgrade"]');
        page.locator('#panel-a table');
        page.getByTestId('reading-7');
        page.getByTestId('trust-import');
        """
        self.assertEqual(problems(e2e), [])

    def test_missing_test_id_is_reported(self) -> None:
        found = problems("page.getByTestId('gone-panel');")
        self.assertEqual(len(found), 1)
        self.assertIn("gone-panel", found[0])

    def test_test_id_inside_a_locator_is_reported(self) -> None:
        self.assertEqual(len(problems("""page.locator('[data-testid="gone-grid"] tr');""")), 1)

    def test_stale_accept_list_is_reported(self) -> None:
        found = problems("""page.locator('input[type="file"][accept=".bin,.json,.imgsig"]');""")
        self.assertEqual(len(found), 1)
        self.assertIn(".bin,.json,.imgsig", found[0])

    def test_missing_id_is_reported(self) -> None:
        found = problems("page.locator('#gone-id');")
        self.assertEqual(len(found), 1)
        self.assertIn("gone-id", found[0])

    def test_id_attribute_selector_is_checked(self) -> None:
        self.assertEqual(problems("""page.locator('[id="panel-a"]');"""), [])
        self.assertEqual(len(problems("""page.locator('[id="nope"]');""")), 1)

    def test_what_only_a_test_file_mentions_does_not_count(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src").mkdir()
            (root / "e2e").mkdir()
            (root / "index.html").write_text('<div id="root"></div>', encoding="utf-8")
            (root / "src" / "Panel.tsx").write_text('<div data-testid="real" />', encoding="utf-8")
            (root / "src" / "Panel.test.tsx").write_text('<div data-testid="only-in-test" />', encoding="utf-8")
            (root / "e2e" / "a.e2e.ts").write_text(
                "page.getByTestId('real'); page.getByTestId('only-in-test'); page.locator('#root');", encoding="utf-8"
            )
            found = guard.run_in_ci(root)
            self.assertEqual(len(found), 1)
            self.assertIn("only-in-test", found[0])

    def test_no_e2e_folder_is_nothing_to_check(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(guard.run_in_ci(Path(tmp)), [])

    def test_dynamic_names_in_the_check_are_skipped(self) -> None:
        self.assertEqual(problems("page.getByTestId(`anything-${n}`);"), [])

    def test_extraction(self) -> None:
        found = guard.used_selectors("""page.getByTestId("a"); page.locator('#b > i'); page.locator('[accept=".x"]');""")
        self.assertEqual(found, {"testid": {"a"}, "accept": {".x"}, "id": {"b"}})

    def test_this_repository_passes(self) -> None:
        root = Path(__file__).resolve().parents[1]
        if (root / "e2e").is_dir():
            self.assertEqual(guard.run_in_ci(root), [])


if __name__ == "__main__":
    unittest.main()
