import os
import shlex
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]


class SavedOutput(unittest.TestCase):
    def run_demo(self, *args, env=None):
        return subprocess.check_output(
            [sys.executable, "-B", "demo.py", *args], cwd=ROOT, text=True, env=env, timeout=25,
        )

    def test_stages_match_evidence(self):
        for stage in ("first", "durable", "final"):
            with self.subTest(stage=stage):
                expected = (ROOT / "evidence" / f"{stage}.txt").read_text(encoding="utf-8")
                self.assertEqual(self.run_demo(stage), expected)

    def test_default_runs_final_with_shared_temp_parent(self):
        expected = (ROOT / "evidence/final.txt").read_text(encoding="utf-8")
        with TemporaryDirectory() as folder:
            env = dict(os.environ, TMPDIR=folder)
            with ThreadPoolExecutor(max_workers=2) as pool:
                default = pool.submit(self.run_demo, env=env)
                final = pool.submit(self.run_demo, "final", env=env)
                self.assertEqual(default.result(), expected)
                self.assertEqual(final.result(), expected)
            self.assertEqual(list(Path(folder).iterdir()), [])

    def test_first_runs_without_sqlite(self):
        self.check_first_only("import sys\nsys.modules['sqlite3'] = None", "SQLite")

    def test_first_runs_without_hard_links(self):
        self.check_first_only(
            "import errno\n"
            "from unittest.mock import patch\n"
            "patch('os.link', side_effect=OSError(errno.ENOTSUP, 'unsupported')).start()",
            "hard links",
        )

    def check_first_only(self, setup, requirement):
        script = setup + "\nimport runpy\nrunpy.run_path('demo.py', run_name='__main__')"
        for args in (["first"], ["durable"], ["final"], []):
            with self.subTest(args=args):
                result = subprocess.run(
                    [sys.executable, "-B", "-c", script, *args], cwd=ROOT,
                    capture_output=True, text=True, timeout=10,
                )
                if args == ["first"]:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(result.stdout, (ROOT / "evidence/first.txt").read_text(encoding="utf-8"))
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn("Traceback", result.stderr)
                    self.assertIn(requirement, result.stderr)
                    self.assertIn("demo.py first", result.stderr)
                    self.assertEqual(result.stdout, "")

    def test_readme_quick_start_matches_demo(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("```sh\npython3 -B demo.py\n```", readme)
        self.assertIn(f"```text\n{self.run_demo()}```", readme)

    def test_walkthrough_links_reach_the_readme_heading(self):
        title = "90-second walkthrough"
        anchor = "#" + title.replace(" ", "-")
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        lab = (ROOT / "LAB.ko.md").read_text(encoding="utf-8")
        self.assertEqual(readme.splitlines().count(f"## {title}"), 1)
        self.assertIn(f"]({anchor})", readme)
        self.assertIn(f"](README.md{anchor})", lab)

    def test_walkthrough_matches_saved_runs(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        section = readme.partition("## 90-second walkthrough\n")[2].split("\n## ", 1)[0]
        commands, _, notes = section.partition("```sh\n")[2].partition("```")
        self.assertEqual(commands.splitlines(), [
            "python3 -B demo.py first",
            "python3 -B demo.py first",
            "python3 -B demo.py final",
        ])
        # The Markdown table escapes the pipe characters in the CLI output.
        final = (ROOT / "evidence/final.txt").read_text(encoding="utf-8").splitlines()
        for cue in (final[0].split(" | ")[1], final[1], final[3]):
            self.assertIn(f"`{cue}`", notes.replace(r"\|", "|"))

    def test_documented_filters_each_select_tests(self):
        # Multiple -k options are combined with OR, so check them separately.
        for doc in ("README.md", "LAB.ko.md"):
            lines = (ROOT / doc).read_text(encoding="utf-8").splitlines()
            names = []
            for line in lines:
                if line.startswith("python3 -B -m unittest "):
                    args = shlex.split(line)
                    names.extend(args[i + 1] for i, arg in enumerate(args) if arg == "-k")
            self.assertTrue(names, doc)
            for name in names:
                with self.subTest(doc=doc, pattern=name):
                    loader = unittest.TestLoader()
                    loader.testNamePatterns = [name if "*" in name else f"*{name}*"]
                    suite = loader.discover(str(ROOT / "tests"))
                    self.assertFalse(loader.errors)
                    self.assertGreater(suite.countTestCases(), 0)
