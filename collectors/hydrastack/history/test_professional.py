import unittest
from unittest.mock import patch
import professional as p


class Professional(unittest.TestCase):
    def test_roles(self):
        for title,expected in [('Controller','finance'),('Sr Marketing Manager','marketing'),
                               ('Procurement Manager','operations'),('Data Analyst','analytics'),
                               ('Backend Engineer','technology'),('Analytics Engineer - Finance','analytics')]:
            self.assertEqual(p.classify(title),expected)
        for title in ['Marketing Internship','Software Engineer, New Grad','General Application - Operations',
                      'Account Executive, Payroll Sales','Finance Intern','Coach','Engineering Co-op']:
            self.assertIsNone(p.classify(title))
        self.assertIsNone(p.classify('Marketing Assistant','Internship'))

    def test_places(self):
        for place in ['Office - Los Angeles, CA','California - Los Angeles','Irvine, CA']:
            self.assertTrue(p.regional('Example',place))
        self.assertTrue(p.regional('ICEYE US','Irvine'))
        for place in ['Orange, NJ','Irvine','Los Angeles','Remote','Glendale, AZ']:
            self.assertFalse(p.regional('Example',place))

    def test_planner(self):
        state={'boards':[dict(provider='lever',covered=0),dict(provider='ashby',covered=5)],'done':[]}
        slots=[dict(provider=s,observed=d) for s,d in [('ashby','2026-04-01'),('lever','2026-07-01'),('lever','2026-08-01')]]
        day=p.dt.date(2026,12,20)
        self.assertEqual(p.choose(state,slots,day)[0],slots[1])
        state['done']=['lever/2026-07-01','lever/2026-08-01']
        self.assertEqual(p.choose(state,slots,day),slots[:1])
        self.assertFalse(p.choose(state,[dict(provider='lever',observed='2027-01-01')],day))
        manifest=p.sources()
        self.assertEqual(len(manifest),len(set((r['provider'],r['observed']) for r in manifest)))

    def test_table(self):
        text='Date Posted\n| **[Zoox](https://zoox.com)** | Operations Lead | Senior | Los Angeles, CA | - | [apply](https://jobright.ai/jobs/info/'+'a'*24+') | 2025-02-15 |'
        self.assertEqual(list(p.jobright(text,{'zoox':'Zoox'},'2025-02-28'))[0]['category'],'operations')
        self.assertFalse(list(p.jobright(text,{'zoox':'Zoox'},'2025-02-01')))
        later=text.replace('2025-02-15','2027-02-15')
        self.assertEqual(len(list(p.jobright(later,{'zoox':'Zoox'},'2027-02-28'))),1)
        with self.assertRaises(ValueError):
            list(p.jobright('empty',{},'2025-02-01'))

    def test_failure_isolation_and_preview(self):
        slots=[dict(provider='lever',observed='2026-04-17'),dict(provider='ashby',observed='2026-04-17')]
        for save in [True,False]:
            with patch.object(p,'rpc',side_effect=[{},1]) as rpc,patch.object(p,'choose',return_value=slots),patch.object(p,'fetch',side_effect=[TimeoutError(),{'rows':[]}]),patch('builtins.print'):
                self.assertEqual(p.run(save),1)
                self.assertEqual(rpc.call_count,2 if save else 1)

    def test_parquet(self):
        import duckdb
        with p.tempfile.TemporaryDirectory() as folder:
            path=p.Path(folder)/'sample.parquet'
            db=duckdb.connect()
            db.execute("""copy (select 'lever:team:abc' id,'team' source_slug,'IT Manager' title,
              'https://jobs.lever.co/team/abc' apply_url,['Irvine, CA'] locations,
              '2026-09-01T00:00:00Z' posted_at, 'full time' employment_type)
              to ? (format parquet)""",[str(path)])
            db.close()
            state={'boards':[dict(employer='Team',token='team',provider='lever')]}
            r=list(p.parquet(path,'lever',state,'2026-05-01'))[0]
            self.assertEqual(r['category'],'technology')
            self.assertIsNone(r['reported'])
