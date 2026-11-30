-- AlterTable: Shipment EXE2 Metadata & Direction (PostgreSQL)
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "direction" TEXT NOT NULL DEFAULT 'export';
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "customsDeclNo" TEXT;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "consigneeName" TEXT;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "shipperName" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Shipment_customsDeclNo_idx" ON "Shipment"("customsDeclNo");

-- AlterTable: Document EXE2 Storage & Retention Metadata (PostgreSQL)
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "mimeType" TEXT;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "checksumSha256" TEXT;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "retentionYears" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "convertedFromDocId" TEXT;

