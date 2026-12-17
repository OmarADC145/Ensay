package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestInstaller(t *testing.T) {
	root = t.TempDir()
	key, private, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	publicKey = hex.EncodeToString(key)
	var data bytes.Buffer
	data.WriteString("stub")
	z := zip.NewWriter(&data)
	file, e := z.Create("../outside")
	if e != nil {
		t.Fatal(e)
	}
	file.Write([]byte("probe"))
	if e = z.Close(); e != nil {
		t.Fatal(e)
	}
	digest := sha256.Sum256(data.Bytes())
	r := Release{Prefix: 4, Version: "test", Sequence: 2, Digest: hex.EncodeToString(digest[:])}
	msg, _ := json.Marshal(r)
	data.Write(msg)
	data.Write(ed25519.Sign(private, msg))
	binary.Write(&data, binary.LittleEndian, uint32(len(msg)))
	data.WriteString(magic)
	testFile := func(content []byte) *os.File {
		f, e := os.CreateTemp(root, "sample")
		if e != nil {
			t.Fatal(e)
		}
		t.Cleanup(func() { f.Close() })
		if _, e = f.Write(content); e != nil {
			t.Fatal(e)
		}
		return f
	}
	f := testFile(data.Bytes())
	if _, _, e = verify(f, 2); e == nil {
		t.Fatal("accepted replay")
	}
	meta, size, e := verify(f, 1)
	if e != nil {
		t.Fatal(e)
	}
	if unpack(f, meta, size) == nil {
		t.Fatal("unsafe paths accepted")
	}
	if _, e = os.Stat(path("outside")); !os.IsNotExist(e) {
		t.Fatal("wrote outside staging")
	}
	for _, offset := range []int{0, 12, data.Len() - 77, data.Len() - 76, data.Len() - 1} {
		sample := bytes.Clone(data.Bytes())
		sample[offset] ^= 1
		if _, _, e = verify(testFile(sample), 1); e == nil {
			t.Fatal("mutation accepted", offset)
		}
	}
}
func TestInterruptedMigration(t *testing.T) {
	root = t.TempDir()
	r := Release{Sequence: 2, Version: "saved"}
	if e := put(path("data", "ai.json"), bytes.NewBufferString("original")); e != nil {
		t.Fatal(e)
	}
	if e := backup(r); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(path("data", "ai.json"), []byte("partial"), 0600); e != nil {
		t.Fatal(e)
	}
	if e := recoverData(); e != nil {
		t.Fatal(e)
	}
	if e := recoverData(); e != nil {
		t.Fatal(e)
	}
	data, e := os.ReadFile(filepath.Join(root, "data", "ai.json"))
	restored, err := load("current.json")
	if e != nil || err != nil || string(data) != "original" || restored != r {
		t.Fatal("incomplete recovery")
	}
}
