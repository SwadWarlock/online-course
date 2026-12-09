-- AlterTable
ALTER TABLE "payouts" ADD COLUMN     "destination" TEXT NOT NULL,
ADD COLUMN     "externalRef" TEXT,
ADD COLUMN     "processedById" UUID,
ADD COLUMN     "rejectionReason" TEXT;

