-- AlterTable: Shipment EXE2 Metadata & Direction
ALTER TABLE "Shipment" ADD COLUMN "direction" TEXT NOT NULL DEFAULT 'export';
ALTER TABLE "Shipment" ADD COLUMN "customsDeclNo" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "consigneeName" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "shipperName" TEXT;

-- CreateIndex
CREATE INDEX "Shipment_customsDeclNo_idx" ON "Shipment"("customsDeclNo");

-- AlterTable: Document EXE2 Storage & Retention Metadata
ALTER TABLE "Document" ADD COLUMN "mimeType" TEXT;
ALTER TABLE "Document" ADD COLUMN "checksumSha256" TEXT;
ALTER TABLE "Document" ADD COLUMN "retentionYears" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "Document" ADD COLUMN "convertedFromDocId" TEXT;

