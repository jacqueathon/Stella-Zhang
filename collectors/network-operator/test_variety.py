import json
from unittest import TestCase, main
from unittest.mock import patch
import practice
import reviewer as r
import trial22 as t

nightly = t.nightly
CASES = {name: (event, ctx) for name, event, ctx in practice.cases()}


def prompt(event, ctx, attempt=0):
    sent = []

    def stop(url, payload, **_):
        sent.append(payload['prompt'])
        raise OSError('stop')
    with patch.object(t.pilot, 'request', stop):
        try:
            nightly.generate(event, ctx, attempt, '', review=False)
        except OSError:
            pass
    return sent[0].split('Field instructions:')[1].split('\nInput ')[0]


class Variety(TestCase):
    def test_stock_question_is_gone_from_every_instruction(self):
        for name, (event, ctx) in CASES.items():
            text = prompt(event, ctx)
            self.assertNotIn('matters most', text, name)
            self.assertNotIn('obstacle', text, name)
            self.assertNotIn('careers industry', text)

    def test_cases_ask_different_kinds_of_question(self):
        plain = [(e, c) for e, c in CASES.values() if not nightly.fair(e)]
        for seed in range(71, 77):
            with patch.object(nightly, 'SEED', seed):
                kinds = [nightly.angle(e, c, 0) for e, c in plain]
                self.assertGreaterEqual(len(set(kinds)), 4)
                for i in range(0, len(kinds), 2):
                    self.assertNotEqual(kinds[i], kinds[i+1])  # Shared and personal drafts for one event.
        event, ctx = plain[0]
        self.assertEqual(len({nightly.angle(event, ctx, n) for n in range(3)}), 3)

    def test_each_kind_can_pass_the_word_rules(self):
        event, _ = CASES['futurecon-la-2027_shared']
        for question in ('Which would you choose first, Zero Trust or data protection, and why?',
                         'Which mistakes do beginners make with Zero Trust security?',
                         'What should someone new to Zero Trust security explore first?',
                         'Can you share one real example where Zero Trust made a security decision easier?',
                         'How can you tell whether Zero Trust security is working?',
                         'When is Zero Trust security not enough, and what do people need then?'):
            draft = dict(note='Attendees can decide which Zero Trust security step to explore first after the panel.',
                         question=question, evidence='Zero Trust')
            nightly.quality.check(event, None, draft)
            self.assertIsNone(t.screen(event, None, draft), question)
        fair, _ = CASES['uci-spring-career-fair-2027_shared']
        for question in ('What sets strong applicants apart for your internships?', 'What do people do first in your internships?',
                         'Which skills matter most for your internships?'):
            self.assertEqual(r.subjects(fair, None, question), [])

    def test_stock_question_is_refused(self):
        event, _ = CASES['smmw-2027_shared']
        good = dict(evidence='AI for business', note='Attendees can decide which social marketing sessions to explore first.')
        for question in ('What obstacle matters most to people interested in social marketing data?',
                         'Which social marketing example could you apply to your own work?'):
            with patch.object(t.pilot, 'request', return_value=dict(response=json.dumps(dict(good, question=question)))):
                with self.assertRaisesRegex(ValueError, '^question: do not ask'):
                    nightly.generate(event, None, 0, '', review=False)

    def test_question_makes_no_claim_about_anyone(self):
        event, ctx = CASES['sznvc-workshop-4-2027_personal']
        draft = dict(evidence='competitor comparisons', note='You can use competitor comparisons to decide which business model exercises to explore first.',
                     intro="I'm interested in entrepreneurship and marketing.", prep='Read a public article about competitor comparisons.',
                     follow='Ask the organiser for one real example of business model exercises.')

        def write(question):
            with patch.object(t.pilot, 'request', return_value=dict(response=json.dumps(dict(draft, question=question)))):
                return nightly.generate(event, ctx, 1, '', review=False)['question']
        for question in ("I'm doing competitor comparisons for my own marketing — how can you tell whether it's working?",
                         'In your marketing work, which competitor comparisons made a decision easier?',
                         'I have a marketing plan, so which competitor comparisons come first?'):
            with self.assertRaisesRegex(ValueError, '^question: write only'):
                write(question)
        fine = 'Which competitor comparisons made a marketing decision easier?'
        self.assertEqual(write(fine), fine)
        for text in ('What do people do first in your internships?', 'Which would you choose first in AI for business?'):
            self.assertIsNone(nightly.PERSONAL.search(text))

    def test_repetition_measure(self):
        text = practice.repeats(['Which obstacle matters most to people?', 'What obstacle matters most to people?', 'How do you begin?'])
        self.assertIn('in 2/3 questions, "obstacle" in 2/3', text)
        self.assertIn('0/0', practice.repeats([]))


if __name__ == '__main__':
    main()
