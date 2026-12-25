"""CrewAI and OpenTelemetry send no reports: both are turned off before CrewAI is imported, whatever the environment says."""
import ast, os, unittest
import no_telemetry
from test_service import HERE, run

NAMES = {"CREWAI_DISABLE_TELEMETRY", "OTEL_SDK_DISABLED"}


def assigned(node):
    """The name in a plain os.environ["NAME"] = "true", else None."""
    if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant) and node.value.value == "true":
        for t in node.targets:
            if isinstance(t, ast.Subscript) and ast.unparse(t.value) == "os.environ" and isinstance(t.slice, ast.Constant):
                return t.slice.value


class Telemetry(unittest.TestCase):
    def test_a_fresh_import_turns_both_off(self):
        for given in ({}, {"CREWAI_DISABLE_TELEMETRY": "false", "OTEL_SDK_DISABLED": "false"}):
            got = run({"CREWAI_DISABLE_TELEMETRY": "", "OTEL_SDK_DISABLED": "", **given}, """
                import os, service
                from crewai.telemetry.telemetry import Telemetry
                print(json.dumps([os.environ.get("CREWAI_DISABLE_TELEMETRY"), os.environ.get("OTEL_SDK_DISABLED"), Telemetry._is_telemetry_disabled()]))""")
            self.assertEqual(got, ["true", "true", True])

    def test_both_are_set_before_the_first_crewai_import(self):
        with open(os.path.join(HERE, "service.py"), encoding="utf-8") as f:
            tree = ast.parse(f.read())
        first = min(n.lineno for n in ast.walk(tree) if (isinstance(n, ast.ImportFrom) and (n.module or "").split(".")[0] == "crewai") or (isinstance(n, ast.Import) and any(a.name.split(".")[0] == "crewai" for a in n.names)))
        before = {assigned(n) for n in tree.body if n.lineno < first}   # at the top level, so nothing can skip them
        self.assertLessEqual(NAMES, before)

    def test_the_tests_turn_both_off(self):
        self.assertEqual({n: os.environ.get(n) for n in no_telemetry.NAMES}, dict.fromkeys(NAMES, "true"))
