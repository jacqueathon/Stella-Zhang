import unittest
from waves import wave,evaluate,panel

class WaveTests(unittest.TestCase):
    def test_volume_and_breadth(self):
        low=[[1]]*4
        self.assertEqual(wave(low,[1]),0)
        self.assertEqual(wave(low,[0]*100),0)
        self.assertEqual(wave(low,[0]*98+[1,2]),0)
        self.assertEqual(wave(low,[0,1,2]*3),0)
        self.assertEqual(wave(low,[0,1,2]*3+[0]),1)
        history=[[0]*12]*4
        self.assertEqual(wave(history,[0,1,2]*4+[0,1]),0)
        self.assertEqual(wave(history,[0,1,2]*5),1)
        self.assertIsNone(wave([None]+low[:3],[0,1,2]*20))

    def test_panels(self):
        rows=[dict(series='a',q=i,covered=True,roles=[0,1,2]*5 if i%3==1 else [0],unclassified=0) for i in range(12)]
        result=evaluate(panel(rows),3)
        self.assertGreater(result['positive_outcomes'],0)
        self.assertEqual(len(result['private_only']),4)
        self.assertFalse(result['published'])
        self.assertEqual(result,evaluate(panel(rows+[dict(rows[-1],q=12,roles=[1]*400)]),3))
        rows[-1]['unclassified']=2
        self.assertEqual(evaluate(panel(rows),3)['eligible_windows'],0)
        rows[-1].update(unclassified=0,covered=False)
        self.assertEqual(evaluate(panel(rows),3)['eligible_windows'],0)

if __name__=='__main__':unittest.main()
