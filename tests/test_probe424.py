import os,sys,subprocess,textwrap,unittest
from unittest.mock import patch,Mock
import doki_panel

@unittest.skipUnless(os.name=="nt","requires Windows")
class VersionLookup(unittest.TestCase):
    def test_native_version(self):
        src=doki_panel.SOURCE.decode('ascii')
        body=src[src.index('        def _version_probe'):src.index('        if not hasattr(subprocess')]
        scope={}
        exec(textwrap.dedent(body),scope)
        probe=scope['_version_probe']
        original=Mock(return_value=b'passthrough')
        with patch.object(subprocess,'_dks42_original',original,create=True):
            version='%d.%d.%d'%sys.getwindowsversion()[:3]
            cmd='powershell (Get-WmiObject -class Win32_OperatingSystem).Version'
            self.assertEqual(probe(cmd),version+'\r\n')
            self.assertEqual(probe('wmic os get version').split(),['Version',version])
            original.assert_not_called()
            self.assertEqual(probe(cmd+' extra',shell=True),b'passthrough')
            original.assert_called_once_with(cmd+' extra',shell=True)

