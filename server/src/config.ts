import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function required(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required env var: ${key}`);
  return val;
}

function optional(key: string, fallback = ""): string {
  return process.env[key] ?? fallback;
}

const nodeEnv = optional("NODE_ENV", "development");
const jwtSecret = optional("JWT_SECRET", "dev-secret-change-me");
const jwtRefreshSecret = optional("JWT_REFRESH_SECRET", "dev-refresh-secret-change-me");
const storageType = optional("STORAGE_TYPE", "local");
const cronSecret = optional("CRON_SECRET");

if (nodeEnv === "production") {
  if (jwtSecret.length < 32 || jwtSecret === "dev-secret-change-me") {
    throw new Error("JWT_SECRET must be set to a unique value of at least 32 characters in production");
  }
  if (jwtRefreshSecret.length < 32 || jwtRefreshSecret === "dev-refresh-secret-change-me") {
    throw new Error("JWT_REFRESH_SECRET must be set to a unique value of at least 32 characters in production");
  }
}
if (storageType !== "local" && storageType !== "supabase") {
  throw new Error("STORAGE_TYPE must be either local or supabase");
}

export const config = {
  nodeEnv,
  port: parseInt(optional("SERVER_PORT", "4000"), 10),
  origin: optional("SERVER_ORIGIN", "http://localhost:3000"),
  corsOrigins: optional("CORS_ORIGINS")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  cronSecret: optional("CRON_SECRET"),

  db: {
    url: required("DATABASE_URL"),
  },

  jwt: {
    secret: jwtSecret,
    expiresIn: optional("JWT_EXPIRES_IN", "15m"),
    refreshSecret: jwtRefreshSecret,
    refreshExpiresIn: optional("JWT_REFRESH_EXPIRES_IN", "7d"),
  },

  whatsapp: {
    token: optional("WHATSAPP_TOKEN"),
    phoneNumberId: optional("WHATSAPP_PHONE_NUMBER_ID"),
    webhookVerifyToken: optional("WHATSAPP_WEBHOOK_VERIFY_TOKEN"),
    appSecret: optional("WHATSAPP_APP_SECRET"),
  },

  mpesa: {
    consumerKey: optional("MPESA_CONSUMER_KEY"),
    consumerSecret: optional("MPESA_CONSUMER_SECRET"),
    shortcode: optional("MPESA_SHORTCODE"),
    passkey: optional("MPESA_PASSKEY"),
    callbackUrl: optional("MPESA_CALLBACK_URL"),
    callbackSecret: optional("MPESA_CALLBACK_SECRET"),
  },

  airtel: {
    clientId: optional("AIRTEL_CLIENT_ID"),
    clientSecret: optional("AIRTEL_CLIENT_SECRET"),
    baseUrl: optional("AIRTEL_BASE_URL", "https://openapi.airtel.africa"),
    callbackUrl: optional("AIRTEL_CALLBACK_URL"),
    callbackSecret: optional("AIRTEL_CALLBACK_SECRET"),
  },

  tigo: {
    billerCode: optional("TIGO_BILLER_CODE"),
    billerPin: optional("TIGO_BILLER_PIN"),
    baseUrl: optional("TIGO_BASE_URL"),
    callbackUrl: optional("TIGO_CALLBACK_URL"),
  },

  // NextSMS API v2 (messaging-service.co.tz)
  nextsms: {
    apiToken: optional("NEXTSMS_API_TOKEN", ""),
    baseUrl: optional("NEXTSMS_BASE_URL", "https://messaging-service.co.tz/api"),
    senderId: optional("NEXTSMS_SENDER_ID", "Entroncards"),
    senderIds: (
      optional("NEXTSMS_SENDER_IDS", "Entroncards,SENDOFF,HARUSI,KIKAO,MICHANGO")
        .split(",")
        .map((senderId) => senderId.trim())
        .filter(Boolean)
    ),
    whatsappAccount: optional("NEXTSMS_WHATSAPP_ACCOUNT", "Entron cards"),
    whatsappAccounts: (
      optional("NEXTSMS_WHATSAPP_ACCOUNTS", "Entron cards")
        .split(",")
        .map((account) => account.trim())
        .filter(Boolean)
    ),
    whatsappTemplate: optional("NEXTSMS_WHATSAPP_TEMPLATE", "wedding_invitation"),
    whatsappTemplates: (
      optional("NEXTSMS_WHATSAPP_TEMPLATES", "wedding_invitation,weddinginvitation")
        .split(",")
        .map((template) => template.trim())
        .filter(Boolean)
    ),
    whatsappMessageParameter: optional("NEXTSMS_WHATSAPP_MESSAGE_PARAMETER", "var1"),
    whatsappTemplateBody: optional(
      "NEXTSMS_WHATSAPP_TEMPLATE_BODY",
      "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini"
    ),
    whatsappTemplateButtons: (
      optional("NEXTSMS_WHATSAPP_TEMPLATE_BUTTONS", "Yes, I will attend,Maybe / Not sure")
        .split(",")
        .map((button) => button.trim())
        .filter(Boolean)
    ),
    whatsappTemplateOptions: (() => {
      const configuredTemplateOptions = optional("NEXTSMS_WHATSAPP_TEMPLATE_OPTIONS", "");
      if (configuredTemplateOptions) {
        try {
          const parsed = JSON.parse(configuredTemplateOptions);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          console.warn("[config] NEXTSMS_WHATSAPP_TEMPLATE_OPTIONS must contain valid JSON");
        }
      }
      const names = (
        optional("NEXTSMS_WHATSAPP_TEMPLATES", "wedding_invitation,weddinginvitation")
          .split(",")
          .map((template) => template.trim())
          .filter(Boolean)
      );
      if (!names.includes("Mwaliko i")) names.push("Mwaliko i");
      const body = optional(
        "NEXTSMS_WHATSAPP_TEMPLATE_BODY",
        "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini"
      );
      const buttons = (
        optional("NEXTSMS_WHATSAPP_TEMPLATE_BUTTONS", "Yes, I will attend,Maybe / Not sure")
          .split(",")
          .map((button) => button.trim())
          .filter(Boolean)
      );
      return names.map((name) => {
        if (name === "Mwaliko i") {
          return {
            name,
            body: "Habari {mgeni}\n\nTafadhali pokea mwaliko wa {tukio}, Itakayofanyika {tarehe}, {starting} mpaka {Ending}.\n\nTafadhali bofya chaguo mojawapo hapo chini kuthibitisha ushiriki\n\nKaribu Sana!",
            buttons: [],
            headerImage: true,
            placeholders: ["mgeni", "tukio", "tarehe", "starting", "Ending"],
          };
        }
        return {
          name,
          body,
          buttons,
          headerImage: optional("NEXTSMS_WHATSAPP_HEADER_IMAGE", "true").toLowerCase() === "true",
        };
      });
    })(),
    whatsappHeaderImage: optional("NEXTSMS_WHATSAPP_HEADER_IMAGE", "true").toLowerCase() === "true",
  },

  storage: {
    type: storageType,
    uploadDir: optional("UPLOAD_DIR", "./uploads"),
    supabaseUrl: optional("SUPABASE_URL"),
    supabaseServiceRoleKey: optional("SUPABASE_SERVICE_ROLE_KEY"),
    publicBucket: optional("SUPABASE_PUBLIC_BUCKET", "entron-public"),
    privateBucket: optional("SUPABASE_PRIVATE_BUCKET", "entron-private"),
  },
} as const;
