-- Prices move from floating-point reais to integer centavos (R$ 120,50 → 12050), so sums and
-- comparisons are exact. Existing prices are converted, rounded to the centavo.
ALTER TABLE "Service" ADD COLUMN "priceCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Service" SET "priceCents" = ROUND("price" * 100)::INTEGER;
ALTER TABLE "Service" DROP COLUMN "price";
ALTER TABLE "Service" ADD CONSTRAINT "Service_priceCents_check" CHECK ("priceCents" >= 0);

ALTER TABLE "Appointment" ADD COLUMN "priceCents" INTEGER;
UPDATE "Appointment" SET "priceCents" = ROUND("price" * 100)::INTEGER;
ALTER TABLE "Appointment" ALTER COLUMN "priceCents" SET NOT NULL;
ALTER TABLE "Appointment" DROP COLUMN "price";
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_priceCents_check" CHECK ("priceCents" >= 0);
