package grantmeter_test

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// TestStdlibOnly 确保 Go 模块仅使用标准库，不引入第三方依赖
func TestStdlibOnly(t *testing.T) {
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}

	for line := range strings.SplitSeq(string(data), "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "require ") || trimmed == "require (" {
			t.Fatalf("go.mod must not declare third-party dependencies: %s", trimmed)
		}
	}
}

// TestLocalesKeyParity 确保前端中英文语言包键完全一致
func TestLocalesKeyParity(t *testing.T) {
	data, err := os.ReadFile(filepath.Join("web/src/lib", "locales.ts"))
	if err != nil {
		t.Fatalf("read locales.ts: %v", err)
	}

	content := string(data)
	enIdx := strings.Index(content, "const en = {")

	zhIdx := strings.Index(content, "const zh:")
	if zhIdx == -1 {
		zhIdx = strings.Index(content, "const zh = {")
	}

	if enIdx == -1 || zhIdx == -1 || zhIdx <= enIdx {
		t.Fatalf("cannot locate en/zh dictionaries in web/src/lib/locales.ts")
	}

	keyRe := regexp.MustCompile(`(?m)^\s*'([^']+)'\s*:`)
	extract := func(block string) []string {
		matches := keyRe.FindAllStringSubmatch(block, -1)

		keys := make([]string, 0, len(matches))
		for _, m := range matches {
			keys = append(keys, m[1])
		}

		slices.Sort(keys)

		return keys
	}

	enKeys := extract(content[enIdx:zhIdx])
	zhKeys := extract(content[zhIdx:])

	if len(enKeys) == 0 {
		t.Fatalf("no locale keys extracted from en dictionary")
	}

	for _, k := range enKeys {
		if !slices.Contains(zhKeys, k) {
			t.Errorf("locale key %q present in en but missing in zh", k)
		}
	}

	for _, k := range zhKeys {
		if !slices.Contains(enKeys, k) {
			t.Errorf("locale key %q present in zh but missing in en", k)
		}
	}
}

// TestRelativeAssetBase 确保前端使用相对资源路径以支持任意子路径部署
func TestRelativeAssetBase(t *testing.T) {
	viteCfg, err := os.ReadFile(filepath.Join("web", "vite.config.ts"))
	if err != nil {
		t.Fatalf("read web/vite.config.ts: %v", err)
	}

	if !strings.Contains(string(viteCfg), "base: './'") && !strings.Contains(string(viteCfg), `base: "./"`) {
		t.Fatalf("web/vite.config.ts must set relative base './'")
	}

	var indexHTML []byte

	indexHTML, err = os.ReadFile(filepath.Join("web", "index.html"))
	if err != nil {
		t.Fatalf("read web/index.html: %v", err)
	}

	if strings.Contains(string(indexHTML), `"/assets/`) || strings.Contains(string(indexHTML), `'/assets/`) {
		t.Fatalf("web/index.html must not hard-code root-absolute /assets/ paths")
	}
}

// TestPublicRepoNoPrivateLeak 确保公开仓库与工作流不包含内网地址
func TestPublicRepoNoPrivateLeak(t *testing.T) {
	forbidden := []string{"10.10.10.", "drovio-pm", "shotpoet-prod"}

	roots := []string{".github", "deployments", "cmd", "internal", "web/src"}
	for _, root := range roots {
		_ = filepath.WalkDir(root, func(path string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}

			ext := filepath.Ext(path)
			if ext != ".go" && ext != ".ts" && ext != ".tsx" && ext != ".yml" && ext != ".yaml" {
				return nil
			}

			var body []byte

			body, err = os.ReadFile(path)
			if err != nil {
				return nil
			}

			text := string(body)

			for _, token := range forbidden {
				if strings.Contains(text, token) {
					t.Errorf("private deployment detail %q leaked in %s", token, path)
				}
			}

			return nil
		})
	}
}
