import unittest
from quarterly import fit,predict
from direct import evaluate,samples
class Tests(unittest.TestCase):
    def test_proxy_future_ignored(self):
        events=[('a',0,i) for i in [0,2,5]]+[('b',1,i) for i in [1,3,4]]
        def calculate(e):return predict(e,5,1,fit(e,5)[0])
        self.assertEqual(calculate(events),calculate(events+[('a',0,6),('new',1,6)]))
    def test_live_gap(self):
        data=[dict(series='a',q=i,covered=True,roles=[],unclassified=0) for i in range(4)]
        self.assertEqual(len(list(samples(data,3,1))),24)
        data[2]['covered']=False
        self.assertEqual(list(samples(data,3,1)),[])
        data[2]['covered']=True
        data[2]['series']='b'
        self.assertEqual(list(samples(data,3,1)),[])
    def test_live_future_ignored(self):
        rows=[dict(series='a',q=i,covered=True,roles=[0,1] if i%2 else [],unclassified=0) for i in range(12)]
        def run(x):return evaluate(dict(panel=x,labels=list(range(24))),3)
        self.assertEqual(len(run(rows)['shadow']),96)
        self.assertEqual(run(rows)['shadow'],run(rows+[dict(rows[0],q=12,roles=[2])])['shadow'])
        self.assertEqual(run(rows)['public_ratings'],0)
if __name__=='__main__':unittest.main()
