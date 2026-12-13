package main

import (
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
	PrayerGlobe json.RawMessage `json:"-"`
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
	etag := contentETag(data)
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

func handler(site, readers string, d *release, allowedOrigins map[string]bool, pagesOrigin string) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Add("Vary", "Origin")
		if origin := r.Header.Get("Origin"); origin != "" {
			if !allowedOrigins[origin] && origin != "https://"+r.Host && origin != "http://"+r.Host {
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
		if len(parts) == 4 && parts[1] == "readers" {
			counts := map[string]int{"wcf": 33, "wsc": 107, "wlc": 196}
			number, err := strconv.Atoi(parts[3])
			if count, ok := counts[parts[2]]; ok && err == nil && number > 0 && number <= count && strconv.Itoa(number) == parts[3] {
				w.Header().Set("Cache-Control", "no-cache")
				http.ServeFile(w, r, filepath.Join(readers, parts[2], parts[3]+".html"))
				return
			}
		}
		if len(parts) == 2 && parts[1] == "prayer-globe" && d.PrayerGlobe != nil {
			respondJSON(w, r, d.PrayerGlobe)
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
	})
	static := http.FileServer(siteFiles{http.Dir(site)})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		type readerRoute struct {
			kind  string
			param string
			count int
		}
		routes := map[string]readerRoute{
			"/wcf/": {kind: "wcf", param: "chapter", count: 33},
			"/wsc/": {kind: "wsc", param: "question", count: 107},
			"/wlc/": {kind: "wlc", param: "question", count: 196},
		}
		route, ok := routes[r.URL.Path]
		if !ok {
			if _, ok := routes[r.URL.Path+"/"]; ok {
				target := *r.URL
				target.Path += "/"
				http.Redirect(w, r, target.RequestURI(), http.StatusMovedPermanently)
				return
			}
			if pagesOrigin != "" {
				switch r.URL.Path {
				case "/", "/westminster-standards", "/westminster-standards/":
					http.Redirect(w, r, pagesOrigin+r.URL.RequestURI(), http.StatusTemporaryRedirect)
					return
				}
				if strings.HasSuffix(r.URL.Path, "/") {
					http.NotFound(w, r)
					return
				}
			}
			static.ServeHTTP(w, r)
			return
		}
		values := r.URL.Query()[route.param]
		number := 1
		if len(values) > 0 {
			if len(values) != 1 {
				http.NotFound(w, r)
				return
			}
			var err error
			number, err = strconv.Atoi(values[0])
			if err != nil || number < 1 || number > route.count || strconv.Itoa(number) != values[0] {
				http.NotFound(w, r)
				return
			}
		}
		http.ServeFile(w, r, filepath.Join(readers, route.kind, strconv.Itoa(number)+".html"))
	})
	return mux
}

func main() {
	site := os.Getenv("SITE_ROOT")
	if site == "" {
		site = "dist"
	}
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
	if !json.Valid(globe) {
		log.Fatal("load prayer globe data: invalid JSON")
	}
	data.PrayerGlobe = globe
	readers := filepath.Join(filepath.Dir(content), "readers")
	for kind, count := range map[string]int{"wcf": 33, "wsc": 107, "wlc": 196} {
		for number := 1; number <= count; number++ {
			if _, err := os.Stat(filepath.Join(readers, kind, strconv.Itoa(number)+".html")); err != nil {
				log.Fatalf("load reader %s %d: %v", kind, number, err)
			}
		}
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
	mux := handler(site, readers, data, origins, os.Getenv("PAGES_ORIGIN"))
	if err := mountPrayerGlobe(mux, filepath.Join(filepath.Dir(content), "prayer-globe")); err != nil {
		log.Fatalf("load prayer globe page: %v", err)
	}
	server := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("serving release %s on %s", data.ID, listener.Addr())
	log.Fatal(server.Serve(listener))
}
