// SPDX-License-Identifier: Apache-2.0
// The same small supervisor installs a signed payload and manages its lifecycle.
package main

import (
	"archive/zip"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

var publicKey string
var root, launcher string

const maxSize = 700 << 20
const magic = "ENSAY01!"

var invalid = errors.New("Package rejected. Check the version, signature and complete download.")

type Release struct {
	Version  string `json:"version"`
	Notes    string `json:"notes"`
	Sequence int    `json:"sequence"`
	Prefix   int64  `json:"prefix"`
	Digest   string `json:"digest"`
}

func path(args ...string) string { return filepath.Join(append([]string{root}, args...)...) }
func version(r Release) string   { return path("versions", strconv.Itoa(r.Sequence)) }
func verify(f *os.File, current int) (Release, int64, error) {
	var r Release
	info, e := f.Stat()
	if e != nil || info.Size() < 80 || info.Size() > maxSize {
		return r, 0, invalid
	}
	var trailer [76]byte
	end := info.Size() - 76
	if _, e = f.ReadAt(trailer[:], end); e != nil || string(trailer[68:]) != magic {
		return r, 0, invalid
	}
	size := int64(binary.LittleEndian.Uint32(trailer[64:68]))
	if size <= 0 || size > 8192 || size >= end {
		return r, 0, invalid
	}
	msg := make([]byte, size)
	key, e := hex.DecodeString(publicKey)
	if e != nil || len(key) != ed25519.PublicKeySize {
		return r, 0, invalid
	}
	if _, e = f.ReadAt(msg, end-size); e != nil || !ed25519.Verify(key, msg, trailer[:64]) {
		return r, 0, invalid
	}
	if json.Unmarshal(msg, &r) != nil || r.Sequence <= current || r.Prefix < 1 || r.Prefix >= end-size || r.Version == "" {
		return r, 0, invalid
	}
	h := sha256.New()
	count, e := io.Copy(h, io.NewSectionReader(f, 0, end-size))
	if e != nil || count != end-size || hex.EncodeToString(h.Sum(nil)) != r.Digest {
		return r, 0, invalid
	}
	return r, end - size - r.Prefix, nil
}

func put(file string, src io.Reader) error {
	if e := os.MkdirAll(filepath.Dir(file), 0700); e != nil {
		return e
	}
	out, e := os.OpenFile(file, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0700)
	if e != nil {
		return e
	}
	_, e = io.Copy(out, src)
	return errors.Join(e, out.Close())
}
func unpack(f *os.File, r Release, length int64) error {
	tmp := path("install.partial")
	if e := os.RemoveAll(tmp); e != nil {
		return e
	}
	defer os.RemoveAll(tmp)
	z, e := zip.NewReader(io.NewSectionReader(f, r.Prefix, length), length)
	if e != nil || len(z.File) > 30000 {
		return invalid
	}
	var total uint64
	for _, file := range z.File {
		name := file.Name
		if !file.Mode().IsRegular() || !filepath.IsLocal(name) || strings.ContainsAny(name, ":\\") || strings.Contains(name, "..") || file.UncompressedSize64 > 500<<20 {
			return invalid
		}
		total += file.UncompressedSize64
		if total > 1800<<20 {
			return invalid
		}
		src, e := file.Open()
		if e != nil {
			return e
		}
		e = put(filepath.Join(tmp, filepath.FromSlash(name)), src)
		if e = errors.Join(e, src.Close()); e != nil {
			return e
		}
	}
	if e = os.MkdirAll(path("versions"), 0700); e != nil {
		return e
	}
	if e = os.RemoveAll(version(r)); e != nil {
		return e
	}
	return os.Rename(tmp, version(r))
}
func copyDir(from, to string) error {
	return filepath.WalkDir(from, func(name string, d os.DirEntry, e error) error {
		if e != nil {
			return e
		}
		rel, e := filepath.Rel(from, name)
		if e != nil {
			return e
		}
		output := filepath.Join(to, rel)
		if d.IsDir() {
			return os.MkdirAll(output, 0700)
		}
		if !d.Type().IsRegular() {
			return errors.New("Unexpected data file")
		}
		src, e := os.Open(name)
		if e != nil {
			return e
		}
		defer src.Close()
		return put(output, src)
	})
}
func load(name string) (Release, error) {
	var r Release
	b, e := os.ReadFile(path(name))
	if e != nil {
		return r, e
	}
	if json.Unmarshal(b, &r) != nil || r.Sequence < 1 {
		return r, invalid
	}
	return r, nil
}
func save(name string, r Release) error {
	b, e := json.Marshal(r)
	if e != nil {
		return e
	}
	tmp := path(name + ".part")
	if e = os.WriteFile(tmp, b, 0600); e != nil {
		return e
	}
	return os.Rename(tmp, path(name))
}
func backup(previous Release) error {
	if e := os.RemoveAll(path("backup")); e != nil {
		return e
	}
	if e := copyDir(path("data"), path("backup")); e != nil {
		return e
	}
	return save("restore.json", previous)
}
func recoverData() error {
	prev, e := load("restore.json")
	if os.IsNotExist(e) {
		return nil
	}
	if e != nil {
		return e
	}
	if e = os.RemoveAll(path("restoring")); e != nil {
		return e
	}
	if e = copyDir(path("backup"), path("restoring")); e != nil {
		return e
	}
	if e = os.RemoveAll(path("data")); e != nil {
		return e
	}
	if e = os.Rename(path("restoring"), path("data")); e != nil {
		return e
	}
	if e = save("current.json", prev); e != nil {
		return e
	}
	return os.Remove(path("restore.json"))
}
func run(r Release, trial bool) (int, error) {
	base := version(r)
	ready := path("ready")
	if e := os.Remove(ready); e != nil && !os.IsNotExist(e) {
		return -1, e
	}
	cmd := exec.Command(filepath.Join(base, "bin", "node.exe"), "apps/server/desktop.ts")
	cmd.Dir = filepath.Join(base, "app")
	cmd.Env = append(os.Environ(), "NODE_OPTIONS=", "NODE_PATH=", "ENSAY_PREVIEW_HOST=",
		"ENSAY_DATA="+path("data"), "ENSAY_MODEL_SOURCE="+filepath.Join(base, "weights"),
		"ENSAY_VAULT="+launcher, "ENSAY_DESKTOP="+launcher, "ENSAY_READY="+ready,
		"ENSAY_VERSION="+r.Version, "ENSAY_SEQUENCE="+strconv.Itoa(r.Sequence),
		"ENSAY_CHROMIUM="+filepath.Join(base, "chrome", "chrome.exe"))
	hide(cmd)
	if e := cmd.Start(); e != nil {
		return -1, e
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	timer := time.NewTimer(55 * time.Second)
	defer timer.Stop()
	tick := time.NewTicker(120 * time.Millisecond)
	defer tick.Stop()
	for {
		select {
		case <-done:
			return -1, errors.New("The app closed before startup completed")
		case <-timer.C:
			cmd.Process.Kill()
			<-done
			return -1, errors.New("Startup timed out")
		case <-tick.C:
			if _, e := os.Stat(ready); e != nil {
				continue
			}
			if trial {
				e := save("current.json", r)
				if e == nil {
					e = os.Remove(path("restore.json"))
				}
				if e != nil {
					cmd.Process.Kill()
					<-done
					return -1, e
				}
				os.Remove(path("incoming.exe"))
			}
			e := <-done
			if cmd.ProcessState.ExitCode() == 42 {
				return 42, nil
			}
			return 0, e
		}
	}
}
func apply(old Release) (Release, error) {
	f, e := os.Open(path("incoming.exe"))
	if e != nil {
		return Release{}, e
	}
	defer f.Close()
	r, length, e := verify(f, old.Sequence)
	if e != nil {
		return r, e
	}
	if e = unpack(f, r, length); e != nil {
		return r, e
	}
	return r, backup(old)
}
func supervise(current Release) error {
	trial := false
	for {
		code, e := run(current, trial)
		if trial && code < 0 {
			if err := recoverData(); err != nil {
				return err
			}
			current, e = load("current.json")
			if e != nil {
				return e
			}
			notify("Update failed. Your previous build and data were restored. Retry in Settings.")
			trial = false
			continue
		}
		if e != nil || code != 42 {
			return e
		}
		next, e := apply(current)
		if e != nil {
			notify("Installation failed. The previous version is still active. Check disk space and retry from Settings.")
			trial = false
			continue
		}
		current = next
		trial = true
	}
}
func entry() error {
	var e error
	root, e = location()
	if e != nil || !filepath.IsAbs(root) {
		return invalid
	}
	launcher = path("ENSAY.exe")
	if len(os.Args) == 2 && os.Args[1] == "--verify" {
		old, e := load("current.json")
		if e != nil {
			return invalid
		}
		file, e := os.Open(path("incoming.exe"))
		if e != nil {
			return invalid
		}
		defer file.Close()
		r, _, e := verify(file, old.Sequence)
		if e != nil {
			return e
		}
		return json.NewEncoder(os.Stdout).Encode(r)
	}
	if len(os.Args) == 4 && os.Args[1] == "--vault" {
		if os.Args[3] != "llama" && os.Args[3] != "openai" {
			return invalid
		}
		return vault(os.Args[2], os.Args[3])
	}
	if len(os.Args) != 1 {
		return invalid
	}
	if e = os.MkdirAll(root, 0700); e != nil {
		return e
	}
	unlock, e := lock()
	if e != nil {
		return e
	}
	defer unlock()
	if e = recoverData(); e != nil {
		return e
	}
	exe, e := os.Executable()
	if e != nil {
		return e
	}
	current, e := load("current.json")
	fresh := os.IsNotExist(e)
	if !fresh && e != nil {
		return e
	}
	if !strings.EqualFold(exe, launcher) {
		if !fresh {
			notify("ENSAY is installed. Choose Settings → Updates to review a new package.")
			return supervise(current)
		}
		if !confirm("Install ENSAY for this user? Allow 1.5 GB free. Includes Node, Chromium and an offline model. The app will open after verification and extraction.") {
			return nil
		}
		file, e := os.Open(exe)
		if e != nil {
			return e
		}
		defer file.Close()
		r, length, e := verify(file, 0)
		if e != nil {
			return e
		}
		if e = unpack(file, r, length); e != nil {
			return e
		}
		os.Remove(launcher)
		if e = put(launcher, io.NewSectionReader(file, 0, r.Prefix)); e != nil {
			return e
		}
		if e = shortcut(); e != nil {
			return e
		}
		if e = save("current.json", r); e != nil {
			return e
		}
		current = r
	} else if fresh {
		return invalid
	}
	return supervise(current)
}
func main() {
	if err := entry(); err != nil {
		if len(os.Args) == 1 {
			notify(fmt.Sprintf("ENSAY could not start. %v. Close other ENSAY windows, check disk space and try again.", err))
		}
		os.Exit(1)
	}
}
