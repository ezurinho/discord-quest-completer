package main

// The launcher updates itself. It asks the GitHub releases API for the latest
// launcher, compares the tag with the running build, downloads the new exe
// beside the current one, checks its SHA-256 against the digest in the API
// response, then hands over. Windows can rename a running exe but cannot
// overwrite it: the old file becomes `.old`, the new file takes its name, and
// the new process deletes `.old` on start. If the new process fails to start
// or exits with an error right away, the old file goes back and runs again.

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	releasesAPI = "https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest"
	launcherExe = "Discord-Quest-Completer-Launcher.exe"
)

var (
	updateURL          = releasesAPI
	updateClient       = &http.Client{Timeout: 20 * time.Second}
	maxLauncherBytes   = int64(64 << 20)
	updateHealthWindow = 2 * time.Second
	startProcess       = startLauncher
)

type process interface {
	Wait() error
}

type releaseAsset struct {
	Name   string `json:"name"`
	URL    string `json:"browser_download_url"`
	Digest string `json:"digest"`
}

type releaseInfo struct {
	Tag    string         `json:"tag_name"`
	Assets []releaseAsset `json:"assets"`
}

func parseVersion(text string) ([3]int, bool) {
	var out [3]int
	text = strings.TrimPrefix(strings.TrimSpace(text), "v")
	parts := strings.Split(text, ".")
	if len(parts) != 3 {
		return out, false
	}
	for i, part := range parts {
		value, err := strconv.Atoi(part)
		if err != nil || value < 0 {
			return out, false
		}
		out[i] = value
	}
	return out, true
}

func newerVersion(latest, current string) bool {
	next, ok := parseVersion(latest)
	if !ok {
		return false
	}
	now, ok := parseVersion(current)
	if !ok {
		return false
	}
	for i := range next {
		if next[i] != now[i] {
			return next[i] > now[i]
		}
	}
	return false
}

func validDigest(digest string) bool {
	if !strings.HasPrefix(digest, "sha256:") {
		return false
	}
	hexPart := strings.TrimPrefix(digest, "sha256:")
	if len(hexPart) != 64 {
		return false
	}
	_, err := hex.DecodeString(hexPart)
	return err == nil
}

func launcherAsset(release releaseInfo) (releaseAsset, error) {
	for _, asset := range release.Assets {
		if asset.Name == launcherExe {
			if asset.URL == "" {
				return releaseAsset{}, errors.New("the launcher asset has no download URL")
			}
			if !validDigest(asset.Digest) {
				return releaseAsset{}, errors.New("the launcher asset has no sha256 digest")
			}
			return asset, nil
		}
	}
	return releaseAsset{}, errors.New("the release has no launcher asset")
}

func fetchRelease(client *http.Client, url string) (releaseInfo, error) {
	request, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return releaseInfo{}, err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	request.Header.Set("User-Agent", "discord-quest-completer-launcher")
	response, err := client.Do(request)
	if err != nil {
		return releaseInfo{}, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return releaseInfo{}, fmt.Errorf("release check returned HTTP %d", response.StatusCode)
	}
	var release releaseInfo
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&release); err != nil {
		return releaseInfo{}, err
	}
	return release, nil
}

func downloadVerified(client *http.Client, url, expected, path string) error {
	response, err := client.Get(url)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("download returned HTTP %d", response.StatusCode)
	}
	if response.ContentLength > maxLauncherBytes {
		return errors.New("the launcher download is too large")
	}
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	hash := sha256.New()
	written, copyErr := io.Copy(io.MultiWriter(file, hash), io.LimitReader(response.Body, maxLauncherBytes+1))
	closeErr := file.Close()
	if copyErr == nil && written > maxLauncherBytes {
		copyErr = errors.New("the launcher download is too large")
	}
	if copyErr != nil {
		os.Remove(path)
		return copyErr
	}
	if closeErr != nil {
		os.Remove(path)
		return closeErr
	}
	got := hex.EncodeToString(hash.Sum(nil))
	want := strings.TrimPrefix(expected, "sha256:")
	if !strings.EqualFold(got, want) {
		os.Remove(path)
		return errors.New("the downloaded launcher does not match its sha256 digest")
	}
	return nil
}

// prepareUpdate checks the release and downloads a verified launcher next to
// exe. It returns an empty path when the running build is current.
func prepareUpdate(client *http.Client, url, current, exe string) (string, error) {
	release, err := fetchRelease(client, url)
	if err != nil {
		return "", err
	}
	if !newerVersion(release.Tag, current) {
		return "", nil
	}
	asset, err := launcherAsset(release)
	if err != nil {
		return "", err
	}
	next := exe + ".new"
	if err := downloadVerified(client, asset.URL, asset.Digest, next); err != nil {
		return "", err
	}
	return next, nil
}

func startLauncher(exe string, env []string) (process, error) {
	command := exec.Command(exe)
	command.Env = append(os.Environ(), env...)
	command.Stdout = os.Stdout
	command.Stderr = os.Stderr
	if err := command.Start(); err != nil {
		return nil, err
	}
	return command, nil
}

// installUpdate swaps the verified file into place and starts it. A failed
// start or an early non-zero exit puts the old file back and starts it again.
func installUpdate(exe, next string) (bool, error) {
	old := exe + ".old"
	_ = os.Remove(old)
	if err := os.Rename(exe, old); err != nil {
		os.Remove(next)
		return false, err
	}
	if err := os.Rename(next, exe); err != nil {
		_ = os.Rename(old, exe)
		os.Remove(next)
		return false, err
	}
	proc, err := startProcess(exe, []string{"DQC_UPDATED=1"})
	if err != nil {
		restoreErr := restoreOld(exe, old)
		if restoreErr != nil {
			return false, fmt.Errorf("start the new launcher: %v; restore the old launcher: %v", err, restoreErr)
		}
		return false, fmt.Errorf("start the new launcher: %w", err)
	}
	done := make(chan error, 1)
	go func() { done <- proc.Wait() }()
	select {
	case waitErr := <-done:
		if waitErr == nil {
			return true, nil
		}
		if restoreErr := restoreOld(exe, old); restoreErr != nil {
			return false, fmt.Errorf("the new launcher exited: %v; restore the old launcher: %v", waitErr, restoreErr)
		}
		if _, startErr := startProcess(exe, []string{"DQC_UPDATED=1"}); startErr != nil {
			return false, fmt.Errorf("the new launcher exited: %v; the old launcher was restored but did not start: %v", waitErr, startErr)
		}
		return false, fmt.Errorf("the new launcher exited: %v; restored the old launcher", waitErr)
	case <-time.After(updateHealthWindow):
		return true, nil
	}
}

func restoreOld(exe, old string) error {
	_ = os.Remove(exe)
	return os.Rename(old, exe)
}

// selfUpdate returns true when a new launcher started and this process must
// exit. Any error leaves the current launcher running.
func selfUpdate(current string) (bool, error) {
	exe, err := os.Executable()
	if err != nil {
		return false, err
	}
	next, err := prepareUpdate(updateClient, updateURL, current, exe)
	if err != nil || next == "" {
		return false, err
	}
	return installUpdate(exe, next)
}

// cleanOld removes the previous launcher once the new process is running.
// Windows keeps the name locked only while the old process lives, so the new
// process retries for a few seconds instead of blocking its own start.
func cleanOld() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	removeOld(exe)
}

func removeOld(exe string) {
	old := filepath.Clean(exe + ".old")
	go func() {
		for attempt := 0; attempt < 20; attempt++ {
			err := os.Remove(old)
			if err == nil || os.IsNotExist(err) {
				return
			}
			time.Sleep(250 * time.Millisecond)
		}
	}()
}
