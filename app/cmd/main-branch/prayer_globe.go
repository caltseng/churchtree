package main

import (
	"bytes"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func mountPrayerGlobe(mux *http.ServeMux, directory string) error {
	prayer, err := os.ReadFile(filepath.Join(directory, "index.html"))
	if err != nil {
		return err
	}
	mode := []byte(`<body data-mode="prayer">`)
	if bytes.Count(prayer, mode) != 1 {
		return errors.New("expected one Prayer Globe body with the default mode")
	}
	overview := bytes.Replace(prayer, mode, []byte(`<body data-mode="overview">`), 1)
	prayerETag, overviewETag := contentETag(prayer), contentETag(overview)

	serve := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		switch r.URL.Path {
		case "/prayer-globe", "/prayer-globe/index.html":
			target := *r.URL
			target.Path = "/prayer-globe/"
			http.Redirect(w, r, target.RequestURI(), http.StatusMovedPermanently)
		case "/prayer-globe/":
			html, etag := prayer, prayerETag
			if r.URL.Query().Get("mode") == "overview" {
				html, etag = overview, overviewETag
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-cache")
			w.Header().Set("ETag", etag)
			http.ServeContent(w, r, "prayer-globe.html", time.Time{}, bytes.NewReader(html))
		case "/prayer-globe/content-config.js", "/prayer-globe/controller.js", "/prayer-globe/globe.css",
			"/prayer-globe/globe.js", "/prayer-globe/model.js", "/prayer-globe/public-data.js":
			http.ServeFile(w, r, filepath.Join(directory, strings.TrimPrefix(r.URL.Path, "/prayer-globe/")))
		default:
			http.NotFound(w, r)
		}
	}
	mux.HandleFunc("/prayer-globe", serve)
	mux.HandleFunc("/prayer-globe/", serve)
	return nil
}
