package main

// The launcher updates itself. It asks the GitHub releases API for the latest
// launcher, compares the tag with the running build, downloads the new exe
// beside the current one, checks its SHA-256 against the digest in the API
// response, then hands over. Windows can rename a running exe but cannot
// overwrite it: the old file becomes `.old`, the new file takes its name, and
// the new process deletes `.old` on start.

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
	updateURL    = releasesAPI
	updateClient = &http.Client{Timeout: 20 * time.Second}
)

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

func launcherAsset(release releaseInfo) (releaseAsset, error) {
	for _, asset := range release.Assets {
		if asset.Name == launcherExe {
			if asset.URL == "" {
				return releaseAsset{}, errors.New("the launcher asset has no download URL")
			}
			if !strings.HasPrefix(asset.Digest, "sha256:") {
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
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	hash := sha256.New()
	_, copyErr := io.Copy(io.MultiWriter(file, hash), response.Body)
	closeErr := file.Close()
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

// selfUpdate returns true when a new launcher started and this process must
// exit. Any error leaves the current launcher running.
func selfUpdate(current string) (bool, error) {
	exe, err := os.Executable()
	if err != nil {
		return false, err
	}
	release, err := fetchRelease(updateClient, updateURL)
	if err != nil {
		return false, err
	}
	if !newerVersion(release.Tag, current) {
		return false, nil
	}
	asset, err := launcherAsset(release)
	if err != nil {
		return false, err
	}
	next := exe + ".new"
	if err := downloadVerified(updateClient, asset.URL, asset.Digest, next); err != nil {
		return false, err
	}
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
	command := exec.Command(exe)
	command.Env = append(os.Environ(), "DQC_UPDATED=1")
	command.Stdout = os.Stdout
	command.Stderr = os.Stderr
	if err := command.Start(); err != nil {
		_ = os.Rename(exe, next)
		_ = os.Rename(old, exe)
		return false, err
	}
	return true, nil
}

// cleanOld removes the previous launcher once the new process is running.
// Windows keeps the name locked only while the old process lives, so the new
// process retries for a few seconds instead of blocking its own start.
func cleanOld() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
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
