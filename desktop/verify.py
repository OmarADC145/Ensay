"""Inspect a signed release without executing portable executables or extracting files."""
import hashlib
import json
from pathlib import Path
import struct
import sys
from zipfile import ZipFile
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from build import sha, ASSETS


def machine(f):
    if f.read(2) != b"MZ":
        raise ValueError("Missing DOS header")
    f.seek(60)
    offset = int.from_bytes(f.read(4), "little")
    f.seek(offset)
    if f.read(6) != b"PE\0\0\x64\x86":
        raise ValueError("Expected an AMD64 PE image")
    f.seek(offset+24+68)
    return int.from_bytes(f.read(2), "little")


def verify(path, public_key):
    key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_key))
    size = path.stat().st_size
    with path.open("rb") as f:
        if size > 700 << 20 or machine(f) != 2:
            raise ValueError("Expected bounded Windows GUI application")
        f.seek(-76,2)
        signature,length,magic=struct.unpack("<64sI8s",f.read(76))
        if length>8192 or magic!=b"ENSAY01!":
            raise ValueError("Invalid framing")
        end=size-76-length
        f.seek(end)
        msg=f.read(length)
        key.verify(signature,msg)
        info=json.loads(msg)
        f.seek(0)
        digest=hashlib.sha256()
        left=end
        while left:
            block=f.read(min(1024*1024,left))
            if not block:
                raise ValueError("Truncated installer")
            digest.update(block)
            left-=len(block)
        if digest.hexdigest()!=info["digest"]:
            raise ValueError("Hash mismatch")
        if not 0<info["prefix"]<end:
            raise ValueError("Invalid prefix")
    with ZipFile(path) as z:
        files=z.infolist()
        names={item.filename.lower() for item in files}
        expanded=sum(item.file_size for item in files)
        if len(files)>30000 or len(files)!=len(names) or expanded>1800<<20:
            raise ValueError("Unusable payload")
        if min(x.header_offset for x in files)!=info["prefix"]:
            raise ValueError("Wrong executable boundary")
        for item in files:
            name=item.filename
            if (name[0]=="/" or "\\" in name or ":" in name or ".." in name
                    or name.endswith((".pem",".sqlite",".proof",".env","probe.mjs"))
                    or item.file_size>500<<20 or max(map(len,name.split("/")))>240):
                raise ValueError("Unexpected entry "+name)
        for name in ("bin/node.exe","chrome/chrome.exe"):
            with z.open(name) as f:
                machine(f)
        for name in ("model.onnx","vocab.txt"):
            if hashlib.sha256(z.read("weights/"+name)).hexdigest()!=ASSETS[name][0]:
                raise ValueError("Model changed")
        for name in ("app/apps/server/desktop.ts","app/apps/dashboard/dist/index.html","app/LICENSE",
                     "app/node_modules/playwright-core/package.json","app/node_modules/onnxruntime-common/package.json",
                     "app/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm","app/apps/demo/index.html",
                     "chrome/chrome.dll","chrome/chrome_renderer.dll","licenses/node-license.txt","licenses/chromium-license.txt"):
            z.getinfo(name)
        if z.testzip() is not None:
            raise ValueError("CRC error")
    print(json.dumps(dict(version=info["version"],sequence=info["sequence"],sha256=sha(path),bytes=size,expanded=expanded,
                          count=len(files),pe="Windows GUI x64",publicKey=public_key,signature="Ed25519 verified",
                          nativeWindows="pending"),indent=2))


if __name__=="__main__":
    verify(Path(sys.argv[1]),sys.argv[2])

