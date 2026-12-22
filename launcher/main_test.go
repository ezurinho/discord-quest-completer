package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// TestTheMessageDoesNotClaimACopyThatFailed runs the launcher on a machine
// where the clipboard is not available. The dialog must say so, because the
// status report already says clipboard=false.
func TestStatusFileCreatesItsFolder(t *testing.T) {
	if os.Getenv("DQC_STATUS_HELPER") == "1" {
		os.Args = []string{"launcher", "--no-open", "--status-file",
			os.Getenv("DQC_STATUS_FILE")}
		main()
		return
	}
	local := t.TempDir()
	status := filepath.Join(local, "logs", "status.json")
	cmd := exec.Command(os.Args[0], "-test.run=^TestStatusFileCreatesItsFolder$")
	cmd.Env = append(os.Environ(),
		"DQC_STATUS_HELPER=1",
		"DQC_STATUS_FILE="+status,
		"LOCALAPPDATA="+local,
	)
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("launcher failed with a new status folder: %v\n%s", err, output)
	}
	if _, err := os.Stat(status); err != nil {
		t.Fatalf("launcher did not write the status file: %v", err)
	}
}

func TestVersionComparison(t *testing.T) {
	cases := []struct {
		latest  string
		current string
		want    bool
	}{
		{"v4.3.50", "4.3.49", true},
		{"v4.3.49", "4.3.49", false},
		{"v4.3.48", "4.3.49", false},
		{"v4.4.0", "4.3.99", true},
		{"v5.0.0", "4.99.99", true},
		{"nope", "4.3.49", false},
	}
	for _, tc := range cases {
		if got := newerVersion(tc.latest, tc.current); got != tc.want {
			t.Fatalf("newerVersion(%q, %q) = %v, want %v", tc.latest, tc.current, got, tc.want)
		}
	}
}

func TestLauncherAssetNeedsARealDigest(t *testing.T) {
	_, err := launcherAsset(releaseInfo{Assets: []releaseAsset{{Name: launcherExe, URL: "https://example.test/x"}}})
	if err == nil {
		t.Fatal("an asset without a digest was accepted")
	}
	asset, err := launcherAsset(releaseInfo{Assets: []releaseAsset{{
		Name: launcherExe, URL: "https://example.test/x", Digest: "sha256:" + strings.Repeat("a", 64),
	}}})
	if err != nil || asset.Name != launcherExe {
		t.Fatalf("launcher asset not found: %v", err)
	}
}

func TestDownloadVerifiedChecksTheDigest(t *testing.T) {
	data := []byte("new launcher")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write(data)
	}))
	defer server.Close()
	sum := sha256.Sum256(data)
	digest := "sha256:" + hex.EncodeToString(sum[:])

	good := filepath.Join(t.TempDir(), "launcher.exe")
	if err := downloadVerified(server.Client(), server.URL, digest, good); err != nil {
		t.Fatalf("valid download failed: %v", err)
	}
	if got, _ := os.ReadFile(good); string(got) != string(data) {
		t.Fatal("the downloaded file changed")
	}

	bad := filepath.Join(t.TempDir(), "launcher.exe")
	if err := downloadVerified(server.Client(), server.URL, "sha256:00", bad); err == nil {
		t.Fatal("a bad digest was accepted")
	}
	if _, err := os.Stat(bad); !os.IsNotExist(err) {
		t.Fatal("a rejected download was left on disk")
	}
}

func TestTheMessageDoesNotClaimACopyThatFailed(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the Windows build opens real dialogs")
	}
	if os.Getenv("DQC_LAUNCHER_HELPER") == "1" {
		os.Args = []string{"launcher", "--status-file",
			os.Getenv("DQC_STATUS_FILE")}
		main()
		return
	}
	local := t.TempDir()
	status := filepath.Join(local, "status.json")
	cmd := exec.Command(os.Args[0], "-test.run=^TestTheMessageDoesNotClaimACopyThatFailed$")
	cmd.Env = append(os.Environ(),
		"DQC_LAUNCHER_HELPER=1",
		"DQC_STATUS_FILE="+status,
		"LOCALAPPDATA="+local,
	)
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("launcher failed: %v\n%s", err, output)
	}
	data, err := os.ReadFile(status)
	if err != nil {
		t.Fatalf("launcher did not write the status file: %v", err)
	}
	var report struct {
		Clipboard bool `json:"clipboard"`
	}
	if err := json.Unmarshal(data, &report); err != nil {
		t.Fatalf("bad status file: %v", err)
	}
	if report.Clipboard {
		t.Fatal("this test needs a failed clipboard, got clipboard=true")
	}
	if strings.Contains(string(output), "The script was copied to the clipboard.") {
		t.Fatalf("the message claims a copy that failed:\n%s", output)
	}
	if strings.Contains(string(output), "keeps the script on the clipboard") {
		t.Fatalf("the confirmation claims the script is on the clipboard:\n%s", output)
	}
}
