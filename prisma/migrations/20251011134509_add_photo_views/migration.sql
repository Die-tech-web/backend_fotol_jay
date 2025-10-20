-- CreateTable
CREATE TABLE "PhotoView" (
    "id" TEXT NOT NULL,
    "photoId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewerId" TEXT,

    CONSTRAINT "PhotoView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhotoView_photoId_viewedAt_idx" ON "PhotoView"("photoId", "viewedAt");

-- AddForeignKey
ALTER TABLE "PhotoView" ADD CONSTRAINT "PhotoView_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoView" ADD CONSTRAINT "PhotoView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
