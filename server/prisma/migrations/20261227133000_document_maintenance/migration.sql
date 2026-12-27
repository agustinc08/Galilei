-- AlterTable
ALTER TABLE "SourceScanRun" ADD COLUMN "attempt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "leaseExpiresAt" TIMESTAMP(3),
ADD COLUMN "leaseToken" TEXT,
ADD COLUMN "requestedById" INTEGER;

-- AlterTable
ALTER TABLE "WorkspaceOcrPage" ADD COLUMN "machineText" TEXT,
ADD COLUMN "reviewedAt" TIMESTAMP(3),
ADD COLUMN "reviewedById" INTEGER,
ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PersonalDocumentArchive" (
    "documentId" TEXT NOT NULL,
    "ownerUserId" INTEGER NOT NULL,
    "uploadedById" INTEGER NOT NULL,
    "folderId" TEXT,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PersonalDocumentArchive_pkey" PRIMARY KEY ("documentId")
);

-- CreateIndex
CREATE INDEX "PersonalDocumentArchive_ownerUserId_archivedAt_idx" ON "PersonalDocumentArchive"("ownerUserId", "archivedAt");

-- CreateIndex
CREATE INDEX "SourceScanRun_status_leaseExpiresAt_idx" ON "SourceScanRun"("status", "leaseExpiresAt");

-- AddForeignKey
ALTER TABLE "PersonalDocumentArchive" ADD CONSTRAINT "PersonalDocumentArchive_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CorpusDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalDocumentArchive" ADD CONSTRAINT "PersonalDocumentArchive_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
