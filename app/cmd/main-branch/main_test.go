package main

import (
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestListenerAddress(t *testing.T) {
	tests := []struct {
		name string
		host string
		port string
		want string
	}{
		{name: "default listener", port: "8080", want: ":8080"},
		{name: "explicit loopback", host: "127.0.0.1", port: "0", want: "127.0.0.1:0"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := listenerAddress(test.host, test.port); got != test.want {
				t.Fatalf("listenerAddress(%q, %q) = %q, want %q", test.host, test.port, got, test.want)
			}
		})
	}
}

func TestListenerBindsIPv4Loopback(t *testing.T) {
	listener, err := net.Listen("tcp", listenerAddress("127.0.0.1", "0"))
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()

	address, ok := listener.Addr().(*net.TCPAddr)
	if !ok || !address.IP.Equal(net.IPv4(127, 0, 0, 1)) {
		t.Fatalf("listener bound to %v, want 127.0.0.1", listener.Addr())
	}
}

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
	h := handler(t.TempDir(), t.TempDir(), testRelease(), nil, "")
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

func TestPrayerGlobeHTTP(t *testing.T) {
	data := testRelease()
	data.PrayerGlobe = json.RawMessage(`{"countries":[]}`)
	h := handler(t.TempDir(), t.TempDir(), data, map[string]bool{"https://main-branch.com": true}, "")
	request := httptest.NewRequest(http.MethodGet, "/api/v1/revision/prayer-globe", nil)
	request.Header.Set("Origin", "https://main-branch.com")
	response := httptest.NewRecorder()
	h.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Body.String() != `{"countries":[]}` ||
		response.Header().Get("Access-Control-Allow-Origin") != "https://main-branch.com" {
		t.Fatalf("globe: %d %#v %q", response.Code, response.Header(), response.Body.String())
	}
	stale := httptest.NewRecorder()
	h.ServeHTTP(stale, httptest.NewRequest(http.MethodGet, "/api/v1/old/prayer-globe", nil))
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale release: %d", stale.Code)
	}
}

func TestPrayerGlobePage(t *testing.T) {
	directory := t.TempDir()
	h := handler(t.TempDir(), t.TempDir(), testRelease(), nil, "https://main-branch.com")
	if err := mountPrayerGlobe(h, directory); err == nil {
		t.Fatal("missing briefing should prevent startup")
	}
	if err := os.WriteFile(filepath.Join(directory, "index.html"), []byte(`<body data-mode="prayer">Briefing</body>`), 0644); err != nil {
		t.Fatal(err)
	}
	if err := mountPrayerGlobe(h, directory); err != nil {
		t.Fatal(err)
	}
	tags := make(map[string]string)
	for _, mode := range []string{"prayer", "overview"} {
		for _, method := range []string{http.MethodGet, http.MethodHead} {
			result := httptest.NewRecorder()
			h.ServeHTTP(result, httptest.NewRequest(method, "/prayer-globe/?mode="+mode, nil))
			want := `<body data-mode="` + mode + `">Briefing</body>`
			if method == http.MethodHead {
				want = ""
			}
			if result.Code != http.StatusOK || result.Body.String() != want ||
				result.Header().Get("Content-Type") != "text/html; charset=utf-8" ||
				result.Header().Get("Referrer-Policy") != "no-referrer" || result.Header().Get("ETag") == "" {
				t.Fatalf("%s %s: %d %#v %q", method, mode, result.Code, result.Header(), result.Body.String())
			}
			if method == http.MethodGet {
				tags[mode] = result.Header().Get("ETag")
			} else if result.Header().Get("ETag") != tags[mode] {
				t.Fatalf("HEAD and GET differ for %s", mode)
			}
		}
	}
	for mode, status := range map[string]int{"overview": http.StatusNotModified, "prayer": http.StatusOK} {
		result := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodGet, "/prayer-globe/?mode="+mode, nil)
		request.Header.Set("If-None-Match", tags["overview"])
		h.ServeHTTP(result, request)
		if result.Code != status || result.Header().Get("ETag") != tags[mode] ||
			(status == http.StatusNotModified && result.Body.Len() != 0) {
			t.Fatalf("revalidate %s: %d %#v", mode, result.Code, result.Header())
		}
	}
	for _, route := range []string{"/prayer-globe", "/prayer-globe/index.html"} {
		result := httptest.NewRecorder()
		h.ServeHTTP(result, httptest.NewRequest(http.MethodGet, route+"?mode=overview", nil))
		if result.Code != http.StatusMovedPermanently || result.Header().Get("Location") != "/prayer-globe/?mode=overview" {
			t.Fatalf("%s: %d %#v", route, result.Code, result.Header())
		}
	}
	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{http.MethodGet, "/prayer-globe/content-config.js", http.StatusNotFound},
		{http.MethodGet, "/prayer-globe/briefings/", http.StatusNotFound},
		{http.MethodPost, "/prayer-globe/", http.StatusMethodNotAllowed},
	} {
		result := httptest.NewRecorder()
		h.ServeHTTP(result, httptest.NewRequest(tc.method, tc.path, nil))
		if result.Code != tc.status {
			t.Fatalf("%s %s: %d, want %d", tc.method, tc.path, result.Code, tc.status)
		}
	}
}

func TestSearchHTTP(t *testing.T) {
	h := handler(t.TempDir(), t.TempDir(), testRelease(), nil, "")
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/api/v1/revision/search", strings.NewReader(`{"query":"alpha"}`)))
	if response.Code != http.StatusOK || response.Header().Get("Cache-Control") != "private, max-age=300" || !strings.Contains(response.Body.String(), `"beta"`) {
		t.Fatalf("search: %d %#v %q", response.Code, response.Header(), response.Body.String())
	}

	bad := httptest.NewRecorder()
	h.ServeHTTP(bad, httptest.NewRequest(http.MethodPost, "/api/v1/revision/search", strings.NewReader(`{"query":"alpha"} {}`)))
	if bad.Code != http.StatusBadRequest || bad.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("malformed search: %d %#v", bad.Code, bad.Header())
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
	h := handler(t.TempDir(), readers, testRelease(), nil, "https://main-branch.com")
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/revision/readers/wcf/2", nil))
	if response.Code != http.StatusOK || response.Body.String() != "chapter two" {
		t.Fatalf("chapter: %d %q", response.Code, response.Body.String())
	}
	direct := httptest.NewRecorder()
	h.ServeHTTP(direct, httptest.NewRequest(http.MethodGet, "/wcf/?chapter=2", nil))
	if direct.Code != http.StatusOK || direct.Body.String() != "chapter two" || direct.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
		t.Fatalf("direct reader: %d %#v %q", direct.Code, direct.Header(), direct.Body.String())
	}
	for _, path := range []string{"/api/v1/revision/readers/wcf/0", "/api/v1/revision/readers/wcf/34", "/api/v1/revision/readers/wcf/02", "/api/v1/revision/readers/unknown/2", "/api/v1/old/readers/wcf/2"} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		want := http.StatusNotFound
		if strings.Contains(path, "/old/") {
			want = http.StatusConflict
		}
		if response.Code != want {
			t.Fatalf("%s: %d", path, response.Code)
		}
	}
}

func TestContentServiceNavigation(t *testing.T) {
	h := handler(t.TempDir(), t.TempDir(), testRelease(), nil, "https://main-branch.com")
	for _, path := range []string{"/", "/westminster-standards/?ref=wcf"} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusTemporaryRedirect || response.Header().Get("Location") != "https://main-branch.com"+path {
			t.Fatalf("%s: got %d, location %q", path, response.Code, response.Header().Get("Location"))
		}
	}
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/church-history/", nil))
	if response.Code != http.StatusNotFound {
		t.Fatalf("frontend route: got %d, want 404", response.Code)
	}
}

func TestPublicSiteRoutes(t *testing.T) {
	site := t.TempDir()
	for name, content := range map[string]string{
		"index.html":                "<h1>Main Branch</h1>",
		"church-history/index.html": "<h1>Church History</h1>",
		"assets/marks/leaf.svg":     `<svg xmlns="http://www.w3.org/2000/svg"/>`,
		"assets/.private.txt":       "not public",
		"CNAME":                     "main-branch.com",
	} {
		file := filepath.Join(site, name)
		if err := os.MkdirAll(filepath.Dir(file), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(content), 0644); err != nil {
			t.Fatal(err)
		}
	}
	h := handler(site, t.TempDir(), testRelease(), nil, "")
	for _, tt := range []struct {
		method, path, body, location string
		status                       int
	}{
		{"GET", "/", "<h1>Main Branch</h1>", "", 200},
		{"GET", "/church-history/?view=other", "<h1>Church History</h1>", "", 200},
		{"GET", "/wcf?chapter=2", "", "/wcf/?chapter=2", 301},
		{"HEAD", "/assets/marks/leaf.svg", "", "", 200},
		{"POST", "/church-history/", "", "", 405},
		{"GET", "/assets/marks/", "", "", 404},
		{"GET", "/assets/.private.txt", "", "", 404},
		{"GET", "/CNAME", "", "", 404},
	} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(tt.method, tt.path, nil))
		if response.Code != tt.status || response.Header().Get("Location") != tt.location ||
			(tt.status == 200 && response.Body.String() != tt.body) {
			t.Fatalf("%s %s: %d %#v %q", tt.method, tt.path, response.Code, response.Header(), response.Body.String())
		}
		if (tt.status == 200 && response.Header().Get("Cache-Control") != "no-cache") ||
			response.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Fatalf("%s %s: missing site headers: %#v", tt.method, tt.path, response.Header())
		}
	}
}

func TestCORS(t *testing.T) {
	h := handler(t.TempDir(), t.TempDir(), testRelease(), map[string]bool{"https://main-branch.com": true}, "")
	for _, origin := range []string{"https://main-branch.com", "https://other.example"} {
		for _, method := range []string{http.MethodGet, http.MethodOptions} {
			req := httptest.NewRequest(method, "/api/v1/revision/nodes/alpha", nil)
			req.Header.Set("Origin", origin)
			if method == http.MethodOptions {
				req.Header.Set("Access-Control-Request-Method", "POST")
				req.Header.Set("Access-Control-Request-Headers", "content-type")
			}
			res := httptest.NewRecorder()
			h.ServeHTTP(res, req)
			if origin == "https://main-branch.com" {
				if res.Header().Get("Access-Control-Allow-Origin") != origin || (method == http.MethodOptions && res.Code != http.StatusNoContent) {
					t.Fatalf("%s %s: %d %#v", method, origin, res.Code, res.Header())
				}
			} else if res.Code != http.StatusForbidden || res.Header().Get("Access-Control-Allow-Origin") != "" {
				t.Fatalf("%s %s: %d %#v", method, origin, res.Code, res.Header())
			}
		}
	}
}
