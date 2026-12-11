package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func testRelease() *release {
	return &release{
		ID: "revision",
		Nodes: map[string]json.RawMessage{
			"alpha": json.RawMessage(`{"record":{"id":"alpha"}}`),
			"beta":  json.RawMessage(`{"record":{"id":"beta"}}`),
		},
		Edges: map[string]json.RawMessage{},
		Search: []searchEntry{
			{ID: "alpha", Name: "alpha church", Terms: []string{"a church"}},
			{ID: "beta", Name: "beta church", Terms: []string{"alpha"}},
		},
	}
}

func TestSearchRanking(t *testing.T) {
	got := testRelease().search("alpha")
	if len(got) != 2 || got[0].ID != "beta" || got[0].Rank != 1 || got[1].ID != "alpha" || got[1].Rank != 2 {
		t.Fatalf("unexpected ranking: %#v", got)
	}
	if got := testRelease().search(""); len(got) != 0 {
		t.Fatalf("empty search: %#v", got)
	}
}

func TestContentHTTP(t *testing.T) {
	h := handler(t.TempDir(), t.TempDir(), testRelease())
	get := httptest.NewRecorder()
	h.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/v1/revision/nodes/alpha", nil))
	if get.Code != http.StatusOK || !strings.Contains(get.Body.String(), `"alpha"`) {
		t.Fatalf("get: %d %q", get.Code, get.Body.String())
	}

	head := httptest.NewRecorder()
	h.ServeHTTP(head, httptest.NewRequest(http.MethodHead, "/api/v1/revision/nodes/alpha", nil))
	if head.Code != http.StatusOK || head.Body.Len() != 0 || head.Header().Get("ETag") != get.Header().Get("ETag") {
		t.Fatalf("head: %d %#v %q", head.Code, head.Header(), head.Body.String())
	}
	conditional := httptest.NewRequest(http.MethodGet, "/api/v1/revision/nodes/alpha", nil)
	conditional.Header.Set("If-None-Match", get.Header().Get("ETag"))
	notModified := httptest.NewRecorder()
	h.ServeHTTP(notModified, conditional)
	if notModified.Code != http.StatusNotModified || notModified.Body.Len() != 0 {
		t.Fatalf("conditional: %d %q", notModified.Code, notModified.Body.String())
	}
	for path, status := range map[string]int{
		"/api/v1/old/nodes/alpha":       http.StatusConflict,
		"/api/v1/revision/nodes/absent": http.StatusNotFound,
	} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != status || response.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s: %d %#v", path, response.Code, response.Header())
		}
	}

}

func TestSearchHTTP(t *testing.T) {
	h := handler(t.TempDir(), t.TempDir(), testRelease())
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/api/v1/revision/search", strings.NewReader(`{"query":"alpha"}`)))
	if response.Code != http.StatusOK || response.Header().Get("Cache-Control") != "no-store" || !strings.Contains(response.Body.String(), `"beta"`) {
		t.Fatalf("search: %d %#v %q", response.Code, response.Header(), response.Body.String())
	}

	bad := httptest.NewRecorder()
	h.ServeHTTP(bad, httptest.NewRequest(http.MethodPost, "/api/v1/revision/search", strings.NewReader(`{"query":"alpha"} {}`)))
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("malformed search: %d", bad.Code)
	}
	get := httptest.NewRecorder()
	h.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/v1/revision/search?q=alpha", nil))
	if get.Code != http.StatusMethodNotAllowed {
		t.Fatalf("search must not put terms in URLs: %d", get.Code)
	}
}

func TestReaderRoutes(t *testing.T) {
	readers := t.TempDir()
	if err := os.Mkdir(filepath.Join(readers, "wcf"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(readers, "wcf", "2.html"), []byte("chapter two"), 0644); err != nil {
		t.Fatal(err)
	}
	h := handler(t.TempDir(), readers, testRelease())
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/wcf/?chapter=2", nil))
	if response.Code != http.StatusOK || response.Body.String() != "chapter two" {
		t.Fatalf("chapter: %d %q", response.Code, response.Body.String())
	}
	for _, path := range []string{"/wcf/?chapter=0", "/wcf/?chapter=34", "/wcf/?chapter=../2", "/wcf/?chapter=2&chapter=1"} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusNotFound {
			t.Fatalf("%s: %d", path, response.Code)
		}
	}
}
