CREATE TABLE "survey_export_dispatches" (
    "survey_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "export_dispatch_cycle_started_at" TIMESTAMP(3) NOT NULL,
    "export_dispatch_last_event_at" TIMESTAMP(3) NOT NULL,
    "export_dispatch_scheduled_due_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "survey_export_dispatches_pkey" PRIMARY KEY ("survey_id")
);

CREATE INDEX "survey_export_dispatches_export_dispatch_scheduled_due_at_idx"
  ON "survey_export_dispatches"("export_dispatch_scheduled_due_at");

CREATE INDEX "survey_export_dispatches_organization_id_idx"
  ON "survey_export_dispatches"("organization_id");

ALTER TABLE "survey_export_dispatches"
  ADD CONSTRAINT "survey_export_dispatches_survey_id_fkey"
  FOREIGN KEY ("survey_id") REFERENCES "surveys"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "survey_export_dispatches"
  ADD CONSTRAINT "survey_export_dispatches_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;