-- AlterTable
ALTER TABLE "User" ADD COLUMN     "profilePhotoThumbnail" TEXT;

-- CreateTable
CREATE TABLE "FileRecord" (
    "id" TEXT NOT NULL,
    "s3Key" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "context" TEXT NOT NULL,
    "uploaderId" INTEGER NOT NULL,
    "linkedEntityId" TEXT,
    "linkedEntityType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FileRecord_s3Key_key" ON "FileRecord"("s3Key");

-- CreateIndex
CREATE INDEX "FileRecord_uploaderId_idx" ON "FileRecord"("uploaderId");

-- CreateIndex
CREATE INDEX "FileRecord_context_idx" ON "FileRecord"("context");

-- CreateIndex
CREATE INDEX "FileRecord_linkedEntityId_idx" ON "FileRecord"("linkedEntityId");

-- AddForeignKey
ALTER TABLE "FileRecord" ADD CONSTRAINT "FileRecord_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
