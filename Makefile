# build 构建后台界面并编译为单个二进制 bin/grantmeter，web 只构建后台界面，lint 检查后端与界面

VERSION ?= dev

.PHONY: build web lint

build: web
	CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X github.com/shotpoet/grantmeter/internal/cli.Version=$(VERSION)" -o bin/grantmeter ./cmd/grantmeter

web:
	pnpm -C web install --frozen-lockfile
	pnpm -C web build

lint:
	go test ./...
	gclint run --config .golangci.yml --timeout=10m ./...
	pnpm -C web lint
