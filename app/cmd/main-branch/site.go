package main

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

type siteFiles struct{ http.FileSystem }

// Serve generated index documents, not directory listings or build metadata.
func (s siteFiles) Open(name string) (http.File, error) {
	for _, part := range strings.Split(name, "/") {
		if strings.HasPrefix(part, ".") || strings.Contains(part, `\`) {
			return nil, fs.ErrNotExist
		}
	}
	if name == "/CNAME" {
		return nil, fs.ErrNotExist
	}
	file, err := s.FileSystem.Open(name)
	if err != nil {
		return nil, err
	}
	info, err := file.Stat()
	if err == nil && info.IsDir() {
		index, openErr := s.FileSystem.Open(path.Join(name, "index.html"))
		if openErr == nil {
			info, err = index.Stat()
			index.Close()
		} else {
			err = openErr
		}
	}
	if err == nil && info.Mode().IsRegular() {
		return file, nil
	}
	file.Close()
	if err != nil {
		return nil, err
	}
	return nil, fs.ErrNotExist
}
