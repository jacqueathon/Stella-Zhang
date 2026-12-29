"""Synthetic examples only. No company data, database or network required."""
from copy import deepcopy
from unittest import TestCase

from reader25 import render


def example():
    return dict(
        employer='Example Co', as_of='2026-01-02', hiring_at='2026-01-01 23:00+00',
        openings=9, departments={'operations': 3, 'engineering': 5, 'unknown': 1},
        financial={'notes': []}, fresh=True, pilot=True, revenue_series=[], timeline=[],
        updates=[dict(date='2025-05-05', fact='Earlier history.', kind='other',
                      url='https://example.org/history')],
        hypothesis='Some roles could involve testing.', alternative='Others could be replacements.',
        implication='Possible tasks.', question='Older question?',
        pilot_review=dict(
            current=True, review='Internal note.', question='Who sets the priorities?',
            context='Timing remains uncertain.',
            facts=[dict(date='2025-12-10', fact='Reported a new location.',
                        url='https://example.com/new')]))


class PilotPreview(TestCase):
    def test_preview_and_dossier_are_separate(self):
        row = example()
        original = deepcopy(row)
        page = render([row])
        self.assertEqual(row, original)
        self.assertIn('Private draft', page)
        self.assertIn('2.5</b>', page)
        card, rest = page.split('<section class="preview"', 1)[1].split('</section>', 1)
        for token in ('9 active adverts', '5 engineering', '3 operations', '10 Dec 2025',
                      'Reported a new location.', 'example.com', 'noopener noreferrer',
                      'Some roles could', 'Others could', 'Who sets', 'Timing remains'):
            self.assertIn(token, card)
        self.assertNotIn('Older question?', page)
        self.assertIn('<details><summary>Two possible reasons for hiring</summary>', card)
        for token in ('Earlier history.', 'Internal note.', 'Company timeline', 'Unclassified'):
            self.assertNotIn(token, card)
            self.assertIn(token, rest)

    def test_stale_or_incomplete_hides_interpretation_everywhere(self):
        for fresh, review in ((False, example()['pilot_review']), (True, None), (True, {}),
                              (True, dict(example()['pilot_review'], current=False)),
                              (True, dict(example()['pilot_review'], facts=[]))):
            page = render([dict(example(), fresh=fresh, pilot_review=review)])
            for token in ('Some roles could', 'Others could', 'Possible tasks.', 'Older question?',
                          'Who sets', 'Timing remains', 'Reported a new location.', 'Internal note.'):
                self.assertNotIn(token, page)
            self.assertIn('Hiring hypotheses (0)', page)
            self.assertIn('Earlier history.', page)
            self.assertIn('awaiting a current', page)

    def test_no_single_sided_hypothesis(self):
        for key in ('hypothesis', 'alternative'):
            page = render([dict(example(), **{key: None})])
            self.assertIn('Who sets', page)
            self.assertNotIn('Some roles could', page)
            self.assertNotIn('Others could', page)
            self.assertNotIn('Possible tasks.', page)

    def test_reject_bad_sources_and_escape_contents(self):
        row = example()
        note = row['pilot_review']
        note.update(context='<iframe>', question='<img>', review='<script>')
        entry = note['facts'][0]
        note['facts'] = [dict(entry, fact='Bad evidence.', url=url) for url in
                         ('javascript:alert(1)', 'https://a.org@b.org', 'http://a.org', None)]
        note['facts'].extend([dict(entry, fact='Bad evidence.', date='2031-01-01'),
                              dict(entry, fact='Bad evidence.', date='bad'),
                              dict(entry, fact='</li><img>'), entry])
        page = render([row])
        for token in ('Bad evidence.', 'javascript:', '<img', '<iframe'):
            self.assertNotIn(token, page)
        self.assertIn('&lt;img&gt;', page)
        self.assertEqual(page.count('<script>'), 1)

    def test_limit_repeat_and_preserve_directory(self):
        row = example()
        entry = row['pilot_review']['facts'][0]
        row['pilot_review']['facts'] += [entry, dict(entry, fact='Second fact.'),
                                         dict(entry, fact='Third fact.')]
        others = [dict(example(), employer=f'Firm {i}', pilot=False) for i in range(95)]
        page = render([row] + others)
        self.assertEqual(page.count('Reported a new location.'), 1)
        self.assertIn('Second fact.', page)
        self.assertNotIn('Third fact.', page)
        self.assertEqual(page.count('<article '), 96)
        self.assertEqual(page.count('aria-controls="company-'), 96)
        self.assertEqual(page.count('class="preview"'), 1)
        self.assertIn('All employers (96)', page)
