DO $$ BEGIN
  CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT','SENT','PARTIAL','PAID','OVERDUE','VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE "InvoicePaymentMethod" AS ENUM ('CASH','BANK','MPESA','AIRTEL_MONEY','TIGO_PESA','CARD','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "invoice_settings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "business_name" TEXT NOT NULL DEFAULT 'Entron Cards',
  "tagline" TEXT,
  "address" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "tin" TEXT,
  "logo_url" TEXT,
  "accent_color" TEXT NOT NULL DEFAULT '#51458F',
  "currency" TEXT NOT NULL DEFAULT 'TZS',
  "default_tax_rate" DECIMAL(6,3) NOT NULL DEFAULT 18,
  "default_payment_terms" TEXT NOT NULL DEFAULT 'Net 14',
  "default_notes" TEXT,
  "payment_instructions" TEXT,
  "mobile_money_number" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoice_settings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "invoice_settings" ("id","updated_at") VALUES (1,CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "invoice_clients" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "company" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "address" TEXT,
  "payment_details" TEXT,
  "notes" TEXT,
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoice_clients_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "invoice_clients_name_idx" ON "invoice_clients"("name");

CREATE TABLE IF NOT EXISTS "invoice_catalog_items" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "unit" TEXT,
  "price" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_rate" DECIMAL(6,3) NOT NULL DEFAULT 18,
  "discount_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoice_catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "invoices" (
  "id" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  "issue_date" TIMESTAMP(3) NOT NULL,
  "due_date" TIMESTAMP(3),
  "client_id" TEXT,
  "client_name" TEXT NOT NULL,
  "client_phone" TEXT,
  "client_email" TEXT,
  "client_address" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'TZS',
  "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "discount_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "amount_paid" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "payment_terms" TEXT,
  "notes" TEXT,
  "event_id" TEXT,
  "created_by" TEXT NOT NULL,
  "sent_at" TIMESTAMP(3),
  "voided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_invoice_number_key" ON "invoices"("invoice_number");
CREATE INDEX IF NOT EXISTS "invoices_status_idx" ON "invoices"("status");
CREATE INDEX IF NOT EXISTS "invoices_issue_date_idx" ON "invoices"("issue_date");
CREATE INDEX IF NOT EXISTS "invoices_event_id_idx" ON "invoices"("event_id");

CREATE TABLE IF NOT EXISTS "invoice_items" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "quantity" DECIMAL(12,3) NOT NULL,
  "unit_price" DECIMAL(14,2) NOT NULL,
  "tax_rate" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "discount_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "line_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");

CREATE TABLE IF NOT EXISTS "invoice_payments" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "method" "InvoicePaymentMethod" NOT NULL,
  "reference" TEXT,
  "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recorded_by" TEXT NOT NULL,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_payments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "invoice_payments_invoice_id_idx" ON "invoice_payments"("invoice_id");

CREATE TABLE IF NOT EXISTS "invoice_documents" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "doc_type" TEXT NOT NULL,
  "storage_path" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_documents_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "invoice_documents_invoice_id_idx" ON "invoice_documents"("invoice_id");

DO $$ BEGIN
  ALTER TABLE "invoice_clients" ADD CONSTRAINT "invoice_clients_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "invoice_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "invoice_documents" ADD CONSTRAINT "invoice_documents_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
