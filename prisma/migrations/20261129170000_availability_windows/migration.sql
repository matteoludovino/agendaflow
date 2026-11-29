-- DropIndex
DROP INDEX "Availability_userId_dayOfWeek_key";

-- DropIndex
DROP INDEX "Availability_userId_idx";

-- CreateIndex
CREATE INDEX "Availability_userId_dayOfWeek_idx" ON "Availability"("userId", "dayOfWeek");

