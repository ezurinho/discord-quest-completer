package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func writeTestFile(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o755); err != nil {
		t.Fatal(err)
	}
}

func readTestFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func sha256Digest(text string) string {
	sum := sha256.Sum256([]byte(text))
	return "sha256:" + hex.EncodeToString(sum[:])
}

type fakeProcess struct {
	wait func() error
}

func (f fakeProcess) Wait() error {
	if f.wait == nil {
		return nil
	}
	return f.wait()
}

func releaseServer(t *testing.T, tag, assetBody, digest string, withAsset bool) (*httptest.Server, *int) {
	t.Helper()
	downloads := 0
	var server *httptest.Server
	server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/release":
			release := releaseInfo{Tag: tag}
			if withAsset {
				release.Assets = []releaseAsset{{Name: launcherExe, URL: server.URL + "/asset", Digest: digest}}
			}
			if err := json.NewEncoder(w).Encode(release); err != nil {
				t.Errorf("encode release: %v", err)
			}
		case "/asset":
			downloads++
			_, _ = w.Write([]byte(assetBody))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(server.Close)
	return server, &downloads
}

func TestValidDigest(t *testing.T) {
	good := "sha256:" + strings.Repeat("a", 64)
	if !validDigest(good) {
		t.Fatal("a 64 hex sha256 digest was rejected")
	}
	for _, bad := range []string{
		"",
		"sha256:",
		"sha256:abc",
		"md5:" + strings.Repeat("a", 32),
		"sha256:" + strings.Repeat("z", 64),
		"sha256:" + strings.Repeat("a", 63),
	} {
		if validDigest(bad) {
			t.Fatalf("validDigest(%q) accepted a bad digest", bad)
		}
	}
}

func TestPrepareUpdateSkipsCurrentAndOlder(t *testing.T) {
	for _, tag := range []string{"v4.32.0", "v4.31.9", "not-a-version"} {
		server, downloads := releaseServer(t, tag, "new", "sha256:"+strings.Repeat("a", 64), true)
		exe := filepath.Join(t.TempDir(), "launcher.exe")
		writeTestFile(t, exe, "old")
		next, err := prepareUpdate(server.Client(), server.URL+"/release", "4.32.0", exe)
		if err != nil {
			t.Fatalf("tag %q: %v", tag, err)
		}
		if next != "" {
			t.Fatalf("tag %q: got next %q, want no update", tag, next)
		}
		if *downloads != 0 {
			t.Fatalf("tag %q: downloaded %d times", tag, *downloads)
		}
		if _, err := os.Stat(exe + ".new"); !os.IsNotExist(err) {
			t.Fatalf("tag %q: left a .new file", tag)
		}
	}
}

func TestPrepareUpdateDownloadsVerified(t *testing.T) {
	body := "new launcher bytes"
	server, downloads := releaseServer(t, "v4.32.1", body, sha256Digest(body), true)
	exe := filepath.Join(t.TempDir(), "launcher.exe")
	writeTestFile(t, exe, "old")
	next, err := prepareUpdate(server.Client(), server.URL+"/release", "4.32.0", exe)
	if err != nil {
		t.Fatal(err)
	}
	if next != exe+".new" {
		t.Fatalf("next = %q, want %q", next, exe+".new")
	}
	if *downloads != 1 {
		t.Fatalf("downloads = %d, want 1", *downloads)
	}
	if got := readTestFile(t, next); got != body {
		t.Fatalf("next content = %q, want %q", got, body)
	}
	if got := readTestFile(t, exe); got != "old" {
		t.Fatalf("current exe changed: %q", got)
	}
}

func TestPrepareUpdateRejectsMissingOrBadDigest(t *testing.T) {
	body := "new launcher bytes"
	cases := []struct {
		name      string
		digest    string
		withAsset bool
	}{
		{"missing asset", "", false},
		{"missing digest", "", true},
		{"malformed digest", "sha256:abc", true},
		{"wrong digest", sha256Digest("other bytes"), true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			server, _ := releaseServer(t, "v4.32.1", body, tc.digest, tc.withAsset)
			exe := filepath.Join(t.TempDir(), "launcher.exe")
			writeTestFile(t, exe, "old")
			next, err := prepareUpdate(server.Client(), server.URL+"/release", "4.32.0", exe)
			if err == nil {
				t.Fatalf("prepareUpdate accepted %s", tc.name)
			}
			if next != "" {
				t.Fatalf("next = %q, want empty", next)
			}
			if _, err := os.Stat(exe + ".new"); !os.IsNotExist(err) {
				t.Fatalf("%s left a .new file", tc.name)
			}
		})
	}
}

func TestFetchReleaseRejectsHTTPError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "no", http.StatusInternalServerError)
	}))
	defer server.Close()
	if _, err := fetchRelease(server.Client(), server.URL); err == nil {
		t.Fatal("an HTTP 500 release check was accepted")
	}
}

func TestDownloadVerifiedRejectsOversize(t *testing.T) {
	oldMax := maxLauncherBytes
	maxLauncherBytes = 8
	defer func() { maxLauncherBytes = oldMax }()
	body := "0123456789abcdef"
	cases := []struct {
		name    string
		handler http.HandlerFunc
	}{
		{"content length", func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte(body))
		}},
		{"streamed", func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte(body[:8]))
			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
			_, _ = w.Write([]byte(body[8:]))
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(tc.handler)
			defer server.Close()
			path := filepath.Join(t.TempDir(), "launcher.exe")
			if err := downloadVerified(server.Client(), server.URL, sha256Digest(body), path); err == nil {
				t.Fatalf("%s: an oversized download was accepted", tc.name)
			}
			if _, err := os.Stat(path); !os.IsNotExist(err) {
				t.Fatalf("%s: a rejected download was left on disk", tc.name)
			}
		})
	}
}

func TestInstallUpdateSwapsAndStarts(t *testing.T) {
	oldStart := startProcess
	defer func() { startProcess = oldStart }()
	dir := t.TempDir()
	exe := filepath.Join(dir, "launcher.exe")
	next := exe + ".new"
	writeTestFile(t, exe, "old")
	writeTestFile(t, next, "new")
	var startedExe string
	var startedEnv []string
	startProcess = func(path string, env []string) (process, error) {
		startedExe = path
		startedEnv = env
		return fakeProcess{wait: func() error { return nil }}, nil
	}
	done, err := installUpdate(exe, next)
	if err != nil {
		t.Fatal(err)
	}
	if !done {
		t.Fatal("installUpdate returned false after a clean start")
	}
	if startedExe != exe {
		t.Fatalf("started %q, want %q", startedExe, exe)
	}
	if len(startedEnv) != 1 || startedEnv[0] != "DQC_UPDATED=1" {
		t.Fatalf("env = %v, want DQC_UPDATED=1", startedEnv)
	}
	if got := readTestFile(t, exe); got != "new" {
		t.Fatalf("exe = %q, want new", got)
	}
	if got := readTestFile(t, exe+".old"); got != "old" {
		t.Fatalf("old = %q, want old", got)
	}
	if _, err := os.Stat(next); !os.IsNotExist(err) {
		t.Fatal(".new was left behind")
	}
}

func TestInstallUpdateRollsBackWhenStartFails(t *testing.T) {
	oldStart := startProcess
	defer func() { startProcess = oldStart }()
	dir := t.TempDir()
	exe := filepath.Join(dir, "launcher.exe")
	next := exe + ".new"
	writeTestFile(t, exe, "old")
	writeTestFile(t, next, "new")
	startProcess = func(path string, env []string) (process, error) {
		return nil, errors.New("cannot start")
	}
	done, err := installUpdate(exe, next)
	if err == nil {
		t.Fatal("a failed start was reported as success")
	}
	if done {
		t.Fatal("installUpdate returned true after a failed start")
	}
	if got := readTestFile(t, exe); got != "old" {
		t.Fatalf("exe = %q, want old", got)
	}
	if _, err := os.Stat(exe + ".old"); !os.IsNotExist(err) {
		t.Fatal(".old was left behind")
	}
	if _, err := os.Stat(next); !os.IsNotExist(err) {
		t.Fatal(".new was left behind")
	}
}

func TestInstallUpdateRollsBackWhenNewExeFails(t *testing.T) {
	oldStart := startProcess
	defer func() { startProcess = oldStart }()
	dir := t.TempDir()
	exe := filepath.Join(dir, "launcher.exe")
	next := exe + ".new"
	writeTestFile(t, exe, "old")
	writeTestFile(t, next, "new")
	calls := 0
	startProcess = func(path string, env []string) (process, error) {
		calls++
		if calls == 1 {
			return fakeProcess{wait: func() error { return errors.New("exit status 1") }}, nil
		}
		return fakeProcess{wait: func() error { return nil }}, nil
	}
	done, err := installUpdate(exe, next)
	if err == nil || !strings.Contains(err.Error(), "restored the old launcher") {
		t.Fatalf("err = %v, want a rollback message", err)
	}
	if done {
		t.Fatal("installUpdate returned true after a failed new exe")
	}
	if calls != 2 {
		t.Fatalf("start calls = %d, want 2", calls)
	}
	if got := readTestFile(t, exe); got != "old" {
		t.Fatalf("exe = %q, want old", got)
	}
	if _, err := os.Stat(exe + ".old"); !os.IsNotExist(err) {
		t.Fatal(".old was left behind")
	}
	if _, err := os.Stat(next); !os.IsNotExist(err) {
		t.Fatal(".new was left behind")
	}
}

func TestInstallUpdateKeepsNewWhenHealthy(t *testing.T) {
	oldStart := startProcess
	oldWindow := updateHealthWindow
	defer func() {
		startProcess = oldStart
		updateHealthWindow = oldWindow
	}()
	updateHealthWindow = 20 * time.Millisecond
	dir := t.TempDir()
	exe := filepath.Join(dir, "launcher.exe")
	next := exe + ".new"
	writeTestFile(t, exe, "old")
	writeTestFile(t, next, "new")
	stop := make(chan struct{})
	defer close(stop)
	startProcess = func(path string, env []string) (process, error) {
		return fakeProcess{wait: func() error {
			<-stop
			return nil
		}}, nil
	}
	done, err := installUpdate(exe, next)
	if err != nil {
		t.Fatal(err)
	}
	if !done {
		t.Fatal("installUpdate returned false for a healthy new process")
	}
	if got := readTestFile(t, exe); got != "new" {
		t.Fatalf("exe = %q, want new", got)
	}
	if got := readTestFile(t, exe+".old"); got != "old" {
		t.Fatalf("old = %q, want old", got)
	}
}

func TestRemoveOldDeletesBackup(t *testing.T) {
	dir := t.TempDir()
	exe := filepath.Join(dir, "launcher.exe")
	old := exe + ".old"
	writeTestFile(t, old, "old")
	removeOld(exe)
	deadline := time.Now().Add(2 * time.Second)
	for {
		if _, err := os.Stat(old); os.IsNotExist(err) {
			return
		}
		if time.Now().After(deadline) {
			t.Fatal("removeOld did not delete the backup")
		}
		time.Sleep(10 * time.Millisecond)
	}
}
