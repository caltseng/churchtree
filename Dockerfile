FROM node:24-bookworm-slim AS content
WORKDIR /src
COPY . .
RUN npm run build

FROM golang:1.24-bookworm AS server
WORKDIR /src
COPY go.mod .
COPY app/cmd ./app/cmd
RUN CGO_ENABLED=0 go build -trimpath -o /main-branch ./app/cmd/main-branch

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=server /main-branch /app/main-branch
COPY --from=content /src/dist /app/dist
COPY --from=content /src/.tmp/content/release.json /app/content/release.json
COPY --from=content /src/.tmp/content/prayer-globe.json /app/content/prayer-globe.json
COPY --from=content /src/.tmp/content/readers /app/content/readers
ENV SITE_ROOT=/app/dist CONTENT_FILE=/app/content/release.json
EXPOSE 8080
ENTRYPOINT ["/app/main-branch"]
