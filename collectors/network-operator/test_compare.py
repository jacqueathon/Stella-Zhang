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
        self.addCleanup(setattr,c,'studio_on',False)
        here=os.getcwd()
        request,model=c.t.pilot.request,c.t.nightly.MODEL
        with TemporaryDirectory() as folder, patch.object(c,'plain',fake), patch.object(os,'startfile',lambda _:None,create=True):
            os.chdir(folder)
            try:
                c.main(['--anytime',*(args or ['--studio','--ollama',*fake.names])])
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


class Thinkers(Fake):
    """New models in Ollama, each with a different thinking quirk."""
    def __call__(self,url,payload=None,headers=None,timeout=30):
        reply=super().__call__(url,payload,headers,timeout)
        if url.endswith('/api/generate') and 'prompt' in payload:
            if 'gpt-oss' in payload['model'] and payload.get('think') is False:
                raise c.HTTPError(url,400,'unsupported',{},None)
            if 'gemma4' in payload['model'] and payload.get('format'):
                reply.update(thinking=reply['response'],response='')
        return reply


class Studio(Fake):
    """Ollama plus an LM Studio stand-in. Each new model has a different thinking quirk."""
    def __init__(self,keys):
        super().__init__([c.JUDGE])
        self.keys,self.held,self.sent=keys,None,[]

    def __call__(self,url,payload=None,headers=None,timeout=30):
        if not url.startswith('http://127.0.0.1:1234/'):
            assert not (self.held and url.endswith('/api/generate') and payload.get('keep_alive')!=0),'two models loaded'
            return super().__call__(url,payload,headers,timeout)
        if url.endswith('/api/v1/models'):
            return dict(models=[dict(type='llm',key=k,loaded_instances=[dict(id=k)] if k==self.held else []) for k in self.keys])
        if url.endswith('/unload'):
            assert payload['instance_id']==self.held
            self.held=None
            return {}
        if url.endswith('/load'):
            assert self.loaded is None and self.held is None and payload['context_length']==8192
            self.held=payload['model']
            return {}
        assert url.endswith('/v1/chat/completions') and payload['model']==self.held
        self.sent.append(payload)
        model,effort=payload['model'],payload.get('reasoning_effort')
        if 'gpt-oss' in model and effort=='none':
            raise c.HTTPError(url,400,'unsupported',{},None)
        schema=payload.get('response_format',{}).get('json_schema',{}).get('schema')
        text='A short answer.'
        if schema:
            text=json.dumps({'answer':'Prepare one.'} if 'answer' in schema['required'] else {'accept':False} if 'accept' in schema['required'] else {})
        message=dict(content=text)
        if 'qwen3.5' in model and schema:
            message=dict(content='',reasoning_content=text)
        if 'broken' in model:
            message=dict(content='',reasoning_content='Thinking about it...')
        return dict(choices=[dict(message=message)],usage=dict(completion_tokens=10**6))


class StudioTests(TestCase):
    run_main=Tests.run_main

    def test_studio_models_get_the_same_work(self):
        fake=Studio(['google/gemma-4-12b','qwen/qwen3.5-9b','openai/gpt-oss-20b'])
        text,html=self.run_main(fake,'--ollama',c.JUDGE)
        self.assertEqual(text.count('drafts passing the checks 0/16'),4)
        prompts=lambda m:[(p['messages'][0]['content'],p.get('seed'),p['temperature']) for p in fake.sent if p['model']==m and 'seed' in p]
        ollama=[(p['prompt'],p['options']['seed'],p['options']['temperature']) for p in fake.log if 'seed' in p.get('options',{})]
        for key in fake.keys:
            self.assertEqual(prompts(key),ollama)
        used={k:{p.get('reasoning_effort') for p in fake.sent if p['model']==k and 'seed' in p} for k in fake.keys}
        self.assertEqual(used,{'google/gemma-4-12b':{'none'},'qwen/qwen3.5-9b':{'none'},'openai/gpt-oss-20b':{'low'}})
        self.assertIn('google/gemma-4-12b (LM Studio)',html)
        self.assertIsNone(fake.held)

    def test_model_without_usable_answers_is_skipped(self):
        text,_=self.run_main(Studio(['google/gemma-4-12b','lab/broken-gpt-9b']),'--ollama',c.JUDGE,'--studio','google/gemma-4-12b','broken-gpt-9b')
        self.assertIn('SKIPPED: did not return usable answers',text)
        self.assertEqual(text.count('drafts passing the checks'),2)

    def test_another_publishers_copy_is_found(self):
        with patch.object(c,'plain',Studio(['lmstudio-community/gemma-4-12b-it-GGUF','qwen2.5-14b-instruct'])):
            found=c.find_studio([*c.STUDIO,c.OPTIONAL])
        self.assertEqual(found,['lmstudio-community/gemma-4-12b-it-GGUF','qwen2.5-14b-instruct'])
        self.assertEqual(c.missing(c.STUDIO,found),['qwen/qwen3.5-9b','openai/gpt-oss-20b'])

    def test_studio_server_off_is_explained(self):
        class Off(Fake):
            def __call__(self,url,*args,**kwargs):
                if ':1234/' in url:
                    raise ConnectionRefusedError
                return super().__call__(url,*args,**kwargs)
        with self.assertRaisesRegex(SystemExit,'start its server'):
            self.run_main(Off([c.JUDGE]),'--ollama',c.JUDGE)

    def test_ollama_models_that_think(self):
        fake=Thinkers([c.JUDGE,'gemma4:12b','qwen3.5:9b','gpt-oss:20b'])
        text,_=self.run_main(fake)
        self.assertEqual(text.count('drafts passing the checks'),4)
        used={m:{str(p.get('think')) for p in fake.log if p['model']==m and 'seed' in p.get('options',{})} for m in fake.names}
        self.assertEqual(used,{c.JUDGE:{'None'},'gemma4:12b':{'False'},'qwen3.5:9b':{'False'},'gpt-oss:20b':{'low'}})
