-- CreateEnum
CREATE TYPE "VideoStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "video_assets" (
    "id" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "status" "VideoStatus" NOT NULL DEFAULT 'UPLOADED',
    "sourceBytes" BIGINT NOT NULL,
    "durationSec" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "renditions" TEXT,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_assets_lessonId_key" ON "video_assets"("lessonId");

-- CreateIndex
CREATE INDEX "video_assets_status_createdAt_idx" ON "video_assets"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "video_assets" ADD CONSTRAINT "video_assets_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

