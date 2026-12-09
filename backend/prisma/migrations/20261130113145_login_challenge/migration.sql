-- CreateTable
CREATE TABLE "login_challenges" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "linkToken" TEXT NOT NULL,
    "telegramId" TEXT,
    "codeHash" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "login_challenges_linkToken_key" ON "login_challenges"("linkToken");

-- CreateIndex
CREATE INDEX "login_challenges_phone_createdAt_idx" ON "login_challenges"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "login_challenges_telegramId_idx" ON "login_challenges"("telegramId");
