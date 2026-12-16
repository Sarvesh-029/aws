-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "Report" DROP COLUMN "verified",
ADD COLUMN     "aiConfidence" DOUBLE PRECISION,
ADD COLUMN     "aiLabel" TEXT,
ADD COLUMN     "imageHash" TEXT,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT;

-- CreateIndex
CREATE INDEX "Report_verificationStatus_createdAt_idx" ON "Report"("verificationStatus", "createdAt");
