import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import rank

ROLE = dict(title='VP  Finance', company='Example Co', topic='Leadership')


def answer(industry='Finance', **scores):
    return {'response': json.dumps({**{f: 0 for f in rank.FIELDS}, **scores, 'industry': industry})}


class Ranking(unittest.TestCase):
    def test_no_personal_details_reach_the_model(self):
        people = rank.bundled()
        self.assertEqual(len(people), 6)
        with patch.object(rank.pilot, 'request', return_value=answer()) as request:
            for role in rank.roles(people).values():
                rank.rate(role)
        sent = json.dumps([call.args[1] for call in request.call_args_list])
        for person in people:
            for value in (person['name'], person['url'], person['id'], person['city']):
                self.assertNotIn(value, sent)
        self.assertTrue(all(call.args[0].startswith('http://127.0.0.1:') for call in request.call_args_list))

    def test_lower_of_two_answers(self):
        with patch.object(rank.pilot, 'request', side_effect=[answer(finance=3, analytics=2), answer('Insurance', finance=2)]):
            result = rank.rate(ROLE)
        self.assertEqual((result['scores']['finance'], result['scores']['analytics'], result['industry']), (2, 0, ''))

    def test_bad_answers_rejected(self):
        for bad in ({'response': '{}'}, answer(finance=9), answer(finance=True), answer('Piracy')):
            with patch.object(rank.pilot, 'request', return_value=bad), self.assertRaises(ValueError):
                rank.ask(ROLE, 1)

    def test_failed_checks_write_nothing(self):
        with patch.object(rank, 'local_model', return_value='m:1@abc'), patch.object(rank.pilot, 'request', return_value=answer()), \
                patch.object(rank, 'save') as save, patch('sys.argv', ['rank.py', 'rank', '--bundled-only']):
            self.assertEqual(rank.main(), 1)
        save.assert_not_called()

    def test_resume_and_model_change(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(rank, 'OUT', Path(folder)/'r.mjs'):
            rank.save('m:1@a', {})
            todo = rank.roles([ROLE, dict(ROLE, title='CMO')])
            self.assertIn('vp finance|example co', todo)
            with patch.object(rank.pilot, 'request', return_value=answer(finance=3)) as request:
                rank.run(todo, 'm:1@a', 1)
                self.assertEqual(request.call_count, 2)
                rank.run(todo, 'm:1@a')
                self.assertEqual(request.call_count, 4)
                rank.run(todo, 'm:2@b')
                self.assertEqual(request.call_count, 8)
            self.assertEqual(len(rank.load()['roles']), 2)

    def test_reasoning_is_off_only_where_supported(self):
        for able, expected in ((['completion'], {}), (['completion', 'thinking'], {'think': False})):
            with patch.dict(rank.THINKING, {}, clear=True), patch.object(rank.pilot, 'installed', return_value='a'*64), \
                    patch.object(rank.pilot, 'request', return_value={'capabilities': able}):
                rank.local_model()
                self.assertEqual(rank.THINKING, expected)

    def test_cloud_model_refused(self):
        with patch.object(rank.pilot, 'installed', return_value='a'*64), patch.object(rank.pilot, 'request', return_value={'remote_host': 'x'}):
            with self.assertRaises(ValueError):
                rank.local_model()


if __name__ == '__main__':
    unittest.main()
