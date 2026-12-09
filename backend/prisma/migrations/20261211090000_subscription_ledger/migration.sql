-- AlterTable
ALTER TABLE "ledger_transactions" ADD COLUMN     "subscriptionId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_subscriptionId_key" ON "ledger_transactions"("subscriptionId");

-- AddForeignKey
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

