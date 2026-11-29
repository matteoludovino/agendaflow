-- Two live (pending or confirmed) appointments of one professional can never overlap, even when two
-- clients book the same slot at the same instant. The app checks first; this is the guarantee.
-- If this fails on existing data, cancel one appointment of each overlapping pair first:
--   SELECT a.id, b.id FROM "Appointment" a JOIN "Appointment" b
--     ON a."professionalId" = b."professionalId" AND a.id < b.id
--    AND tsrange(a."startAt", a."endAt") && tsrange(b."startAt", b."endAt")
--    WHERE a.status IN ('PENDING', 'CONFIRMED') AND b.status IN ('PENDING', 'CONFIRMED');
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_no_overlap"
  EXCLUDE USING gist ("professionalId" WITH =, tsrange("startAt", "endAt") WITH &&)
  WHERE (status IN ('PENDING', 'CONFIRMED'));
