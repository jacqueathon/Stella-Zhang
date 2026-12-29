import unittest

from evidence import review


def item(text, source='fact', path='source', **kwargs):
    return dict(text=text, source=source, date='2026-12-01',
                url='https://example.org/' + path) | kwargs


def assess(*items, name='True Anomaly'):
    return review(name, items, as_of='2026-12-28')


class ReviewTests(unittest.TestCase):
    def test_event_labels_and_input_preserved(self):
        cases = [
            ('Announced expansion of its facilities.', 'expansion', 'positive'),
            ('Company announced 50 layoffs.', 'workforce', 'adverse'),
            ('Revenue rose but profit fell.', 'financial', 'mixed'),
            ('A new CEO was appointed.', 'leadership', 'neutral'),
            ('The company may win a new contract.', 'commercial', 'unclear'),
        ]
        for text, topic, direction in cases:
            with self.subTest(text=text):
                raw = item(text)
                record, = assess(raw)['events']
                self.assertEqual((record['topic'], record['direction']), (topic, direction))
                self.assertNotIn('direction', raw)
                self.assertEqual(record['url'], raw['url'])

    def test_noncurated_titles_are_never_facts(self):
        for source in ('news', 'press_release', 'article', 'filing'):
            outcome = assess(item('True Anomaly opens new factory', source))
            self.assertFalse(outcome['events'])
            self.assertEqual(outcome['review'][0]['reason'], 'verify_' + source)

    def test_identity(self):
        for employer, text in [
            ('Reddit', 'Tenant posts on Reddit about debt'),
            ('Reddit', 'Reddit user discusses mass layoffs'),
            ('Vast', 'Demand for vast resources'),
            ('Plug', 'Company pulls the plug on funding'),
            ('Rivian and Volkswagen Group Technologies', 'Rivian reports revenue growth'),
            ('PlayStation Global', 'Sony wins lawsuit'),
            ('TCL North America', 'TCL sells new phones in China')
        ]:
            with self.subTest(text=text):
                self.assertEqual(assess(item(text), name=employer)['review'][0]['reason'], 'check_employer')
        self.assertTrue(assess(item('Reddit announces quarterly earnings'), name='Reddit')['events'])

    def test_irrelevant_dates_and_sources(self):
        for data in (dict(date=None), dict(date='2027-01-01'), dict(date='2024-01-01'),
                     dict(url='javascript:void(0)'), dict(url='https://user@corp.com/path'),
                     dict(text=''), dict(source='random')):
            self.assertFalse(assess(item('New product') | data)['events'])

    def test_mapped_and_syndicated_duplicates(self):
        title = 'True Anomaly opens new mission operations facility in Colorado Springs'
        fact = item(title)
        copies = [item(title, 'press_release', path='source?utm_source=company'),
                  item(title + ' today', 'news', path='story'),
                  item('Expanded its facility.', path='source#release')]
        result = assess(*copies, fact)
        self.assertEqual(result['duplicates'], 3)
        event, = result['events']
        self.assertEqual(event['source'], 'fact')
        self.assertEqual(len(event['also_seen']), 3)
        self.assertEqual(result, assess(fact, *reversed(copies)))

    def test_distinct_urls_and_dates(self):
        result = assess(item('Opened a new facility', path='?article=1'),
                        item('Opened a new facility', path='?article=2', date='2025-12-01'))
        self.assertEqual(len(result['events']), 2)

    def test_conflict(self):
        one = item('True Anomaly plans layoffs in operations')
        two = item('True Anomaly denies plans for layoffs in operations', 'news', 'two')
        result = assess(one, two)
        self.assertFalse(result['events'])
        self.assertEqual([r['reason'] for r in result['review']], ['conflicting_reports']*2)

    def test_cap_diversity_and_no_padding(self):
        rows = [item('Opened new office in city ' + str(i), path=str(i),
                     date='2026-12-' + str(10 + i)) for i in range(7)]
        result = assess(*rows, item('Revealed layoffs'))
        self.assertEqual(len(result['events']), 6)
        self.assertIn('adverse', {r['direction'] for r in result['events']})
        self.assertEqual(assess()['events'], [])

    def test_no_parent_attribution(self):
        result = assess(item('The parent announced a card.', scope='Parent company Fanatics'),
                        name='Fanatics Collectibles')
        self.assertFalse(result['events'])
        self.assertEqual(result['review'][0]['reason'], 'parent_company')

    def test_negative_signals(self):
        lead, = assess(item('Scale AI layoffs: Meta-backed startup cuts jobs', 'news'),
                       name='Scale AI')['review']
        self.assertEqual((lead['topic'], lead['direction']), ('workforce', 'adverse'))
        for text in ('We laid off 12 people.', 'We terminated the agreement.',
                     'SpaceX and Tesla failed to agree terms.',
                     'Viant committed to a plan to reduce headcount by 8%. Completion is unconfirmed.'):
            self.assertEqual(assess(item(text))['events'][0]['direction'], 'adverse')
        text = 'Q3 revenue down 0.5%, while revenue for the first nine months rose 4%.'
        self.assertEqual(assess(item(text))['events'][0]['direction'], 'mixed')

    def test_curated_subject_and_neutral_events(self):
        for text in ('Reddit reported 130 million users.', 'Reddit announced new tools.'):
            self.assertTrue(assess(item(text), name='Reddit')['events'])
        for text in ('Launched a new product.', 'Company completed its acquisition of another firm.'):
            self.assertEqual(assess(item(text))['events'][0]['direction'], 'neutral')
