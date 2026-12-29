"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier

The list of controls is built by a script that runs inside the page, so it is tested in a real browser, on pages
built like the sites that broke it. Those tests are skipped where Playwright or the browser is missing.
"""

from __future__ import annotations

import contextlib
import doctest
import unittest
from typing import Any
from unittest import mock

import apply_browser
import page_controls
from page_controls import BrowserError
from test_apply_browser import entry

# LinkedIn's Easy Apply: the real radio is 0x0, both are named after the question, and a click draws them anew.
LINKEDIN_QUESTION = """
<fieldset role="radiogroup"><div id="rows"></div></fieldset>
<script>
  const draw = (picked) => { rows.innerHTML = ['Yes', 'No'].map((option) => `<div><span
    style="display:inline-block;width:24px;height:20px;position:relative"><input type="radio" name="q" value="${option}"
    aria-label="Do you use Azure?" ${option === picked ? 'checked' : ''}
    style="appearance:none;position:absolute;width:0;height:0;margin:0;opacity:0"></span><p>${option}</p></div>`).join(''); };
  draw('');
  rows.addEventListener('change', (event) => draw(event.target.value));
</script>"""

# LinkedIn stays on the page when it refuses an answer, and says why only beside the field.
REFUSED_ANSWERS = """
<label for="pay">Salary*</label><input id="pay" aria-describedby="pay-info">
<div id="pay-info"><p>Invalid value</p><p aria-live="polite"><span>0/20</span></p></div>
<div><fieldset role="radiogroup"><input type="radio" name="q" aria-label="Do you use Azure?"><p>Yes</p></fieldset>
<p>This field is required</p></div>
<button>Review</button>"""

# LinkedIn scrolls a part of the page, not the page: keys do nothing and the comments load as it goes down.
SCROLLING_PART = """<style>body{margin:0;height:100vh;overflow:hidden}</style>
<main style="height:100vh;overflow:auto"><div style="height:3000px">top</div><div id="end"></div></main>
<script>
  document.querySelector('main').addEventListener('scroll', (event) => {
    if (event.target.scrollTop > 1000) end.innerHTML = '<button>Reply</button>';
  });
</script>"""

# Greenhouse's country and city: the list opens only while typing, and the choice is shown beside an empty field.
SEARCHABLE_LIST = """
<label for="city">City*</label>
<div><div id="shown"></div><div><input id="city" role="combobox" type="text"></div></div><div id="list"></div>
<script>
  const cities = ['Lima, Peru', 'Lima, Ohio', 'São Paulo, Brazil'];
  city.addEventListener('keyup', () => setTimeout(() => {
    list.innerHTML = cities.filter((name) => name.toLowerCase().includes(city.value.toLowerCase()))
      .map((name) => `<div role="option">${name}</div>`).join('');
  }, 200));
  city.addEventListener('blur', () => setTimeout(() => { list.innerHTML = ''; }, 200));
  list.addEventListener('mousedown', (event) => { shown.textContent = event.target.textContent; city.value = ''; });
</script>"""


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(page_controls))
    return tests


class DescribeTests(unittest.TestCase):
    def test_lists_what_the_control_holds(self) -> None:
        line = page_controls.describe(entry(5, value="Ana", checked=True, disabled=True, required=True))

        self.assertEqual(line, '[5] input text "Name" (value: Ana, checked, disabled, required)')

    def test_leaves_out_the_name_of_a_chosen_file(self) -> None:
        line = page_controls.describe(entry(2, kind="file", label="Resume", value="C:\\fakepath\\cv.pdf"))

        self.assertEqual(line, '[2] input file "Resume"')

    def test_names_a_control_without_type_by_its_tag(self) -> None:
        self.assertEqual(page_controls.describe(entry(1, tag="button", kind="", label="Next")), '[1] button "Next"')


class PickTests(unittest.TestCase):
    """The choice itself, without a browser: what the page offers is given by the test."""

    def pick(self, *offers: list[str], option: str | None = None) -> tuple[str, Any]:
        field, listed = mock.Mock(), mock.Mock()
        field.count.return_value = 1
        field.evaluate.return_value = "text"
        listed.all_inner_texts.side_effect = [*offers, *[offers[-1]] * 50]
        frame = mock.Mock()
        frame.locator.side_effect = lambda selector: listed if selector == page_controls.OPTION_SELECTOR else field
        return page_controls.do_pick(mock.Mock(frames=[frame]), 4, "Lima", option), listed

    def test_waits_for_the_list_to_stop_changing(self) -> None:
        answer, listed = self.pick([], ["Loja, Lima"], ["Ica", "Lima,\n Peru"])

        self.assertEqual((answer, listed.nth.call_args.args), ('picked "Lima, Peru" in [4]', (1,)))

    def test_takes_the_exact_option_the_agent_names(self) -> None:
        answer, _ = self.pick(["Lima, Peru", "Lima, Ohio"], option="lima, ohio")

        self.assertEqual(answer, 'picked "Lima, Ohio" in [4]')

    def test_names_the_options_instead_of_guessing(self) -> None:
        self.assertRaisesRegex(BrowserError, "Lima, Peru; Lima, Ohio", self.pick, ["Lima, Peru", "Lima, Ohio"])


class ScrollTests(unittest.TestCase):
    def page(self) -> Any:
        page = mock.Mock()
        page.evaluate.return_value = [800, 600]
        side = mock.Mock(**{"count.return_value": 1})
        side.bounding_box.return_value = {"x": 10, "y": 100, "width": 20, "height": 40}
        page.frames = [mock.Mock(**{"locator.return_value": side})]
        return page

    def test_rolls_over_the_middle_or_over_a_side_list(self) -> None:
        for ref, spot in ((None, (400, 300)), (7, (20, 120))):
            with self.subTest(ref=ref):
                page = self.page()

                page_controls.do_scroll(page, 2, ref)

                self.assertEqual((page.mouse.move.call_args.args, page.mouse.wheel.call_count), (spot, 2))

    def test_is_capped(self) -> None:
        page = self.page()

        page_controls.do_scroll(page, 500)

        self.assertEqual(page.mouse.wheel.call_count, page_controls.MAX_SCREENS)


class RealPageTests(unittest.TestCase):
    """Runs against the installed Edge or Chrome, headless and with an empty profile."""

    @classmethod
    def setUpClass(cls) -> None:
        try:
            from playwright.sync_api import sync_playwright

            browser_path = apply_browser.find_browser()
        except (ImportError, BrowserError) as error:
            raise unittest.SkipTest(f"needs Playwright and a browser: {error}") from error
        playwright = cls.enterClassContext(sync_playwright())
        cls.browser = cls.enterClassContext(
            contextlib.closing(playwright.chromium.launch(executable_path=browser_path, headless=True))
        )

    def page(self, html: str) -> Any:
        page = self.enterContext(contextlib.closing(self.browser.new_page()))
        page.set_content(html)
        return page

    def lines(self, page: Any) -> list[str]:
        return page_controls.snapshot(page).splitlines()[1:]

    def test_lists_a_question_whose_real_radios_have_no_size(self) -> None:
        self.assertEqual(
            self.lines(self.page(LINKEDIN_QUESTION)),
            ['[1] input radio "Do you use Azure?: Yes"', '[2] input radio "Do you use Azure?: No"'],
        )

    def test_answers_a_question_that_is_drawn_anew_by_the_click(self) -> None:
        page = self.page(LINKEDIN_QUESTION)
        page_controls.snapshot(page)

        answer = page_controls.do_click(page, 2)

        self.assertEqual(answer, "clicked [2]: it is now checked")
        self.assertEqual(self.lines(page)[1], '[2] input radio "Do you use Azure?: No" (checked)')

    def test_names_a_radio_by_the_legend_and_its_label(self) -> None:
        page = self.page('<fieldset><legend>Contract</legend><label><input type="radio" name="c">CLT</label></fieldset>')

        self.assertEqual(self.lines(page), ['[1] input radio "Contract: CLT"'])

    def test_leaves_out_a_radio_of_a_part_that_is_not_shown(self) -> None:
        page = self.page('<div style="display:none"><span><input type="radio" aria-label="Old"></span></div>')

        self.assertEqual(self.lines(page), ["(nothing to click or fill here)"])

    def test_shows_why_the_site_refused_an_answer(self) -> None:
        lines = self.lines(self.page(REFUSED_ANSWERS))

        self.assertIn('[1] input text "Salary*" (the site says: Invalid value)', lines)
        self.assertIn('[2] input radio "Do you use Azure?: Yes" (the site says: This field is required)', lines)

    def test_never_shows_what_a_password_field_holds(self) -> None:
        page = self.page('<input type="password" aria-label="Password" value="hunter2">')

        self.assertEqual(self.lines(page), ['[1] input password "Password"'])

    def test_picks_an_option_and_shows_the_choice(self) -> None:
        page = self.page(SEARCHABLE_LIST)
        page_controls.snapshot(page)

        answer = page_controls.do_pick(page, 1, "são paulo")

        self.assertEqual(answer, 'picked "São Paulo, Brazil" in [1]')
        self.assertIn('[1] input combobox "City*" (value: São Paulo, Brazil)', self.lines(page))

    def test_asks_which_option_when_several_match(self) -> None:
        page = self.page(SEARCHABLE_LIST)
        page_controls.snapshot(page)

        with self.assertRaisesRegex(BrowserError, "Lima, Peru; Lima, Ohio"):
            page_controls.do_pick(page, 1, "Lima")

        self.assertEqual(page_controls.do_pick(page, 1, "Lima", "Lima, Peru"), 'picked "Lima, Peru" in [1]')

    def test_scroll_loads_what_is_further_down(self) -> None:
        page = self.page(SCROLLING_PART)

        with mock.patch.object(page_controls, "SCROLL_SETTLE_MS", 200):
            page_controls.do_scroll(page, 4)

        self.assertEqual(self.lines(page), ['[1] button submit "Reply"'])

    def test_says_when_the_list_offers_nothing(self) -> None:
        page = self.page(SEARCHABLE_LIST)
        page_controls.snapshot(page)

        with mock.patch.object(page_controls, "OPTIONS_TIMEOUT_SECONDS", 1):
            self.assertRaisesRegex(BrowserError, "offers: nothing", page_controls.do_pick, page, 1, "Quito")


if __name__ == "__main__":
    unittest.main()
