"""Weak drafts that passed on 25 and 26 December 2026, and wording that must stay allowed."""
import json
from unittest import TestCase
from unittest.mock import patch
import confirm_cases
import final_cases
import fresh_cases
import reviewer as r
import reviewer_cases
import trial22 as t

EVENTS={x['event']['id']:x for x in json.loads((t.HERE.parent/'network-lab'/'fixture.sql').read_text(encoding='utf8').split('$events$')[1])}


class Tests(TestCase):
    def test_reader_is_a_visitor(self):
        for field,text in (('note','You can use marketing strategies to attract more students to your employer table.'),
                           ('question','How can marketing help promote employer tables at the fair?'),
                           ('question','How can marketing help improve visibility at employer tables?')):
            self.assertEqual(r.hosting({field:text}),field)
        for field,text in (('note','Attendees can decide which employer tables to visit based on their career interests.'),
                           ('follow','Ask Alex which visitors came to your table.')):
            self.assertIsNone(r.hosting({field:text}))

    def test_vague_questions(self):
        for q in ('How can I effectively engage with employer tables at the fair?','How can we effectively use data in the database exercises?',
                  'How can you leverage AI tools during the sessions?','What specific real-world evidence will be shared at the talks?'):
            self.assertTrue(r.vague(q),q)
        for q in ('How can companies prepare for litigation communications during M&A crises?','Which database exercises help identify credible data sources?',
                  'How can data help reduce medical debt?','What obstacle makes competitor comparisons hardest?'):
            self.assertFalse(r.vague(q),q)

    def test_no_sound_example_is_rejected(self):
        for module in (reviewer_cases,fresh_cases,confirm_cases,final_cases):
            for _,_,_,draft,error in module.cases():
                if error is None:
                    self.assertFalse(r.hosting(draft) or r.vague(draft['question']),draft)

    def test_unlisted_phrases_are_replaced_only_when_safe(self):
        event=EVENTS['uci-health-care-forecast-2027']['event']
        self.assertEqual(t.nightly.swaps(event),[('trends','examples'),('patient care','health care')])
        self.assertEqual(t.nightly.swaps(dict(event,description='Trends in patient care')),[])
        self.assertEqual(t.nightly.swaps(EVENTS['smmw-2027']['event']),[('trends','examples')])
        draft=dict(note='Attendees can compare choices about medical debt to improve patient care.',question='What obstacle makes medical debt hardest to reduce?',
                   evidence='medical debt and trust in health care')
        sent=[]
        def reply(url,payload,**_):
            sent.append(payload['prompt'])
            return dict(response=json.dumps(draft))
        with patch.object(t.pilot,'request',reply):
            made=t.nightly.generate(event,None,0,'',review=False)
        self.assertEqual(made['note'],'Attendees can compare choices about medical debt to improve health care.')
        self.assertEqual(made['evidence'],draft['evidence'])
        self.assertIsNone(t.screen(event,None,made))
        self.assertIn('"patient care" (write "health care" instead)',sent[0].splitlines()[-1])

    def test_ordinary_words_are_not_subjects(self):
        fair,business=EVENTS['uci-spring-career-fair-2027']['event'],EVENTS['sznvc-workshop-4-2027']['event']
        self.assertEqual(r.subjects(fair,None,'What challenge do participants face when choosing a job?'),[])
        self.assertEqual(r.subjects(business,None,'Which exercises suit small businesses?'),[])
        self.assertEqual(r.subjects(fair,None,'How does tax law affect aircraft seating?'),['aircraft','law','seating','tax'])

    def test_shared_word_time_is_not_evidence(self):
        event=dict(title='Volunteer evening',description='Advice on recruiting volunteers.',sessions=['Recruiting volunteers','Social time'],speakers=[])
        draft=dict(note='Attendees can choose one recruiting idea to try.',question='What helps when recruiting volunteers for the first time?',evidence='Social time')
        self.assertEqual(t.audit(event,None,draft),'evidence')

    def test_skill_hint_names_the_missed_session(self):
        row=EVENTS['uci-health-care-forecast-2027']
        draft=dict(note='You can compare costs.',question='Which data matters most for costs in California?',evidence='Costs in California')
        self.assertIn('Medical Debt and Affordability',t.hint('skill',row['event'],row['ctx'],draft))
