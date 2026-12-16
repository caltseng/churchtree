package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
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
	h := handler(testRelease(), nil)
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
	const fixture = `{"countries":[]}`
	var err error
	data.PrayerGlobe, err = prepareGlobeContent([]byte(fixture))
	if err != nil {
		t.Fatal(err)
	}
	h := handler(data, map[string]bool{"https://main-branch.com": true})
	request := httptest.NewRequest(http.MethodGet, "/api/v1/revision/prayer-globe", nil)
	request.Header.Set("Origin", "https://main-branch.com")
	response := httptest.NewRecorder()
	h.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Body.String() != fixture ||
		response.Header().Get("Content-Encoding") != "" ||
		response.Header().Get("Access-Control-Allow-Origin") != "https://main-branch.com" {
		t.Fatalf("globe: %d %#v %q", response.Code, response.Header(), response.Body.String())
	}
	encodedRequest := func(method, encodings, etag string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, request.URL.Path, nil)
		req.Header.Set("Accept-Encoding", encodings)
		req.Header.Set("If-None-Match", etag)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}
	encoded := encodedRequest(http.MethodGet, "br, GZIP;q=0.8", "")
	if encoded.Code != http.StatusOK || encoded.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("gzip GET: %d %#v", encoded.Code, encoded.Header())
	}
	reader, err := gzip.NewReader(encoded.Body)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()
	if decoded, err := io.ReadAll(reader); err != nil || string(decoded) != fixture {
		t.Fatalf("decoded globe: %q, %v", decoded, err)
	}
	gzipETag := encoded.Header().Get("ETag")
	identityETag := response.Header().Get("ETag")
	if gzipETag == "" || gzipETag == identityETag {
		t.Fatal("globe representations must have distinct ETags")
	}
	head := encodedRequest(http.MethodHead, "gzip", "")
	if head.Code != http.StatusOK || head.Body.Len() != 0 ||
		head.Header().Get("Content-Encoding") != "gzip" || head.Header().Get("ETag") != gzipETag ||
		head.Header().Get("Content-Length") != strconv.Itoa(len(data.PrayerGlobe.gzip)) ||
		!strings.Contains(strings.Join(head.Header().Values("Vary"), ","), "Accept-Encoding") {
		t.Fatalf("gzip HEAD: %d %#v (%d bytes)", head.Code, head.Header(), head.Body.Len())
	}
	if cached := encodedRequest(http.MethodGet, "gzip", gzipETag); cached.Code != http.StatusNotModified || cached.Body.Len() != 0 {
		t.Fatalf("matching gzip ETag: %d (%d bytes)", cached.Code, cached.Body.Len())
	}
	if plain := encodedRequest(http.MethodGet, "*;q=1, gzip;q=0", gzipETag); plain.Code != http.StatusOK ||
		plain.Body.String() != fixture || plain.Header().Get("ETag") != identityETag ||
		plain.Header().Get("Content-Encoding") != "" {
		t.Fatalf("gzip rejected: %d %#v %q", plain.Code, plain.Header(), plain.Body.String())
	}
	if plain := encodedRequest(http.MethodGet, "*;q=0, identity;q=1", ""); plain.Code != http.StatusOK ||
		plain.Body.String() != fixture {
		t.Fatalf("identity overrides wildcard: %d %q", plain.Code, plain.Body.String())
	}
	for _, encodings := range []string{"br, gzip;q=0, identity;q=0", "*;q=0"} {
		for _, method := range []string{http.MethodGet, http.MethodHead} {
			rejected := encodedRequest(method, encodings, identityETag)
			if rejected.Code != http.StatusNotAcceptable || rejected.Header().Get("ETag") != "" ||
				!strings.Contains(strings.Join(rejected.Header().Values("Vary"), ","), "Accept-Encoding") {
				t.Fatalf("%s %q: %d %#v", method, encodings, rejected.Code, rejected.Header())
			}
		}
	}
	stale := httptest.NewRecorder()
	h.ServeHTTP(stale, httptest.NewRequest(http.MethodGet, "/api/v1/old/prayer-globe", nil))
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale release: %d", stale.Code)
	}
}

func TestSearchHTTP(t *testing.T) {
	h := handler(testRelease(), nil)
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

func TestNoWebsiteOrHTMLReader(t *testing.T) {
	h := handler(testRelease(), nil)
	for _, path := range []string{"/", "/church-history/", "/wcf/?chapter=2", "/wcf/2.html", "/shared/theme.css", "/api/v1/revision/readers/wcf/2"} {
		response := httptest.NewRecorder()
		h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusNotFound || response.Header().Get("Location") != "" ||
			response.Header().Get("Cache-Control") != "no-store" || !strings.HasPrefix(response.Header().Get("Content-Type"), "text/plain") {
			t.Fatalf("%s: %d %#v %q", path, response.Code, response.Header(), response.Body.String())
		}
	}
}

func TestCORS(t *testing.T) {
	allowed := map[string]bool{"https://main-branch.com": true, "https://www.main-branch.com": true}
	h := handler(testRelease(), allowed)
	for _, origin := range []string{"https://main-branch.com", "https://www.main-branch.com", "https://other.example", "https://api.example"} {
		for _, method := range []string{http.MethodGet, http.MethodOptions} {
			req := httptest.NewRequest(method, "https://api.example/api/v1/revision/nodes/alpha", nil)
			req.Header.Set("Origin", origin)
			if method == http.MethodOptions {
				req.Header.Set("Access-Control-Request-Method", "POST")
				req.Header.Set("Access-Control-Request-Headers", "content-type")
			}
			res := httptest.NewRecorder()
			h.ServeHTTP(res, req)
			if allowed[origin] {
				if res.Header().Get("Access-Control-Allow-Origin") != origin || (method == http.MethodOptions && res.Code != http.StatusNoContent) {
					t.Fatalf("%s %s: %d %#v", method, origin, res.Code, res.Header())
				}
			} else if res.Code != http.StatusForbidden || res.Header().Get("Access-Control-Allow-Origin") != "" {
				t.Fatalf("%s %s: %d %#v", method, origin, res.Code, res.Header())
			}
		}
	}
}
