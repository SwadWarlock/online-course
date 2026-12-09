-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "reviews_courseId_hidden_createdAt_idx" ON "reviews"("courseId", "hidden", "createdAt");

