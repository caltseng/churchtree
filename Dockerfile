FROM golang:1.24-bookworm AS server
WORKDIR /src
COPY go.* .
COPY app/cmd ./app/cmd
RUN CGO_ENABLED=0 go build -trimpath -o /main-branch ./app/cmd/main-branch

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=server /main-branch /app/main-branch
COPY content /app/content
ENV CONTENT_FILE=/app/content/release.json
EXPOSE 8080
ENTRYPOINT ["/app/main-branch"]
