import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import doki_extras as extras
import doki_v22 as prefs

class LanguageSortTests(unittest.TestCase):
    def test_sort_choice(self):
        self.assertIn('language',prefs.LIBRARY_SORTS)
        self.assertEqual('recent',prefs.DEFAULT_APPEARANCE['library_sort'])

    def test_text(self):
        def sample(text,n):
            return extras.estimate_language([dict(quiz_lines=[{'text':text+str(i)} for i in range(n)])])
        english="What do you want from me when the others have gone and she was not here with you? "
        french="Je suis avec toi mais tu veux que nous partions pour une fois dans cette ville. "
        self.assertEqual('en',sample(english,25))
        self.assertEqual('fr',sample(french,25))
        self.assertIsNone(sample(english,5))
        self.assertIsNone(sample(english+french,25))
        self.assertIsNone(sample('Ok! ',40))
