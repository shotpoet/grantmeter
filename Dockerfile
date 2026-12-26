# 先构建后台管理界面，再把它嵌入 Go 二进制；Go 在构建机的平台上按目标平台交叉编译
# 运行镜像包含静态二进制、许可证和 CA 证书，使用非 root 用户
FROM --platform=$BUILDPLATFORM node:26-trixie-slim AS web

# Node 25 起不再自带 corepack，pnpm 版本取 package.json 的 packageManager 字段
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install -g corepack@latest && corepack enable pnpm

WORKDIR /src/web

COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile --store-dir /pnpm/store

COPY web/ ./
RUN pnpm build

FROM --platform=$BUILDPLATFORM golang:1.27-trixie AS build

WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY *.go ./
COPY cmd/ cmd/
COPY internal/ internal/
COPY web/embed.go web/
COPY --from=web /src/web/dist web/dist

ARG VERSION=dev
ARG TARGETOS
ARG TARGETARCH

RUN --mount=type=cache,id=go-build,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath \
    -ldflags "-s -w -X github.com/shotpoet/grantmeter/internal/cli.Version=${VERSION}" \
    -o /out/${TARGETARCH}/grantmeter ./cmd/grantmeter

FROM gcr.io/distroless/static-debian13:nonroot

ARG TARGETARCH
COPY --from=build /out/${TARGETARCH}/grantmeter /grantmeter
COPY LICENSE /LICENSE
LABEL org.opencontainers.image.licenses="AGPL-3.0-only"

# 账户配置文件与额度数据库放在挂载进来的 /data，目录须属于容器用户 65532
ENV GRANTMETER_CONFIG=/data/accounts.json

# 2920 是余额接口，2921 是后台管理
EXPOSE 2920 2921

ENTRYPOINT ["/grantmeter"]
CMD ["serve"]
