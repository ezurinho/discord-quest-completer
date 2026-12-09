package main

import (
	"encoding/json"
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
