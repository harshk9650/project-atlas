import unittest,contextlib,io
from main import Cell
class Tests(unittest.TestCase):
    def run_cell(self,method='PNS',fault='none'):
        c=Cell(method,fault)
        with contextlib.redirect_stdout(io.StringIO()): result=c.cycle()
        return c,result
    def test_methods(self):
        for method in ['PNS','RSR']:
            c,ok=self.run_cell(method); self.assertTrue(ok); self.assertEqual(c.station,'B'); self.assertFalse(c.active)
    def test_faults(self):
        for fault in ['track','process']:
            c,ok=self.run_cell(fault=fault); self.assertFalse(ok); self.assertNotEqual(c.station,'B'); self.assertFalse(c.active)
    def test_interlock(self):
        c=Cell(); c.ready=True; c.pose='approach'
        with self.assertRaises(RuntimeError): c.move_track('B')
if __name__=='__main__': unittest.main()
