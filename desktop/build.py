"""Build a Windows setup on Linux. Run npm ci and npm run build first.
Dependencies: Go, Python cryptography. Supply an owner-controlled Ed25519 PEM.
"""
import argparse
from contextlib import closing
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tarfile
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
HF = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/"
ORT = "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.24.3/"
ASSETS = {
    "node-win-x64-24.22.3.tgz": ("e284d488d0c7ed4cac1661a5af10a034e42a112689b329f4d0e2551e868462fd", "https://registry.npmjs.org/node-win-x64/-/node-win-x64-24.22.3.tgz"),
    "node-license": ("5888dbb9a1d2b18f2c3e6c5f6af1b39de658372b402a0577b002777f14c62ace", "https://raw.githubusercontent.com/nodejs/node/v24.22.3/LICENSE"),
    "chromium.zip": ("925e3f6c2890a6ce2755537a2dddab1518107e8bfe8a4b2fd899c7f495f283f9", "https://storage.googleapis.com/chromium-browser-snapshots/Win_x64/1774582/chrome-win.zip"),
    "chromium-license": ("368cca1106be99d39ecd32a38d8305585d802a475effb66380b91ffc9bcf709b", "https://raw.githubusercontent.com/chromium/chromium/0d97740965a7afa727fc23f9a96e78823c18bd18/LICENSE"),
    "ort-license": ("2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c", ORT+"LICENSE"),
    "ort-notices": ("0e07b95f3a8d6230037707c5c4a2b554d12c4cb67369669ac255635528ffcee2", ORT+"ThirdPartyNotices.txt"),
    "model.onnx": ("afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1", HF+"onnx/model_quantized.onnx"),
    "vocab.txt": ("07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3", HF+"vocab.txt"),
}


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def assets(folder, windows):
    for name, (digest, url) in ASSETS.items():
        if not windows and name not in ("model.onnx","vocab.txt"):
            continue
        dest = folder/name
        if not dest.exists():
            subprocess.run(["curl", "--proto", "=https", "-fsSL", "--retry", "2", url, "-o", str(dest)], check=True)
        if sha(dest) != digest:
            raise ValueError(f"Asset hash mismatch: {name}")


def bootstrap(key, output, windows):
    pub = key.public_key().public_bytes(serialization.Encoding.Raw,serialization.PublicFormat.Raw).hex()
    flags = "-s -w -X main.publicKey="+pub
    if windows:
        flags += " -H windowsgui"
    subprocess.run(["go","build","-trimpath","-buildvcs=false","-ldflags",flags,"-o",str(output),"."],
                   cwd=HERE, env=dict(os.environ,GOOS="windows" if windows else "linux",GOARCH="amd64",CGO_ENABLED="0"),check=True)
    return pub


def add(z, name, stream):
    if not name or name.startswith("/") or any(s in ("", ".", "..") for s in name.split("/")) or ":" in name or "\\" in name:
        raise ValueError("Unsafe package path")
    entry = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
    entry.compress_type = ZIP_DEFLATED
    entry._compresslevel = 5
    entry.external_attr = 0o100700 << 16
    with closing(stream), z.open(entry,"w") as dest:
        shutil.copyfileobj(stream,dest,1024*1024)


def payload(file, folder, windows):
    with ZipFile(file, "w") as z:
        if windows:
            with tarfile.open(folder/"node-win-x64-24.22.3.tgz") as tar:
                add(z,"bin/node.exe",tar.extractfile("package/bin/node.exe"))
            with ZipFile(folder/"chromium.zip") as chrome:
                for name in sorted(chrome.namelist()):
                    if name.endswith("/") or not name.startswith("chrome-win/"):
                        continue
                    child = name[len("chrome-win/"):]
                    if child not in ("interactive_ui_tests.exe","setup.exe"):
                        add(z,"chrome/"+child,chrome.open(name))
            for name in ("ort-license","ort-notices","chromium-license","node-license"):
                add(z,"licenses/"+name+".txt",(folder/name).open("rb"))
            goroot = Path(subprocess.check_output(["go","env","GOROOT"],text=True).strip())
            add(z,"licenses/go.txt",(goroot/"LICENSE").open("rb"))
        else:
            # Integration harness uses system binaries in place of Windows executables.
            add(z,"bin/node.exe",BytesIO(b'#!/bin/sh\nexec node "$@"\n'))
            add(z,"chrome/chrome.exe",BytesIO(b'#!/bin/sh\nexec "$TEST_CHROMIUM" "$@"\n'))
        for key in ("model.onnx","vocab.txt"):
            add(z,"weights/"+key,(folder/key).open("rb"))
        for path in ("LICENSE","THIRD_PARTY.md","package.json","package-lock.json","docs/licenses/dashboard.txt","docs/licenses/axe-core.txt","docs/licenses/npm.md"):
            add(z,"app/"+path,(ROOT/path).open("rb"))
        for folder in ("apps/server","apps/demo","apps/dashboard/dist","packages/runner","packages/protocol","packages/model-adapters","packages/evidence","node_modules/@fontsource-variable/inter","node_modules/react","node_modules/react-dom","node_modules/scheduler","node_modules/playwright","node_modules/playwright-core","node_modules/axe-core","node_modules/zod","node_modules/onnxruntime-common","node_modules/onnxruntime-web"):
            for p in sorted((ROOT/folder).rglob("*")):
                if not p.is_file() or p.is_symlink():
                    continue
                if folder=="node_modules/onnxruntime-web" and p.name not in ("package.json","ort.node.min.mjs","ort.node.min.js","ort-wasm-simd-threaded.wasm","ort-wasm-simd-threaded.mjs"):
                    continue
                if folder.startswith(("packages/","apps/server")) and p.suffix!=".ts" and p.name!="package.json":
                    continue
                if not folder.startswith("node_modules/") and (p.name.startswith(".") or "node_modules" in p.parts):
                    continue
                add(z,"app/"+p.relative_to(ROOT).as_posix(),p.open("rb"))


def sign(stub, archive, output, key, seq, version, notes):
    if seq<1 or len(notes)>1500 or not 0<len(version)<=80:
        raise ValueError("Check release metadata")
    with output.open("wb") as f:
        for path in (stub,archive):
            with path.open("rb") as src:
                shutil.copyfileobj(src,f,1024*1024)
    msg=json.dumps(dict(prefix=stub.stat().st_size,digest=sha(output),sequence=seq,version=version,notes=notes),separators=(",",":")).encode()
    if len(msg)>8192:
        raise ValueError("Release notes too long")
    with output.open("ab") as f:
        f.write(msg+key.sign(msg)+struct.pack("<I",len(msg))+b"ENSAY01!")
    output.chmod(0o700)


if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--assets",type=Path,required=True)
    cli.add_argument("--key",type=Path,required=True)
    cli.add_argument("--out",type=Path,required=True)
    cli.add_argument("--sequence",type=int,required=True)
    cli.add_argument("--version",required=True)
    cli.add_argument("--notes",required=True)
    a=cli.parse_args()
    if ROOT in a.key.resolve().parents or a.key.stat().st_mode & 0o077:
        raise ValueError("Use a private signing file outside this checkout, mode 0600")
    key=serialization.load_pem_private_key(a.key.read_bytes(),password=None)
    if not isinstance(key,Ed25519PrivateKey):
        raise ValueError("Use an Ed25519 key")
    a.out.mkdir(exist_ok=True,parents=True)
    a.assets.mkdir(exist_ok=True,parents=True)
    assets(a.assets, True)
    with tempfile.TemporaryDirectory() as d:
        stub=Path(d)/"ENSAY.exe"
        print("Verification key",bootstrap(key,stub,True),flush=True)
        package=Path(d)/"payload.zip"
        payload(package,a.assets,True)
        output=a.out/"ENSAY-Setup.exe"
        sign(stub,package,output,key,a.sequence,a.version,a.notes)
        digest=sha(output)+"  ENSAY-Setup.exe\n"
        (a.out/"SHA256SUMS").write_text(digest)
        print(digest)

