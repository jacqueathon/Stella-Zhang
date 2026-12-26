from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import practice


class Tests(TestCase):
    def test_16_cases_reported_and_patches_removed(self):
        t=practice.t
        generate,screen=t.nightly.generate,t.screen
        with TemporaryDirectory() as folder, patch.object(t.pilot,'installed',return_value='sha256:'+'a'*64), \
             patch.object(t.pilot,'request',side_effect=ValueError('Bad draft')):
            path=Path(folder)/'report.txt'
            practice.main(path)
            text=path.read_text(encoding='utf-8')
        self.assertIn('accepted 0/16, shared 0/8, personal 0/8',text)
        self.assertEqual(text.count('WITHHELD | tries 3'),16)
        self.assertIs(t.nightly.generate,generate)
        self.assertIs(t.screen,screen)
