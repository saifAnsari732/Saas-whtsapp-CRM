import { NextResponse } from 'next/server';
import { getMediaUrl, downloadMedia } from '@/lib/whatsapp/meta-api';
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { decrypt } from '@/lib/whatsapp/encryption';
import { getAdminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mediaId: string }> }
) {
  try {
    const { mediaId } = await params;

    if (!mediaId) {
      return NextResponse.json(
        { error: 'Media ID is required' },
        { status: 400 }
      );
    }

    // 1. Resolve Authenticated Account Context
    const accCtx = await getAccountContext(request as any);
    if (!accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const accountId = accCtx.accountId || accCtx.user.uid;

    // 2. Fetch WhatsApp config strictly for this authenticated account
    const config = await getWhatsAppConfigForAccount(accountId);

    // 3. Direct Firestore lookup fallback for this account if needed
    let accessToken = config?.decrypted_access_token || config?.access_token || '';
    if (!accessToken) {
      try {
        const fDb = getAdminDb();
        if (fDb) {
          const docSnap = await fDb.collection('whatsapp_configs').doc(accountId).get();
          if (docSnap.exists) {
            const raw = docSnap.data();
            const rawToken = raw?.access_token || raw?.accessToken || '';
            if (rawToken.startsWith('EAA')) {
              accessToken = rawToken;
            } else if (rawToken) {
              try {
                accessToken = decrypt(rawToken);
              } catch {
                accessToken = rawToken;
              }
            }
          }
        }
      } catch {}
    }

    // 4. Environment fallback if available
    if (!accessToken && (process.env.permanent_token || process.env.PERMANENT_TOKEN)) {
      accessToken = (process.env.permanent_token || process.env.PERMANENT_TOKEN)!;
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: 'WhatsApp is not configured for media retrieval' },
        { status: 400 }
      );
    }

    // 5. Get the download URL from Meta Graph API
    const mediaInfo = await getMediaUrl({ mediaId, accessToken });

    // 6. Download the binary data from Meta CDN
    const { buffer, contentType } = await downloadMedia({
      downloadUrl: mediaInfo.url,
      accessToken,
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType || mediaInfo.mimeType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch (error: any) {
    console.error('Error in WhatsApp media GET:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch media' },
      { status: 500 }
    );
  }
}
