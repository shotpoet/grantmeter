// Command grantmeter 查看多个 OpenAI 账户的订阅赠金额度
package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"

	"github.com/shotpoet/grantmeter/internal/cli"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	err := cli.Run(ctx, os.Args[1:])

	stop()

	if err != nil {
		_, _ = fmt.Fprintln(os.Stderr, err)

		os.Exit(1)
	}
}
