// Package purchase is the public interface of the purchase module. Other
// modules import only this package; it is their way in (ADR-0001).
//
// So far it holds the goods receipt (penerimaan barang) only.
package purchase

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/purchase/app"
)

// The types below are aliases: the composition root uses purchase.AuditRecorder
// without importing this module's app/ package.
type (
	Actor         = app.Actor
	AuditEvent    = app.AuditEvent
	AuditRecorder = app.AuditRecorder
)

// Module is the public contract of purchase. No other module calls it yet.
type Module struct {
	service *app.Service
}

// New builds the purchase module.
func New(pool *pgxpool.Pool, audit AuditRecorder, clk clock.Clock) *Module {
	return &Module{service: app.NewService(pool, audit, clk)}
}

// Service returns the underlying service for this module's own HTTP layer. It
// is not part of the cross-module contract.
func (m *Module) Service() *app.Service { return m.service }
