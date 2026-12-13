FROM golang:1.24-bookworm AS server
WORKDIR /src
COPY go.* .
COPY app/cmd ./app/cmd
RUN CGO_ENABLED=0 go build -trimpath -o /main-branch ./app/cmd/main-branch

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=server /main-branch /app/main-branch
COPY reader-assets /app/reader-assets
COPY content /app/content
ENV SITE_ROOT=/app/reader-assets CONTENT_FILE=/app/content/release.json PAGES_ORIGIN=https://main-branch.com
EXPOSE 8080
ENTRYPOINT ["/app/main-branch"]
