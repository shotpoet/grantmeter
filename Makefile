# build 编译为单个二进制 bin/grantmeter，lint 检查代码

VERSION ?= dev

.PHONY: build lint

build:
	CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X github.com/shotpoet/grantmeter/internal/cli.Version=$(VERSION)" -o bin/grantmeter ./cmd/grantmeter

lint:
	gclint run --config .golangci.yml --timeout=10m ./...
