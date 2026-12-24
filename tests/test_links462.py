import unittest
from unittest.mock import patch,MagicMock
from urllib.error import HTTPError
import discovery

class Links(unittest.TestCase):
    url="https://example.org/a"
    other="https://example.org/b"

    @staticmethod
    def missing():
        return HTTPError(Links.url,404,"Not found",{},None)

    def setUp(self):
        self.ok=MagicMock()
        self.ok.__enter__.return_value.status=200
        self.row=dict(download=self.url,download_alternatives=[self.url,self.other])

    def test_head_false_negative(self):
        with patch.object(discovery,'open_public',side_effect=[self.missing(),self.ok]) as probe:
            self.assertEqual(discovery.check_link(self.row)['status'],'reachable')
            self.assertEqual(probe.call_args.kwargs['method'],'GET')
            self.assertEqual(probe.call_args.kwargs['extra_headers']['Range'],'bytes=0-0')

    def test_mirror(self):
        with patch.object(discovery,'open_public',side_effect=[self.missing(),self.missing(),self.ok]) as probe:
            r=discovery.check_link(self.row)
            self.assertEqual((r['status'],r['url']),('reachable',self.other))
            self.assertEqual(probe.call_count,3)

    def test_timeout_not_missing(self):
        with patch.object(discovery,'open_public',side_effect=[TimeoutError(),self.missing(),self.missing()]):
            self.assertEqual(discovery.check_link(self.row)['status'],'unknown')

    def test_all_gone(self):
        with patch.object(discovery,'open_public',side_effect=[self.missing() for _ in range(4)]):
            self.assertEqual(discovery.check_link(self.row)['status'],'unavailable')

    def test_without_source(self):
        self.assertEqual(discovery.check_link({})['status'],'missing')
