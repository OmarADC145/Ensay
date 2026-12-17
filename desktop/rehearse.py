"""Disposable Linux desktop integration. Requires a private X display, Node and Playwright Chromium."""
from pathlib import Path
import json
import os
from tempfile import TemporaryDirectory
import subprocess
from zipfile import ZipFile
from io import BytesIO
from build import add, assets, bootstrap, payload, sign, HERE, ROOT, Ed25519PrivateKey

key = Ed25519PrivateKey.generate()
weights = Path(os.environ["ENSAY_MODEL_SOURCE"])
assets(weights, False)
with TemporaryDirectory(prefix="ensay-upgrade-") as temp:
    folder = Path(temp)
    root = folder/"install"
    stub = folder/"boot"
    bootstrap(key,stub,False)
    archive = folder/"runtime.zip"
    payload(archive,weights,False)
    probe = (HERE/"probe.mjs").read_bytes()
    with ZipFile(archive) as z, ZipFile(folder/"test.zip","w") as out:
        for item in z.namelist():
            if item == "app/apps/server/desktop.ts":
                original=z.read(item)
                line=b"await writeFile(ready, process.env.ENSAY_VERSION!, { mode: 0o600 })"
                assert line in original
                hook=line+b"\n  void import('./probe.mjs').then(m=>m.check(page)).catch(e=>{console.error(e);process.exit(1)})"
                add(out,item,BytesIO(original.replace(line,hook)))
            else:
                add(out,item,z.open(item))
        add(out,"app/apps/server/probe.mjs",BytesIO(probe))
    for seq,label in enumerate(("A","B"),1):
        sign(stub,folder/"test.zip",folder/(label+".exe"),key,seq,label,"Review build "+label)
    corrupt = bytearray((folder/"B.exe").read_bytes())
    corrupt[len(corrupt)//2]^=1
    (folder/"tamper.exe").write_bytes(corrupt)
    (folder/"short.exe").write_bytes(corrupt[:5000])
    # Fail before readiness after damaging a disposable AI preference. Recovery must restore it.
    with ZipFile(folder/"bad.zip","w") as out:
        add(out,"bin/node.exe",BytesIO(b'#!/bin/sh\necho corrupted > "$ENSAY_DATA/ai.json"\nexit 1\n'))
        add(out,"app/unused",BytesIO(b"unused"))
    sign(stub,folder/"bad.zip",folder/"C.exe",key,3,"C","Recovery drill")
    chrome=subprocess.check_output(["node","-p","require('playwright').chromium.executablePath()"],cwd=ROOT,text=True).strip()
    env=dict(os.environ,ENSAY_TEST_ROOT=str(root),TEST_CHROMIUM=chrome,ENSAY_TEST_FILES=temp)
    subprocess.run([folder/"A.exe"],env=env,check=True,timeout=150)
    assert (folder/"success").exists()
    assert json.loads((root/"current.json").read_text())["version"]=="B"
    assert not (root/"restore.json").exists()
    print((folder/"success").read_text())

