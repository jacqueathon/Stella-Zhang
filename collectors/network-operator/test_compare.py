from datetime import datetime
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import compare as c

NEW='hf.co/unsloth/Qwen3.8-27B-GGUF:UD-Q3_K_XL'


class Fake:
    """A stand-in for Ollama: one loaded model at a time."""
    def __init__(self,names,slow=(),broken=()):
        self.names,self.slow,self.broken,self.loaded,self.log=names,slow,broken,None,[]

    def __call__(self,url,payload=None,headers=None,timeout=30):
        assert url.startswith('http://127.0.0.1:11434/')
        if url.endswith('/api/tags'):
            return dict(models=[dict(name=n,digest='a'*64) for n in self.names])
        if url.endswith('/api/ps'):
            return dict(models=[dict(name=self.loaded,size=100,size_vram=100)] if self.loaded else [])
        model=payload['model']
        if url.endswith('/api/show'):
            return dict(capabilities=['thinking'] if model!=c.JUDGE else [])
        if payload.get('keep_alive')==0:
            self.loaded=None
            return {}
        self.loaded=model
        self.log.append(payload)
        if model in self.broken:
            raise TimeoutError
        prompt=payload['prompt']
        keys=payload['format']['required'] if isinstance(payload.get('format'),dict) else []
        if keys==['answer']:
            text=json.dumps(dict(answer='Prepare one question.'))
        elif keys:
            text='{}'  # Not a valid draft, so all three tries are used.
        elif 'blind fact checker' in prompt:
            text='{"accept":false}'
        else:
            text='A short <b>answer</b>.'
        return dict(response=text,total_duration=3e9,load_duration=1e9,eval_count=4 if model in self.slow else 100,eval_duration=2e9)


class Tests(TestCase):
    def run_main(self,fake,*args):
        here=os.getcwd()
        request,model=c.t.pilot.request,c.t.nightly.MODEL
        with TemporaryDirectory() as folder, patch.object(c,'plain',fake), patch.object(os,'startfile',lambda _:None,create=True):
            os.chdir(folder)
            try:
                c.main(['--anytime',*args])
                return Path('compare-report.txt').read_text(encoding='utf-8'),Path('compare.html').read_text(encoding='utf-8')
            finally:
                os.chdir(here)
                self.assertIs(c.t.pilot.request,request)
                self.assertEqual(c.t.nightly.MODEL,model)

    def test_each_model_gets_the_same_work(self):
        fake=Fake([c.JUDGE,NEW])
        text,html=self.run_main(fake)
        self.assertEqual(text.count('drafts passing the checks 0/16'),2)
        self.assertEqual(text.count('WITHHELD | tries 3'),32)
        mine=lambda m:[{k:v for k,v in p.items() if k not in ('model','think')} for p in fake.log if p['model']==m]
        self.assertEqual(mine(c.JUDGE),mine(NEW))
        self.assertTrue(all(p['think'] is False for p in fake.log if p['model']==NEW))
        self.assertTrue(all('think' not in p for p in fake.log if p['model']==c.JUDGE))
        self.assertNotIn('<b>answer',html)
        self.assertNotIn('/*DATA*/',html)

    def test_slow_or_failing_model_does_not_stop_the_rest(self):
        text,_=self.run_main(Fake([c.JUDGE,NEW,'gemma4:12b'],slow=[NEW],broken=['gemma4:12b']))
        self.assertIn('SKIPPED: too slow (2.0 tokens a second)',text)
        self.assertIn('SKIPPED: stopped: TimeoutError',text)
        self.assertEqual(text.count('drafts passing the checks'),1)

    def test_rounds_match_the_real_tool(self):
        # A draft that passes the checks on its second try is accepted there, as trial22.make does.
        good=dict(note='x')
        with patch.object(c,'plain',Fake([c.JUDGE])), patch.object(c.t.nightly,'generate',side_effect=lambda e,x,a,f,**k:dict(good,attempt=a)) as gen, \
             patch.object(c.t,'screen',side_effect=lambda e,x,d:None if d['attempt'] else ('topic','Hint.')):
            rows=c.write_all(c.Writer(c.JUDGE))
        self.assertTrue(all(r['draft']['attempt']==1 and r['tries']==2 for r in rows))
        self.assertEqual(gen.call_args_list[16].args[3],c.t.BASE+'Correct the previous error. '+c.t.RULES['topic']+' Hint. ')
        self.assertEqual(gen.call_count,32)

    def test_needs_two_models_and_stays_clear_of_the_daily_run(self):
        with self.assertRaisesRegex(SystemExit,'Only one model'):
            self.run_main(Fake([c.JUDGE]))
        with patch.object(c,'datetime') as clock:
            clock.now.return_value=datetime(2026,12,26,8,50)
            with self.assertRaisesRegex(SystemExit,'9:00 AM'):
                c.main([])
