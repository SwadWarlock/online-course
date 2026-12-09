-- CreateTable
CREATE TABLE "video_uploads" (
    "id" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "received" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_uploads_lessonId_key" ON "video_uploads"("lessonId");

-- CreateIndex
CREATE INDEX "video_uploads_updatedAt_idx" ON "video_uploads"("updatedAt");

