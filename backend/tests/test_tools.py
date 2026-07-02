import unittest

from . import _ctx  # noqa: F401  (sets sys.path)
import tools


class TestSearchNotes(unittest.TestCase):
    def test_finds_revenue(self):
        out = tools.search_notes("Q3 revenue")
        self.assertIn("q3_financials.md", out)

    def test_finds_headcount(self):
        out = tools.search_notes("headcount")
        self.assertIn("people_headcount.md", out)

    def test_no_match(self):
        out = tools.search_notes("zzxqwv-nonexistent-term")
        self.assertIn("no match", out.lower())

    def test_empty_query(self):
        self.assertIn("empty", tools.search_notes("").lower())


class TestCalc(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(tools.calc("2 + 3 * 4"), "2 + 3 * 4 = 14")

    def test_division_revpp(self):
        out = tools.calc("4200000 / 120")
        self.assertIn("35000", out)

    def test_currency_formatting_stripped(self):
        out = tools.calc("$4,200,000 / 120")
        self.assertIn("35000", out)

    def test_float_rounding(self):
        out = tools.calc("10 / 3")
        self.assertIn("3.33", out)

    def test_division_by_zero(self):
        self.assertIn("zero", tools.calc("1/0").lower())

    def test_rejects_names(self):
        out = tools.calc("__import__('os').system('echo hi')")
        self.assertIn("error", out.lower())

    def test_rejects_function_calls(self):
        out = tools.calc("abs(-5)")
        self.assertIn("error", out.lower())

    def test_rejects_attribute_access(self):
        out = tools.calc("(1).__class__")
        self.assertIn("error", out.lower())

    def test_rejects_strings(self):
        out = tools.calc("'a' * 3")
        self.assertIn("error", out.lower())


class TestScratchpad(unittest.TestCase):
    def setUp(self):
        tools.reset_scratchpad()

    def test_round_trip(self):
        tools.write_note("summary", "hello world")
        self.assertEqual(tools.read_note("summary"), "hello world")

    def test_list_notes(self):
        tools.write_note("a", "1")
        tools.write_note("b", "2")
        listed = tools.list_notes()
        self.assertIn("a", listed)
        self.assertIn("b", listed)

    def test_read_missing(self):
        self.assertIn("no note", tools.read_note("nope").lower())

    def test_empty_list(self):
        self.assertIn("no scratchpad", tools.list_notes().lower())


class TestDispatch(unittest.TestCase):
    def test_call_tool_ok(self):
        ok, result = tools.call_tool("calc", {"expression": "2+2"})
        self.assertTrue(ok)
        self.assertIn("4", result)

    def test_unknown_tool(self):
        ok, result = tools.call_tool("frobnicate", {})
        self.assertFalse(ok)
        self.assertIn("unknown", result.lower())


if __name__ == "__main__":
    unittest.main()
