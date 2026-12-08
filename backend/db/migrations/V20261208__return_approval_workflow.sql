-- =====================================================================
-- Return approval workflow (chat "Return Order" + admin approval queue)
-- Target: PostgreSQL (production). Dev runs on H2 with
-- spring.jpa.hibernate.ddl-auto=update, which creates these columns and
-- the plain indexes automatically from the JPA entities; the partial unique
-- index below is PostgreSQL-only and must be applied by hand / by Flyway.
--
-- Safe to re-run: every statement is IF NOT EXISTS, and no data is dropped.
-- =====================================================================

BEGIN;

-- 1. Audit trail on each return request -------------------------------
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS previous_order_status VARCHAR(40);   -- stage the order was in when the return was requested (restored on rejection)
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS approval_mode        VARCHAR(20);    -- AUTO (<= ₹5,000) | ADMIN (> ₹5,000)
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS resolution           VARCHAR(40);    -- order status applied on approval: RETURN_APPROVED | CANCELLED
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS source               VARCHAR(40);    -- AI_CONCIERGE | WEB_PORTAL
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS resolved_at          TIMESTAMP;      -- when it was approved or rejected
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS resolved_by          BIGINT;         -- admin user id; NULL for automatic approval
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS admin_note           VARCHAR(1000);  -- optional approval note / rejection reason

-- Existing rows are left untouched: the service treats legacy REQUESTED rows
-- exactly like PENDING_APPROVAL, so no data rewrite is needed.

-- 2. One return per order (backs the service-level duplicate check) ----
-- Rejected requests are excluded so a future "resubmit" feature is possible
-- without another migration. Fails if duplicates already exist: resolve them
-- first with
--   SELECT order_id, COUNT(*) FROM return_requests WHERE status <> 'REJECTED'
--   GROUP BY order_id HAVING COUNT(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS uq_return_requests_active_order
    ON return_requests (order_id)
    WHERE status <> 'REJECTED';

-- 3. Admin Orders page: status filter tabs + newest-first sort --------
CREATE INDEX IF NOT EXISTS idx_orders_status     ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);

-- 4. Order status vocabulary --------------------------------------------
-- orders.status is VARCHAR (no enum/check constraint), so the two new values
-- need no DDL:
--   RETURN_PENDING_APPROVAL  -- total > ₹5,000, waiting for an admin
--   RETURN_APPROVED          -- return accepted, pickup scheduled
-- orders.return_status keeps its legacy values (AWAITING_APPROVAL, APPROVED,
-- REJECTED, RETURNED, REFUNDED) for the account page and the Python agent.

COMMIT;
