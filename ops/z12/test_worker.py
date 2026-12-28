import unittest
from unittest.mock import patch
import worker

class Tests(unittest.TestCase):
    def test_generation(self):
        source={'description':'Analyse campaigns','skills':'SQL'}
        for allowed in (False,True):
            used=[]
            def fake(model,prompt,data,fields):
                used.append(model)
                if 'useful' in fields:
                    return dict(supported=allowed,useful=True)
                return dict.fromkeys(fields,'Example?')
            self.assertEqual(bool(worker.generate(source,fake)),allowed)
            self.assertEqual(used,list(worker.MODELS))

    def test_no_profile(self):
        self.assertIsNone(worker.generate({'description':'Example'}))

    def test_no_unsolicited_generation(self):
        from unittest.mock import MagicMock
        db=MagicMock()
        db.execute.return_value.fetchone.return_value=(None,)
        with patch('worker.generate') as generate:
            self.assertEqual(worker.step(db),'idle')
            generate.assert_not_called()
        db.execute.assert_called_once_with('select z12_private.claim()')

    def test_malformed(self):
        with self.assertRaises(ValueError):
            worker.infer('unused','task',{'description':'x'*18000},{})

if __name__=='__main__':
    unittest.main()
