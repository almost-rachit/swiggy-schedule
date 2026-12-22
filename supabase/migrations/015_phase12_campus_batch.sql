-- Phase 12: Campus Batch Delivery & Swiggy Student Rewards + MCP Cart Metadata
ALTER TABLE schedules
  ADD COLUMN IF NOT EXISTS campus_batch BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE scheduled_orders
  ADD COLUMN IF NOT EXISTS campus_batch BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE order_history
  ADD COLUMN IF NOT EXISTS campus_batch BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS student_rewards_savings NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mcp_cart_id TEXT;
