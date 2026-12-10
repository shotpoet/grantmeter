# 构建阶段在构建机的平台上按目标平台交叉编译，运行镜像只有静态二进制、CA 证书与非 root 用户
FROM --platform=$BUILDPLATFORM golang:1.27-trixie AS build

WORKDIR /src

COPY go.mod ./
COPY *.go ./
COPY cmd/ cmd/
COPY internal/ internal/

ARG VERSION=dev
ARG TARGETOS
ARG TARGETARCH

RUN --mount=type=cache,id=go-build,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath \
    -ldflags "-s -w -X github.com/shotpoet/grantmeter/internal/cli.Version=${VERSION}" \
    -o /out/grantmeter ./cmd/grantmeter

FROM gcr.io/distroless/static-debian13:nonroot

COPY --from=build /out/grantmeter /grantmeter

# 账户配置文件放在挂载进来的 /data，目录须属于容器用户 65532
ENV GRANTMETER_CONFIG=/data/accounts.json

EXPOSE 2920

ENTRYPOINT ["/grantmeter"]
CMD ["serve"]
