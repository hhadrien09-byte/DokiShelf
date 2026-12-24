"""Deterministic, local queue tests. All network and imports replaced with fakes."""
import io
import json
import os
from pathlib import Path
import tempfile
import threading
import time
import unittest
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import patch
import zipfile
import discovery as d


def archive(char=b"a"):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,"w") as z:z.writestr("game/test.txt",char*128)
    return stream.getvalue()


class Response(io.BytesIO):
    def __init__(self,url,data,tag='"v1"',start=0):
        self.url=url
        self.status=206 if start else 200
        self.headers={"Content-Length":str(len(data)-start),"ETag":tag}
        if start:self.headers["Content-Range"]=f"bytes {start}-{len(data)-1}/{len(data)}"
        super().__init__(data[start:])
    def geturl(self):return self.url


class Downloads(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.imports=[]
        self.s=SimpleNamespace(root=Path(tmp.name),state={},import_mod=self.install)
        self.url="https://example.org/mod.zip"
        self.q=d.Downloads(self.s)
        self.q.retry_delays=(.001,.001)
        self.data=archive()
        self.gate=threading.Event()
        self.started=threading.Event()
        self.calls=[]
        self.tag='"v1"'
        self.net=patch.object(d,"open_public",side_effect=AssertionError("unexpected network call"))
        self.guard=self.net.start()
        self.addCleanup(self.net.stop)
        self.archive=patch.object(d,"archive_response",self.response)
        self.archive.start()
        self.addCleanup(self.archive.stop)
        self.addCleanup(self.finish)

    def finish(self):
        self.gate.set()
        for row in self.q.list():self.q.stop(row["id"])
        self.wait(lambda:not self.q.finalizing)

    def install(self,path,name,catalog_id=""):
        self.imports.append(path.read_bytes())
        return {"id":"a"*32}

    @contextmanager
    def response(self,url,*args):
        self.calls.append(url)
        self.started.set()
        self.gate.wait(3)
        response=Response(url,self.data,self.tag)
        with response:yield response,response.read(8),"zip"

    def wait(self,condition):
        end=time.monotonic()+5
        while not condition():
            if time.monotonic()>end:self.fail("worker timeout "+str(self.q.list()))
            time.sleep(.005)

    def row(self,key):
        return next(r for r in self.q.list() if r["id"]==key)

    def status(self,key,status):
        self.wait(lambda:self.row(key)["status"]==status)

    def pause_partial(self):
        ready=threading.Event()
        gate=self.gate
        class Blocking(Response):
            def read(self,n=-1):
                if self.tell()>0:
                    ready.set()
                    gate.wait(3)
                return super().read(n)
        @contextmanager
        def block(url,*args):
            with Blocking(url,self.data,self.tag) as r:yield r,r.read(8),"zip"
        with patch.object(d,"archive_response",block):
            key=self.q.start(self.url)
            self.assertTrue(ready.wait(3))
            self.q.control("pause",key)
            self.assertTrue(self.row(key)["stopping"])
            self.gate.set()
            self.status(key,"paused")
            self.assertFalse(self.imports)
            return key

    def test_fifo_first_and_cancel(self):
        ids=[self.q.start(self.url+str(i)) for i in range(6)]
        self.wait(lambda:len(self.calls)==3)
        self.assertEqual(self.row(ids[4])["position"],2)
        self.q.control("first",ids[5])
        self.assertEqual([self.row(k)["position"] for k in ids[3:]],[2,3,1])
        self.q.control("pause",ids[4])
        self.q.stop(ids[3])
        self.q.stop(ids[0])
        self.gate.set()
        self.status(ids[5],"done")
        self.wait(lambda:not self.q.finalizing)
        self.assertEqual(self.calls[-1],self.url+"5")
        self.assertEqual(len(self.imports),3)
        self.q.control("clear")
        self.assertEqual([r["id"] for r in self.q.list()],[ids[4]])
        self.q.control("remove",ids[4])
        self.assertFalse(self.q.list())

    def test_persistence_offline(self):
        ids=[self.q.start(self.url+str(i)) for i in range(4)]
        self.wait(lambda:len(self.calls)==3)
        self.q.control("pause",ids[3])
        with patch.object(threading.Thread,"start",side_effect=AssertionError("startup network")):
            copy=d.Downloads(self.s)
        self.assertEqual([r["id"] for r in copy.list()],ids)
        self.assertTrue(all(r["status"]=="paused" for r in copy.list()))
        self.s.state["journal3"]={"offline":True}
        for a in ["resume","resume_all"]:
            with self.assertRaises(ValueError):copy.control(a,ids[0])
        with self.assertRaises(ValueError):copy.start(self.url)
        self.q.control("pause_all")
        self.gate.set()
        self.wait(lambda:not self.q.finalizing)
        self.assertFalse(self.imports)
        self.s.state["journal3"]["offline"]=False
        self.q.control("resume_all")
        self.wait(lambda:len(self.imports)==4 and not self.q.finalizing)
        self.assertFalse(d.Downloads(self.s).list())

    def test_validated_range_and_trim(self):
        key=self.pause_partial()
        path,_=self.q.cache_paths(self.url)
        os.utime(path,(1,1))
        self.q.trim_cache()
        self.assertTrue(path.exists())
        self.q=d.Downloads(self.s)
        self.assertEqual(self.row(key)["bytes"],8)
        with patch.object(d,"open_public",return_value=Response(self.url,self.data,start=8)) as fetch:
            self.q.control("resume",key)
            self.status(key,"done")
            self.assertEqual(fetch.call_args.args[-1],{"Range":"bytes=8-","If-Range":'"v1"'})
        self.assertEqual(self.row(key)["resumed"],8)
        self.assertEqual(self.imports,[self.data])

    def test_crash_tail_resume(self):
        key=self.pause_partial()
        path,_=self.q.cache_paths(self.url)
        with path.open('ab') as stream:stream.write(b'uncommitted')
        self.q=d.Downloads(self.s)
        self.assertEqual(self.row(key)["bytes"],8)
        with patch.object(d,"open_public",return_value=Response(self.url,self.data,start=8)):
            self.q.control("resume",key)
            self.status(key,"done")
        self.assertEqual(self.row(key)["resumed"],8)
        self.assertEqual(self.imports,[self.data])

    def test_checkpoint_during_transfer(self):
        ready=threading.Event()
        gate=self.gate
        self.q.checkpoint_bytes=16
        class Short(Response):
            def read(self,n=-1):
                if self.tell()>=24:
                    ready.set()
                    gate.wait(4)
                return super().read(min(n,16))
        @contextmanager
        def block(url,*args):
            with Short(url,self.data,self.tag) as r:yield r,r.read(8),"zip"
        with patch.object(d,"archive_response",block):
            key=self.q.start(self.url)
            self.assertTrue(ready.wait(3))
            path,side=self.q.cache_paths(self.url)
            info=json.loads(side.read_text())
            self.assertEqual(info['verified_bytes'],24)
            self.assertEqual(info['sha256'],self.q._checksum(path))
            self.assertFalse(info['complete'])
            self.gate.set()
            self.status(key,'done')
            self.assertEqual(self.imports,[self.data])

    def test_mismatched_response_size(self):
        key=self.pause_partial()
        partial=Response(self.url,self.data,start=8)
        partial.headers["Content-Length"]="1"
        with patch.object(d,"open_public",return_value=partial):
            self.q.control("resume",key)
            self.status(key,"done")
        self.assertTrue(partial.closed)
        self.assertEqual(self.row(key)["resumed"],0)
        self.assertEqual(self.imports,[self.data])

    def test_changed_version(self):
        key=self.pause_partial()
        self.tag='"v2"'
        self.data=archive(b"b")
        self.q.control("resume",key)
        self.status(key,"done")
        self.guard.assert_not_called()
        self.assertEqual(self.row(key)["resumed"],0)
        self.assertEqual(self.imports,[self.data])

    def test_damaged_partial(self):
        key=self.pause_partial()
        path,_=self.q.cache_paths(self.url)
        path.write_bytes(b"bad data")
        self.q.control("resume",key)
        self.status(key,"done")
        self.guard.assert_not_called()
        self.assertEqual(self.imports,[self.data])

    def test_range_mismatch_restarts(self):
        key=self.pause_partial()
        with patch.object(d,"open_public",return_value=Response(self.url,archive(b"z"),'"v2"',8)):
            self.q.control("resume",key)
            self.status(key,"done")
        self.assertEqual(self.row(key)["resumed"],0)
        self.assertEqual(self.imports,[self.data])

    def test_range_timeout_retries_from_checkpoint(self):
        key=self.pause_partial()
        with patch.object(d,"open_public",side_effect=[TimeoutError(),Response(self.url,self.data,start=8)]) as fetch:
            self.q.control("resume",key)
            self.status(key,"done")
        self.assertEqual(fetch.call_count,2)
        self.assertEqual(self.row(key)["resumed"],8)
        self.assertEqual(self.imports,[self.data])

    def test_range_failure_keeps_checkpoint_after_retries(self):
        key=self.pause_partial()
        path,side=self.q.cache_paths(self.url)
        before=path.read_bytes(),side.read_bytes()
        with patch.object(d,"open_public",side_effect=ConnectionResetError()):
            self.q.control("resume",key)
            self.status(key,"error")
        self.assertEqual((path.read_bytes(),side.read_bytes()),before)
        self.assertEqual(self.row(key)["retries"],2)
        self.assertFalse(self.imports)

    def test_pause_while_range_rejected_preserves_checkpoint(self):
        key=self.pause_partial()
        path,side=self.q.cache_paths(self.url)
        # A longer verified prefix exposes any reset to the 8-byte magic header.
        path.write_bytes(self.data[:32])
        info=json.loads(side.read_bytes())
        info.update(verified_bytes=32,sha256=d.Downloads._checksum(path))
        side.write_text(json.dumps(info),encoding="utf-8")
        before=path.read_bytes(),side.read_bytes()
        def reject(*args):
            self.q.control("pause",key)
            return Response(self.url,self.data)
        with patch.object(d,"open_public",side_effect=reject):
            self.q.control("resume",key)
            self.status(key,"paused")
        self.assertEqual((path.read_bytes(),side.read_bytes()),before)
        self.assertFalse(self.imports)

    def test_bounded_retry(self):
        with patch.object(d,"archive_response",side_effect=TimeoutError()) as get:
            key=self.q.start(self.url)
            self.status(key,"error")
            self.assertEqual(get.call_count,3)
            self.assertEqual(self.row(key)["retries"],2)
        self.gate.set()
        self.q.control("retry",key)
        self.status(key,"done")
        self.assertEqual(self.imports,[self.data])

    def test_no_retry_during_import(self):
        count=[]
        def fail(*args,**kw):
            count.append(1)
            self.assertFalse(d.Downloads(self.s).list())
            raise TimeoutError()
        self.s.import_mod=fail
        self.gate.set()
        key=self.q.start(self.url)
        self.status(key,"error")
        self.assertEqual(len(count),1)

    def test_size_notice_is_informational_and_danger_still_blocks(self):
        url="https://drive.google.com/file/d/abcdefghijk/view"
        self.archive.stop()
        target="https://drive.usercontent.google.com/download"
        page=b"""<p>Too large for virus scan</p>
        <form id="download-form" action="https://drive.usercontent.google.com/download">
        <input type="hidden" name="confirm" value="token">
        <input type="hidden" name="id" value="abcdefghijk"></form>"""
        for warning in (b"malware",b"infected",b"captcha",b"access denied",b"quota exceeded"):
            self.assertFalse(d.google_size_confirmation(page+warning,target,url))
        with patch.object(d,"open_public",side_effect=[Response(target,page),Response(target,self.data)]) as fetch:
            key=self.q.start(url)
            self.status(key,"done")
            self.assertTrue(self.row(key)["drive_unscanned"])
            self.assertEqual(fetch.call_count,2)

    def test_drive_consent_scoped_to_same_job(self):
        with patch.object(self.q,"_dispatch"):
            key=self.q.start(self.url,allow_drive_size=True)
            self.q.control("pause",key)
            self.q.control("resume",key)
            self.assertTrue(self.q.jobs[key]["_drive"])
            other=self.q.start(self.url+"2")
            self.assertFalse(self.q.jobs[other]["_drive"])
            copy=d.Downloads(self.s)
            self.assertFalse(copy.jobs[key].get("_drive",False))

    def test_drive_confirmation(self):
        with patch.object(d,"archive_response",side_effect=d.DriveSizeConfirmation("confirm")):
            key=self.q.start(self.url)
            self.status(key,"confirm_required")
        self.assertEqual(d.Downloads(self.s).list()[0]["status"],"paused")
        self.gate.set()
        self.assertEqual(self.q.confirm(key),key)
        self.status(key,"done")

    def test_drive_size(self):
        @contextmanager
        def drive(url,*args):
            with Response(url,self.data) as response:yield response,response.read(8),"zip"
        with patch.object(d,"drive_folder_manifest",return_value=("archive",("Game.zip",self.url))),patch.object(d,"archive_response",drive):
            key=self.q.start("https://drive.google.com/drive/folders/1234567890123456789012345")
            self.status(key,"done")
        self.assertEqual(self.row(key)["size"],len(self.data))

    def test_serial_import(self):
        guard=threading.Lock()
        conflicts=[]
        def serialized(*a,**kw):
            if not guard.acquire(False):conflicts.append(1);raise AssertionError()
            try:
                time.sleep(.03)
                return self.install(*a,**kw)
            finally:guard.release()
        self.s.import_mod=serialized
        ids=[self.q.start(self.url+str(i)) for i in range(4)]
        self.gate.set()
        for key in ids:self.status(key,"done")
        self.assertFalse(conflicts)

    def test_invalid_urls(self):
        for url in ("file:///abc","http://example.org/","https://name:pass@example.org","https://127.0.0.1/","https://[::1]/"):
            with self.assertRaises(ValueError):self.q.start(url)
        self.q.queue_file.write_text(json.dumps({"format":1,"jobs":[{"id":"f"*32,"url":"http://example.org"}]}))
        self.assertFalse(d.Downloads(self.s).list())

if __name__=="__main__":unittest.main()
