package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

type searchEntry struct {
	ID    string   `json:"id"`
	Name  string   `json:"name"`
	Terms []string `json:"terms"`
}

type release struct {
	ID     string                     `json:"release"`
	Nodes  map[string]json.RawMessage `json:"nodes"`
	Edges  map[string]json.RawMessage `json:"edges"`
	Search []searchEntry              `json:"search"`
	// PrayerGlobe is the Prayer Globe navigation and geometry bundle, loaded from a sibling file.
	PrayerGlobe *globeContent `json:"-"`
}

type globeContent struct {
	identity, gzip         []byte
	identityETag, gzipETag string
}

func prepareGlobeContent(data []byte) (*globeContent, error) {
	if !json.Valid(data) {
		return nil, errors.New("invalid JSON")
	}
	var compressed bytes.Buffer
	writer := gzip.NewWriter(&compressed)
	if _, err := writer.Write(data); err != nil {
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	encoded := compressed.Bytes()
	return &globeContent{data, encoded, contentETag(data), contentETag(encoded)}, nil
}

func globeEncoding(headers []string) string {
	quality := make(map[string]float64)
	for _, header := range headers {
		for _, entry := range strings.Split(header, ",") {
			coding, parameter, hasParameter := strings.Cut(strings.TrimSpace(entry), ";")
			coding = strings.ToLower(strings.TrimSpace(coding))
			if coding != "gzip" && coding != "identity" && coding != "*" {
				continue
			}
			q := 1.0
			if hasParameter {
				key, value, _ := strings.Cut(strings.TrimSpace(parameter), "=")
				var err error
				q, err = strconv.ParseFloat(strings.TrimSpace(value), 64)
				if !strings.EqualFold(strings.TrimSpace(key), "q") || err != nil || !(q >= 0 && q <= 1) {
					continue
				}
			}
			quality[coding] = q
		}
	}
	wildcard, hasWildcard := quality["*"]
	gzip, hasGzip := quality["gzip"]
	if !hasGzip {
		gzip = wildcard
	}
	identity, hasIdentity := quality["identity"]
	if gzip > 0 && (!hasIdentity || gzip >= identity) {
		return "gzip"
	}
	if (hasIdentity && identity > 0) || (!hasIdentity && (!hasWildcard || wildcard > 0)) {
		return "identity"
	}
	return ""
}

func (g *globeContent) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Add("Vary", "Accept-Encoding")
	switch globeEncoding(r.Header.Values("Accept-Encoding")) {
	case "gzip":
		w.Header().Set("Content-Encoding", "gzip")
		respondJSONVariant(w, r, g.gzip, g.gzipETag)
	case "identity":
		respondJSONVariant(w, r, g.identity, g.identityETag)
	default:
		http.Error(w, "no acceptable content encoding", http.StatusNotAcceptable)
	}
}

func loadRelease(name string) (*release, error) {
	b, err := os.ReadFile(name)
	if err != nil {
		return nil, err
	}
	var data release
	if err := json.Unmarshal(b, &data); err != nil {
		return nil, err
	}
	if data.ID == "" || data.Nodes == nil || data.Edges == nil || data.Search == nil {
		return nil, errors.New("incomplete content release")
	}
	for _, entry := range data.Search {
		if _, ok := data.Nodes[entry.ID]; !ok || entry.Name == "" {
			return nil, fmt.Errorf("invalid search entry %q", entry.ID)
		}
	}
	return &data, nil
}

func contentETag(data []byte) string {
	return fmt.Sprintf(`"%x"`, sha256.Sum256(data))
}

func respondJSON(w http.ResponseWriter, r *http.Request, data []byte) {
	respondJSONVariant(w, r, data, contentETag(data))
}

func respondJSONVariant(w http.ResponseWriter, r *http.Request, data []byte, etag string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
	w.Header().Set("ETag", etag)
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	if r.Method != http.MethodHead {
		_, _ = w.Write(data)
	}
}

func listenerAddress(host, port string) string {
	if host == "" {
		return ":" + port
	}
	return net.JoinHostPort(host, port)
}

type searchMatch struct {
	ID   string `json:"id"`
	Rank int    `json:"rank"`
}

func partialSearchRank(term, query string) int {
	if strings.HasPrefix(term, query) {
		return 2
	}
	if strings.Contains(term, query) {
		return 3
	}
	return 4
}

func (d *release) search(query string) []searchMatch {
	var matches []searchMatch
	if query == "" {
		return []searchMatch{}
	}
	for _, entry := range d.Search {
		rank := 0
		if entry.Name != query {
			rank = partialSearchRank(entry.Name, query)
			for _, term := range entry.Terms {
				if term == query {
					rank = 1
					break
				}
				if rank > 2 {
					rank = min(rank, partialSearchRank(term, query))
				}
			}
		}
		if rank < 4 {
			matches = append(matches, searchMatch{ID: entry.ID, Rank: rank})
		}
	}
	sort.SliceStable(matches, func(i, j int) bool { return matches[i].Rank < matches[j].Rank })
	if matches == nil {
		return []searchMatch{}
	}
	return matches
}

func handler(d *release, allowedOrigins map[string]bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if !strings.HasPrefix(r.URL.Path, "/api/v1/") {
			w.Header().Set("X-Robots-Tag", "noindex, nofollow")
			w.Header().Set("Cache-Control", "no-store")
			http.NotFound(w, r)
			return
		}
		w.Header().Add("Vary", "Origin")
		if origin := r.Header.Get("Origin"); origin != "" {
			if !allowedOrigins[origin] {
				http.Error(w, "origin not allowed", http.StatusForbidden)
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/v1/"), "/")
		if len(parts) < 2 || parts[0] != d.ID {
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, "content release unavailable; reload the page", http.StatusConflict)
			return
		}
		if len(parts) == 2 && parts[1] == "search" {
			w.Header().Set("Cache-Control", "no-store")
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", "POST")
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			var body struct {
				Query string `json:"query"`
			}
			decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
			decoder.DisallowUnknownFields()
			if err := decoder.Decode(&body); err != nil || len(body.Query) > 512 {
				http.Error(w, "invalid query", http.StatusBadRequest)
				return
			}
			if err := decoder.Decode(&struct{}{}); err != io.EOF {
				http.Error(w, "invalid query", http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Cache-Control", "private, max-age=300")
			if err := json.NewEncoder(w).Encode(d.search(body.Query)); err != nil {
				log.Printf("write search response: %v", err)
			}
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if len(parts) == 2 && parts[1] == "prayer-globe" && d.PrayerGlobe != nil {
			d.PrayerGlobe.serve(w, r)
			return
		}
		if len(parts) == 3 {
			var data json.RawMessage
			switch parts[1] {
			case "nodes":
				data = d.Nodes[parts[2]]
			case "edges":
				data = d.Edges[parts[2]]
			}
			if data != nil {
				respondJSON(w, r, data)
				return
			}
		}
		w.Header().Set("Cache-Control", "no-store")
		http.NotFound(w, r)
	}
}

func main() {
	content := os.Getenv("CONTENT_FILE")
	if content == "" {
		content = filepath.Join(".tmp", "content", "release.json")
	}
	data, err := loadRelease(content)
	if err != nil {
		log.Fatalf("load content release: %v", err)
	}
	globe, err := os.ReadFile(filepath.Join(filepath.Dir(content), "prayer-globe.json"))
	if err != nil {
		log.Fatalf("load prayer globe data: %v", err)
	}
	data.PrayerGlobe, err = prepareGlobeContent(globe)
	if err != nil {
		log.Fatalf("prepare prayer globe data: %v", err)
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	listener, err := net.Listen("tcp", listenerAddress(os.Getenv("LISTEN_HOST"), port))
	if err != nil {
		log.Fatalf("listen: %v", err)
	}
	origins := make(map[string]bool)
	for _, origin := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		if origin = strings.TrimSpace(origin); origin != "" {
			origins[origin] = true
		}
	}
	server := &http.Server{
		Handler:           handler(data, origins),
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("serving release %s on %s", data.ID, listener.Addr())
	log.Fatal(server.Serve(listener))
}
