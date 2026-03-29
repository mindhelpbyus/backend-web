-- CreateTable
CREATE TABLE "TherapistLeave" (
    "id" SERIAL NOT NULL,
    "therapistId" INTEGER NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "leaveType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TherapistLeave_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TherapistLeave_therapistId_idx" ON "TherapistLeave"("therapistId");

-- CreateIndex
CREATE INDEX "TherapistLeave_therapistId_startDate_endDate_idx" ON "TherapistLeave"("therapistId", "startDate", "endDate");

-- AddForeignKey
ALTER TABLE "TherapistLeave" ADD CONSTRAINT "TherapistLeave_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
