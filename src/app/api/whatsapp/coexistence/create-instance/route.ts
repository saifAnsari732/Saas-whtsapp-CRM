import { NextResponse } from "next/server";
import { connectToWhatsApp, getStatus, cleanUserSession } from "@/lib/whatsapp/baileys";
import QRCode from "qrcode";
import { getCoexistenceUser } from "@/lib/whatsapp/coexistence-auth";

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { userId } = await getCoexistenceUser(request);

    // If an authenticated connection is already live, return open state
    const current = getStatus(userId);
    if (current.status === "connected" && current.user) {
      return NextResponse.json({
        success: true,
        state: "open",
        status: "open",
        qr: null,
        user: current.user,
        message: "Already connected to WhatsApp",
      });
    }

    // Since the user is explicitly requesting a new QR code and is not connected,
    // clean any previous stale/broken credentials and locks so Baileys generates a fresh QR code
    cleanUserSession(userId);

    // Start fresh Baileys connection
    await connectToWhatsApp(userId);

    // Wait for QR code to generate (up to 15 seconds) to prevent returning null too early
    let currentStatus = getStatus(userId);
    let attempts = 0;
    while (!currentStatus.qr && currentStatus.status !== 'connected' && attempts < 30) {
      await new Promise(resolve => setTimeout(resolve, 500));
      currentStatus = getStatus(userId);
      attempts++;
    }

    let base64Qr = null;
    if (currentStatus.qr) {
      base64Qr = await QRCode.toDataURL(currentStatus.qr);
    }

    const normalizedState =
      currentStatus.status === "connected"
        ? "open"
        : base64Qr
          ? "waiting_scan"
          : currentStatus.status;

    return NextResponse.json({
      success: true,
      state: normalizedState,
      status: normalizedState,
      qr: base64Qr,
      data: {
        qrcode: {
          base64: base64Qr
        }
      }
    });
  } catch (error: any) {
    console.error("Native Baileys Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
