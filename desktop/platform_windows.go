// SPDX-License-Identifier: Apache-2.0
package main

import (
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"
)

func location() (string, error) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return "", invalid
	}
	return filepath.Join(local, "Ensay"), nil
}
func wide(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }
func box(s string, flags uintptr) uintptr {
	msg := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	result, _, _ := msg.Call(0, uintptr(unsafe.Pointer(wide(s))), uintptr(unsafe.Pointer(wide("ENSAY"))), flags)
	return result
}
func confirm(s string) bool { return box(s, 0x24) == 6 }
func notify(s string)       { box(s, 0x40) }
func hide(c *exec.Cmd) {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x8000000}
}
func lock() (func(), error) {
	proc := syscall.NewLazyDLL("kernel32.dll").NewProc("CreateMutexW")
	h, _, err := proc.Call(0, 0, uintptr(unsafe.Pointer(wide("Local\\EnsayDesktop01"))))
	if h == 0 || err == syscall.ERROR_ALREADY_EXISTS {
		return nil, errors.New("ENSAY is already running or the session is unavailable")
	}
	return func() { syscall.CloseHandle(syscall.Handle(h)) }, nil
}
func shortcut() error {
	// No path interpolation in the script, no elevation or execution policy override.
	ps := filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
	cmd := exec.Command(ps, "-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference='Stop'
 $dir=[Environment]::GetFolderPath('Programs')
 $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $dir 'ENSAY.lnk'))
 $shortcut.TargetPath=$env:ENSAY_TARGET
 $shortcut.WorkingDirectory=Split-Path $env:ENSAY_TARGET
 $shortcut.Save()`)
	cmd.Env = append(os.Environ(), "ENSAY_TARGET="+launcher)
	hide(cmd)
	return cmd.Run()
}

type credential struct {
	Flags, Kind     uint32
	Target, Comment *uint16
	Written         syscall.Filetime
	Size            uint32
	Blob            *byte
	Persist, Count  uint32
	Attributes      uintptr
	Alias, User     *uint16
}

func vault(action, id string) error {
	dll := syscall.NewLazyDLL("advapi32.dll")
	name := wide("Ensay/embeddings/" + id)
	defer runtime.KeepAlive(name)
	switch action {
	case "put":
		secret, e := io.ReadAll(io.LimitReader(os.Stdin, 513))
		if e != nil || len(secret) < 4 || len(secret) > 512 {
			return invalid
		}
		defer clear(secret)
		value := credential{Kind: 1, Target: name, User: wide(id), Size: uint32(len(secret)), Blob: &secret[0], Persist: 2}
		ok, _, _ := dll.NewProc("CredWriteW").Call(uintptr(unsafe.Pointer(&value)), 0)
		runtime.KeepAlive(value)
		if ok == 0 {
			return invalid
		}
	case "get":
		var item *credential
		ok, _, err := dll.NewProc("CredReadW").Call(uintptr(unsafe.Pointer(name)), 1, 0, uintptr(unsafe.Pointer(&item)))
		if ok == 0 {
			if err == syscall.Errno(1168) {
				return nil
			}
			return invalid
		}
		defer dll.NewProc("CredFree").Call(uintptr(unsafe.Pointer(item)))
		if item.Size > 512 || item.Blob == nil {
			return invalid
		}
		_, e := os.Stdout.Write(unsafe.Slice(item.Blob, item.Size))
		return e
	case "remove":
		ok, _, err := dll.NewProc("CredDeleteW").Call(uintptr(unsafe.Pointer(name)), 1, 0)
		if ok == 0 && err != syscall.Errno(1168) {
			return invalid
		}
	default:
		return invalid
	}
	return nil
}
