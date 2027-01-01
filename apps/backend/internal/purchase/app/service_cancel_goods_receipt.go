package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store"
	"github.com/erwana32/apotekerza/internal/purchase/store/gen"
)

// CancelGoodsReceipt takes back a posted receipt: the reversing stock movements
// and journal, dated today in Asia/Jakarta, the mark on the header, and the
// audit entry, in one transaction.
func (s *Service) CancelGoodsReceipt(ctx context.Context, actor Actor, receiptID uuid.UUID, reason string) error {
	reason, err := domain.CancelReason(reason)
	if err != nil {
		return err
	}
	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		receipt, err := queries.Locked(ctx, actor.CompanyID, receiptID)
		if err != nil {
			return err
		}
		if receipt.Status == domain.StatusCancelled {
			return domain.ErrGoodsReceiptAlreadyCancelled
		}
		if _, err := inventory.ReverseReceipt(ctx, tx, inventory.Reversal{
			CompanyID: actor.CompanyID, Date: domain.ReceiptDate(s.clock.Now()),
			SourceType: domain.SourceGoodsReceipt, SourceID: receiptID,
			Description: domain.CancellationDescription(receipt.DocumentNumber, receipt.SupplierName),
		}, actor.userID()); err != nil {
			return err
		}
		if err := queries.UpdateGoodsReceiptCancelled(ctx, gen.UpdateGoodsReceiptCancelledParams{
			ID: receiptID, CompanyID: actor.CompanyID, CancelledBy: actor.userID(), CancelReason: reason,
		}); err != nil {
			return fmt.Errorf("mark cancelled: %w", err)
		}
		if err := s.audit.RecordAuditTx(ctx, tx, AuditEvent{
			CompanyID: actor.CompanyID, ActorUserID: actor.userID(),
			Action: domain.ActionCancel, Entity: domain.EntityGoodsReceipt, EntityID: &receiptID,
			Changes: map[string]any{
				"documentNumber": map[string]any{"from": nil, "to": receipt.DocumentNumber},
				"status":         map[string]any{"from": receipt.Status, "to": domain.StatusCancelled},
				"cancelReason":   map[string]any{"from": nil, "to": reason},
			},
		}); err != nil {
			return fmt.Errorf("record audit: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("purchase: cancel goods receipt: %w", err)
	}
	return nil
}
