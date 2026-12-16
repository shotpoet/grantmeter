package cli

import (
	"errors"
	"fmt"
	"os"
	"regexp"
	"slices"
)

// defaultSwitcherElement 是应用切换器的默认元素名
const defaultSwitcherElement = "app-switcher"

// elementPattern 是自定义元素名的格式：小写字母开头，含连字符
var elementPattern = regexp.MustCompile(`^[a-z][a-z0-9._-]*-[a-z0-9._-]*$`)

// reservedElements 是 HTML 规范保留、不能用作自定义元素名的名称
var reservedElements = []string{
	"annotation-xml",
	"color-profile",
	"font-face",
	"font-face-format",
	"font-face-name",
	"font-face-src",
	"font-face-uri",
	"missing-glyph",
}

// switcher 是外部的应用切换器：界面加载 Script，并在页头放置名为 Element 的自定义元素
type switcher struct {
	Script  string `json:"script"`
	Element string `json:"element"`
}

// newSwitcher 按环境变量配置应用切换器，没有设置 GRANTMETER_SWITCHER_SCRIPT 时返回 nil
func newSwitcher() (configured *switcher, err error) {
	script := os.Getenv("GRANTMETER_SWITCHER_SCRIPT")
	if script == "" {
		return
	}

	err = checkSecureURL(script)
	if err != nil {
		err = fmt.Errorf("GRANTMETER_SWITCHER_SCRIPT: %w", err)
		return
	}

	element := os.Getenv("GRANTMETER_SWITCHER_ELEMENT")
	if element == "" {
		element = defaultSwitcherElement
	}

	if !elementPattern.MatchString(element) || slices.Contains(reservedElements, element) {
		err = errors.New("GRANTMETER_SWITCHER_ELEMENT must be a valid custom element name, such as " + defaultSwitcherElement)
		return
	}

	configured = &switcher{Script: script, Element: element}

	return
}
