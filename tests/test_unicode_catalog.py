from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import discovery

class UnicodeCatalog(unittest.TestCase):
    def test_title_matching(self):
        rows=[dict(id='a',title='心跳文学部：玉石俱焚'),dict(id='b',title='心跳文学部：新世界'),
              dict(id='c',title='Красная заря',aliases=['Red Dawn'])]
        for title,expected in [('心跳文学部 新世界.zip','b'),('心跳文学部：玉石俱焚','a'),('КРАСНАЯ ЗАРЯ.zip','c'),('red dawn','c')]:
            self.assertEqual(expected,discovery.match_mod(dict(title=title),rows)['id'])
        self.assertIsNone(discovery.match_mod(dict(title='心跳文学部'),rows))

    def test_accents(self):
        self.assertEqual(discovery.norm('Café'),discovery.norm('cafe'))
        self.assertNotEqual(discovery.norm('彼端'),discovery.norm('心结'))

