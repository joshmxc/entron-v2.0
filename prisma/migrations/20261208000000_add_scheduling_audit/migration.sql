CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" TEXT NOT NULL,
  "actor_id" TEXT,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT,
  "event_id" TEXT,
  "metadata" JSONB,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");
CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs"("action");
CREATE INDEX IF NOT EXISTS "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "audit_logs_event_id_idx" ON "audit_logs"("event_id");

ALTER TABLE "outbound_messages"
  ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "outbound_messages_idempotency_key_key"
  ON "outbound_messages"("idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "scheduled_messages" (
  "id" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "sent_by" TEXT NOT NULL,
  "guest_ids" JSONB NOT NULL,
  "message" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "sender_id" TEXT,
  "whatsapp_account" TEXT,
  "whatsapp_template" TEXT,
  "whatsapp_parameters" JSONB,
  "scheduled_at" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "idempotency_key" TEXT NOT NULL,
  "last_error" TEXT,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "scheduled_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "scheduled_messages_idempotency_key_key"
  ON "scheduled_messages"("idempotency_key");
CREATE INDEX IF NOT EXISTS "scheduled_messages_status_scheduled_at_idx"
  ON "scheduled_messages"("status", "scheduled_at");
CREATE INDEX IF NOT EXISTS "scheduled_messages_event_id_idx"
  ON "scheduled_messages"("event_id");

ALTER TABLE "refresh_tokens"
  ADD COLUMN IF NOT EXISTS "revoked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "replaced_by_token" TEXT;

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "public_guest_list_token" TEXT;

UPDATE "events"
SET "public_guest_list_token" = replace(gen_random_uuid()::text, '-', '')
WHERE "public_guest_list_token" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "events_public_guest_list_token_key"
  ON "events"("public_guest_list_token");

ALTER TABLE "outbound_messages"
  ADD COLUMN IF NOT EXISTS "event_id" TEXT;

CREATE INDEX IF NOT EXISTS "outbound_messages_event_id_channel_status_phone_idx"
  ON "outbound_messages"("event_id", "channel", "status", "phone");
