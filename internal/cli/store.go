package cli

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"time"

	"github.com/shotpoet/grantmeter"
)

// accountFile 是保存全部账户的配置文件
type accountFile struct {
	path string
	// modifiedAt 是读取时文件的修改时间，文件不存在时为零值
	modifiedAt time.Time
	Accounts   []grantmeter.Account `json:"accounts"`
}

// loadAccountFile 读取配置文件，文件不存在时返回空配置。
// 路径取环境变量 GRANTMETER_CONFIG，未设置时为 ~/.config/grantmeter/accounts.json
func loadAccountFile() (file *accountFile, err error) {
	path := os.Getenv("GRANTMETER_CONFIG")
	if path == "" {
		var home string

		home, err = os.UserHomeDir()
		if err != nil {
			return
		}

		path = filepath.Join(home, ".config/grantmeter/accounts.json")
	}

	file = &accountFile{path: path}

	var info os.FileInfo

	info, err = os.Stat(path)
	if errors.Is(err, fs.ErrNotExist) {
		err = nil
		return
	}

	if err != nil {
		return
	}

	file.modifiedAt = info.ModTime()

	var content []byte

	content, err = os.ReadFile(path)
	if err != nil {
		return
	}

	err = json.Unmarshal(content, file)
	if err != nil {
		err = fmt.Errorf("accounts file %s is malformed: %w", path, err)
	}

	return
}

// save 写回配置文件。文件含 Admin Key，权限为仅当前用户可读写
func (f *accountFile) save() (err error) {
	var content []byte

	content, err = json.MarshalIndent(f, "", "  ")
	if err != nil {
		return
	}

	err = os.MkdirAll(filepath.Dir(f.path), 0o700)
	if err != nil {
		return
	}

	// 先写临时文件再改名，写入中断时原文件保持完整
	temporaryPath := f.path + ".tmp"

	err = os.WriteFile(temporaryPath, append(content, '\n'), 0o600)
	if err != nil {
		return
	}

	err = os.Rename(temporaryPath, f.path)

	return
}

// selectAccounts 返回指定名称的账户，names 为空时返回全部账户
func (f *accountFile) selectAccounts(names []string) (accounts []grantmeter.Account, err error) {
	if len(names) == 0 {
		accounts = f.Accounts
		return
	}

	for _, name := range names {
		account := f.find(name)
		if account == nil {
			err = fmt.Errorf("no account named %s", name)
			return
		}

		accounts = append(accounts, *account)
	}

	return
}

// findByOrganization 按 OpenAI 组织 ID 查找账户，没有则返回 nil
func (f *accountFile) findByOrganization(organizationID string) *grantmeter.Account {
	for index := range f.Accounts {
		if organizationID != "" && f.Accounts[index].OrganizationID == organizationID {
			return &f.Accounts[index]
		}
	}

	return nil
}

// find 按名称查找账户，没有则返回 nil
func (f *accountFile) find(name string) *grantmeter.Account {
	for index := range f.Accounts {
		if f.Accounts[index].Name == name {
			return &f.Accounts[index]
		}
	}

	return nil
}
