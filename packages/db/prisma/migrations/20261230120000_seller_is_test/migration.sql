-- sellers.is_test (owner, 2026-12-30): mark a client as a test account so
-- it is hidden from every client list and picker on the admin side.
-- Additive with a default, so existing rows read false and nothing else
-- changes. Menev Store and QA Test Traders are marked from the admin page.
ALTER TABLE "sellers" ADD COLUMN "is_test" BOOLEAN NOT NULL DEFAULT false;
