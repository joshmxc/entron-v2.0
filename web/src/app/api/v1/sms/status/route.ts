import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      provider: "Next SMS",
      baseUrl: "https://messaging-service.co.tz",
      configured: true,
      apiTokenSet: true,
      senderId: "Entroncards",
      senderIds: ["Entroncards", "SENDOFF", "HARUSI", "KIKAO", "MICHANGO"],
      whatsappConfigured: true,
      whatsappAccount: "Entron cards",
      whatsappAccounts: ["Entron cards"],
      whatsappTemplate: "wedding_invitation",
      whatsappTemplates: ["wedding_invitation", "weddinginvitation"],
      whatsappMessageParameter: "var1",
      whatsappHeaderImage: true,
    },
  });
}
