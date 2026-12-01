import { ImageResponse } from 'next/og';

export const alt = 'Techmine CRM — Official WhatsApp Business API, AI Chatbot & Coexistence Platform';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #020617 0%, #064e3b 55%, #00A884 100%)',
          padding: '64px',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '16px',
                background: '#00A884',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '30px',
                fontWeight: 900,
                color: '#ffffff',
              }}
            >
              T
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '32px', fontWeight: 800, letterSpacing: '-0.02em' }}>
                Techmine CRM
              </span>
              <span style={{ fontSize: '18px', color: '#a7f3d0', fontWeight: 600 }}>
                www.techmine.online
              </span>
            </div>
          </div>

          <div
            style={{
              padding: '10px 22px',
              borderRadius: '999px',
              background: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.25)',
              fontSize: '18px',
              fontWeight: 700,
              color: '#d1fae5',
            }}
          >
            Official Meta Cloud API + QR Coexistence
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '980px' }}>
          <div
            style={{
              fontSize: '58px',
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
            }}
          >
            WhatsApp Business API, AI Chatbots & Bulk Broadcast CRM
          </div>
          <div
            style={{
              fontSize: '24px',
              lineHeight: 1.45,
              color: '#e2e8f0',
              fontWeight: 500,
            }}
          >
            Automate 24/7 sales & support, send WhatsApp OTPs via REST API, and manage multi-agent chats starting at ₹499/month.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          {['Official Meta API', '24/7 AI Auto-Reply', 'Bulk Broadcasts', 'OTP REST API', 'Zero-Fee Coexistence'].map(
            (pill) => (
              <div
                key={pill}
                style={{
                  padding: '10px 20px',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.55)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  fontSize: '18px',
                  fontWeight: 700,
                  color: '#ffffff',
                }}
              >
                {pill}
              </div>
            )
          )}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
