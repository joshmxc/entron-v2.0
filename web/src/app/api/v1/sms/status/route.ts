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
      whatsappTemplateBody: "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini",
      whatsappTemplateButtons: ["Yes, I will attend", "Maybe / Not sure"],
      whatsappTemplateOptions: [
        {
          name: "wedding_invitation",
          body: "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini",
          buttons: ["Yes, I will attend", "Maybe / Not sure"],
          headerImage: true,
        },
        {
          name: "weddinginvitation",
          body: "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini",
          buttons: ["Yes, I will attend", "Maybe / Not sure"],
          headerImage: true,
        },
      ],
      whatsappMessageParameter: "var1",
      whatsappHeaderImage: true,
    },
  });
}
