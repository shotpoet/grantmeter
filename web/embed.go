// Package web 嵌入后台管理界面的构建产物
package web

import "embed"

// Dist 是界面的构建产物，未构建时只有占位文件
//
//go:embed all:dist
var Dist embed.FS
