// SPDX-License-Identifier: Apache-2.0
// Linux integration harness only. Never included in the Windows executable.
package main

import (
	"fmt"
	"os"
	"os/exec"
	"syscall"
)

func location() (string, error)     { return os.Getenv("ENSAY_TEST_ROOT"), nil }
func confirm(string) bool           { return true }
func notify(s string)               { fmt.Fprintln(os.Stderr, s) }
func hide(c *exec.Cmd)              { c.Stderr = os.Stderr }
func shortcut() error               { return nil }
func vault(action, id string) error { return invalid }
func lock() (func(), error) {
	f, e := os.OpenFile(path("lock"), os.O_CREATE|os.O_RDWR, 0600)
	if e != nil {
		return nil, e
	}
	if e = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); e != nil {
		f.Close()
		return nil, e
	}
	return func() { f.Close() }, nil
}
