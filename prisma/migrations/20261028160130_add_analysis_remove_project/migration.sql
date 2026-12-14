/*
  Warnings:

  - You are about to drop the column `project_id` on the `forms` table. All the data in the column will be lost.
  - You are about to drop the `projects` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "forms" DROP CONSTRAINT "forms_project_id_fkey";

-- DropForeignKey
ALTER TABLE "projects" DROP CONSTRAINT "projects_owner_id_fkey";

-- DropIndex
DROP INDEX "forms_project_id_idx";

-- AlterTable
ALTER TABLE "forms" DROP COLUMN "project_id";

-- DropTable
DROP TABLE "projects";

-- CreateTable
CREATE TABLE "analysis" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "form_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "results" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analysis_owner_id_idx" ON "analysis"("owner_id");

-- CreateIndex
CREATE INDEX "analysis_form_id_idx" ON "analysis"("form_id");

-- AddForeignKey
ALTER TABLE "analysis" ADD CONSTRAINT "analysis_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis" ADD CONSTRAINT "analysis_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "forms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
