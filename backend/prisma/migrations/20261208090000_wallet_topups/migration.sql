-- CreateEnum
CREATE TYPE "TopUpStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccountType" ADD VALUE 'USER_WALLET';
ALTER TYPE "AccountType" ADD VALUE 'PLATFORM_CASH';

-- AlterEnum
ALTER TYPE "LedgerTxType" ADD VALUE 'TOPUP';

-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'BALANCE';

-- AlterTable
ALTER TABLE "ledger_accounts" ADD COLUMN     "userId" UUID;

-- AlterTable
ALTER TABLE "ledger_transactions" ADD COLUMN     "topUpId" UUID;

-- CreateTable
CREATE TABLE "topups" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "creditedAmount" BIGINT,
    "status" "TopUpStatus" NOT NULL DEFAULT 'PENDING',
    "receiptFile" TEXT NOT NULL,
    "receiptMime" TEXT NOT NULL,
    "receiptSha256" TEXT NOT NULL,
    "note" TEXT,
    "rejectionReason" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "topups_userId_status_idx" ON "topups"("userId", "status");

-- CreateIndex
CREATE INDEX "topups_status_createdAt_idx" ON "topups"("status", "createdAt");

-- CreateIndex
CREATE INDEX "topups_receiptSha256_idx" ON "topups"("receiptSha256");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_userId_key" ON "ledger_accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_topUpId_key" ON "ledger_transactions"("topUpId");

-- AddForeignKey
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_topUpId_fkey" FOREIGN KEY ("topUpId") REFERENCES "topups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topups" ADD CONSTRAINT "topups_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

