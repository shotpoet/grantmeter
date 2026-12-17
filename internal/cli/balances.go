package cli

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"

	// 注册 `database/sql` 的 `sqlite` 驱动
	_ "modernc.org/sqlite"

	"github.com/shotpoet/grantmeter"
)

// balanceInterval 是后台获取全部账户额度的间隔
const balanceInterval = time.Minute

// balanceDatabase 是额度数据库的文件名，与账户配置文件在同一目录
const balanceDatabase = "grantmeter.db"

// balanceSchema 是额度表，每个账户一行
// `revision` 是账户所属组织与校准数据的摘要，`status` 是最近一次成功获取的额度，`updated_at` 是获取它的 Unix 毫秒，
// `error` 是最近一次获取失败的原因，成功时为空串
const balanceSchema = `CREATE TABLE IF NOT EXISTS balances (
	account_id TEXT NOT NULL,
	revision   TEXT NOT NULL,
	status     TEXT,
	updated_at INTEGER,
	error      TEXT NOT NULL,
	PRIMARY KEY (account_id, revision)
)`

// balance 是一个账户已保存的额度，从未成功获取时 Status 为 nil
type balance struct {
	*grantmeter.Status
	// UpdatedAt 是获取 Status 的时刻
	UpdatedAt time.Time `json:"updated_at,omitzero"`
	// Error 是最近一次获取失败的原因
	Error string `json:"error,omitempty"`
}

// balanceStore 定时获取各账户的额度并保存到 SQLite，余额接口与后台管理共用
type balanceStore struct {
	database *sql.DB
}

// openBalanceStore 打开 directory 里的额度数据库，不存在时创建
func openBalanceStore(ctx context.Context, directory string) (store *balanceStore, err error) {
	err = os.MkdirAll(directory, 0o700)
	if err != nil {
		return
	}

	var database *sql.DB

	database, err = sql.Open("sqlite", filepath.Join(directory, balanceDatabase))
	if err != nil {
		return
	}

	// 读写都只要几毫秒，共用一个连接，不会出现锁冲突
	database.SetMaxOpenConns(1)

	_, err = database.ExecContext(ctx, balanceSchema)
	if err != nil {
		_ = database.Close()
		return
	}

	store = &balanceStore{database: database}

	return
}

// run 立即获取一次全部账户的额度，之后每隔 balanceInterval 获取一次，直到 ctx 结束
func (s *balanceStore) run(ctx context.Context) {
	ticker := time.NewTicker(balanceInterval)
	defer ticker.Stop()

	for {
		s.refreshAll(ctx)

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// refreshAll 清理已删除或已重新校准的账户留下的额度，再同时获取各个已校准账户的额度
func (s *balanceStore) refreshAll(ctx context.Context) {
	file, err := loadAccountFile()
	if err != nil {
		log.Printf("load accounts: %v", err)
		return
	}

	err = s.prune(ctx, file.Accounts)
	if err != nil {
		log.Printf("prune balances: %v", err)
	}

	var group sync.WaitGroup

	for _, account := range file.Accounts {
		if len(account.Grants) == 0 {
			continue
		}

		group.Go(func() {
			s.refresh(ctx, account)
		})
	}

	group.Wait()
}

// prune 只保留 accounts 当前组织与校准数据对应的额度
func (s *balanceStore) prune(ctx context.Context, accounts []grantmeter.Account) (err error) {
	current := make([][2]string, 0, len(accounts))

	for _, account := range accounts {
		current = append(current, [2]string{account.ID, balanceRevision(account)})
	}

	var content []byte

	content, err = json.Marshal(current)
	if err != nil {
		return
	}

	query := `DELETE FROM balances WHERE (account_id, revision) NOT IN (SELECT value ->> 0, value ->> 1 FROM json_each(?))`
	_, err = s.database.ExecContext(ctx, query, string(content))

	return
}

// balance 返回账户已保存的额度。新添加或刚校准的账户还没有保存过，当场获取
func (s *balanceStore) balance(ctx context.Context, account grantmeter.Account) balance {
	current, err := s.load(ctx, account)
	if errors.Is(err, sql.ErrNoRows) {
		return s.refresh(ctx, account)
	}

	if err != nil {
		return unavailableBalance(account, err)
	}

	return current
}

// refresh 向 OpenAI 获取账户的额度并保存。获取失败时保留上次的额度，只更新失败原因
func (s *balanceStore) refresh(ctx context.Context, account grantmeter.Account) balance {
	var (
		content   sql.NullString
		updatedAt sql.NullInt64
		reason    string
	)

	now := time.Now()
	status, err := client.Status(ctx, account, now)

	switch {
	case ctx.Err() != nil:
		// 请求取消或服务停止，不算获取失败
		return balance{Error: ctx.Err().Error()}
	case err != nil:
		log.Printf("account %s: %v", account.Name, err)

		reason = err.Error()
	default:
		var encoded []byte

		encoded, err = json.Marshal(status)
		if err != nil {
			return unavailableBalance(account, err)
		}

		content = sql.NullString{String: string(encoded), Valid: true}
		updatedAt = sql.NullInt64{Int64: now.UnixMilli(), Valid: true}
	}

	_, err = s.database.ExecContext(
		ctx,
		`INSERT INTO balances (account_id, revision, status, updated_at, error) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (account_id, revision) DO UPDATE SET
			status = COALESCE(excluded.status, status),
			updated_at = COALESCE(excluded.updated_at, updated_at),
			error = excluded.error`,
		account.ID,
		balanceRevision(account),
		content,
		updatedAt,
		reason,
	)
	if err != nil {
		return unavailableBalance(account, err)
	}

	var current balance

	current, err = s.load(ctx, account)
	if err != nil {
		return unavailableBalance(account, err)
	}

	return current
}

// load 读取账户已保存的额度，没有时返回 sql.ErrNoRows
func (s *balanceStore) load(ctx context.Context, account grantmeter.Account) (current balance, err error) {
	var (
		content   sql.NullString
		updatedAt sql.NullInt64
	)

	err = s.database.QueryRowContext(
		ctx,
		`SELECT status, updated_at, error FROM balances WHERE account_id = ? AND revision = ?`,
		account.ID,
		balanceRevision(account),
	).Scan(&content, &updatedAt, &current.Error)
	if err != nil || !content.Valid {
		return
	}

	current.UpdatedAt = time.UnixMilli(updatedAt.Int64).UTC()
	err = json.Unmarshal([]byte(content.String), &current.Status)

	return
}

// unavailableBalance 记录数据库读写的错误，返回只有失败原因的额度
func unavailableBalance(account grantmeter.Account, err error) balance {
	log.Printf("balance database, account %s: %v", account.Name, err)

	return balance{Error: "the balance database is unavailable"}
}

// balanceRevision 返回账户所属组织与校准数据的摘要，其中任何一项变化后已保存的额度不再适用
func balanceRevision(account grantmeter.Account) string {
	content, _ := json.Marshal(struct {
		OrganizationID string
		Grants         []grantmeter.Grant
	}{account.OrganizationID, account.Grants})
	sum := sha256.Sum256(content)

	return hex.EncodeToString(sum[:])
}
