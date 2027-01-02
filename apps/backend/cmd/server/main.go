// Command server runs the HTTP server with graceful shutdown.
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/masterdata"
	masterdataapp "github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/config"
	platformdb "github.com/erwana32/apotekerza/internal/platform/db"
	platformhttp "github.com/erwana32/apotekerza/internal/platform/http"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	platformlog "github.com/erwana32/apotekerza/internal/platform/log"
	"github.com/erwana32/apotekerza/internal/platform/version"
	"github.com/erwana32/apotekerza/internal/pos"
	"github.com/erwana32/apotekerza/internal/purchase"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	logger, err := platformlog.New(cfg.LogLevel)
	if err != nil {
		return err
	}

	pool, err := platformdb.NewPool(context.Background(), cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	mux := http.NewServeMux()
	// Operational liveness probe, outside the OpenAPI contract.
	mux.Handle("GET /healthz", platformhttp.NewHealthHandler())

	// Identity: permission registry from the spec, argon2id, cookie sessions.
	identityModule := identity.New(app.NewService(pool, app.NewPermissionRegistry(), clock.System()))

	// Masterdata shares the pool. Every change and its audit row are written in
	// one transaction through the adapter at the composition root.
	masterdataModule := masterdata.New(
		masterdataapp.NewService(pool, masterdataAudit{identity: identityModule}),
	)

	// Versioned API routes come from the generated strict server, with the
	// identity permission guard installed as a strict middleware.
	purchaseModule := purchase.New(pool, purchaseAudit{identity: identityModule}, clock.System())
	posModule := pos.New(pool, posAudit{identity: identityModule}, clock.System())
	strict := newStrictAPI(identityModule, masterdataModule, purchaseModule, posModule)
	handler := gen.HandlerFromMux(strict, mux)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	logger.Info("starting http server", "addr", cfg.HTTPAddr, "version", version.Version)
	return platformhttp.NewServer(cfg.HTTPAddr, logger, platformhttp.RequestID(logger, handler)).Run(ctx)
}
