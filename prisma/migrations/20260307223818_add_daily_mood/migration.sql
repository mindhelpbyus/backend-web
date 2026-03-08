-- CreateTable
CREATE TABLE "DailyMood" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "mood" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyMood_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyMood_userId_idx" ON "DailyMood"("userId");

-- CreateIndex
CREATE INDEX "DailyMood_createdAt_idx" ON "DailyMood"("createdAt");

-- CreateIndex
CREATE INDEX "DailyMood_mood_idx" ON "DailyMood"("mood");

-- AddForeignKey
ALTER TABLE "DailyMood" ADD CONSTRAINT "DailyMood_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
