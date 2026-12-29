import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class SavedOutput(unittest.TestCase):
    def run_demo(self, *args):
        return subprocess.check_output(
            [sys.executable, "-B", "demo.py", *args], cwd=ROOT, text=True,
        )

    def test_stages_match_evidence(self):
        for stage in ("first", "durable", "final"):
            with self.subTest(stage=stage):
                expected = (ROOT / "evidence" / f"{stage}.txt").read_text(encoding="utf-8")
                self.assertEqual(self.run_demo(stage), expected)

    def test_default_runs_final(self):
        self.assertEqual(self.run_demo(), self.run_demo("final"))

    def test_readme_quick_start_matches_demo(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("```sh\npython3 -B demo.py\n```", readme)
        self.assertIn(f"```text\n{self.run_demo()}```", readme)
