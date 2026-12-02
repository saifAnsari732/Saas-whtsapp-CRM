import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { decrypt } from '@/lib/whatsapp/encryption'
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config'
import { normalizeStatus } from '@/lib/whatsapp/template-status-normalize'
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin'
import { getAccountContext } from '@/lib/firebase/auth-helper'
import type { TemplateButton, TemplateSampleValues } from '@/types'
import { sanitizeTemplatePhoneNumber } from '@/lib/whatsapp/phone-utils'

/**
 * Sync message templates from Meta → local message_templates table.
 *
 * The local catalog stores Meta's status enum verbatim (APPROVED /
 * PENDING / REJECTED / PAUSED / DISABLED / IN_APPEAL / PENDING_DELETION)
 * so the edit / resubmit / delete flows can distinguish recoverable
 * states (PAUSED) from terminal ones (DISABLED) and so webhook events
 * land 1:1 without a translation table.
 *
 * Locally-created templates (no Meta counterpart) are NOT deleted —
 * they remain visible so the user can notice drift and clean up.
 */

const META_API_VERSION = 'v21.0'
const META_API_BASE = `https://graph.facebook.com/${META_API_VERSION}`

interface MetaButton {
  type: string
  text: string
  url?: string
  phone_number?: string
  example?: string[] | string
}

interface MetaTemplateComponent {
  type: string
  text?: string
  format?: string
  buttons?: MetaButton[]
  cards?: Record<string, unknown>[]
  example?: {
    header_text?: string[]
    header_handle?: string[]
    body_text?: string[][]
  }
}

interface MetaTemplate {
  id: string
  name: string
  language: string
  status: string
  category: string
  components?: MetaTemplateComponent[]
  quality_score?: { score?: string } | string
}

function normalizeCategory(
  meta: string,
): 'Marketing' | 'Utility' | 'Authentication' {
  const upper = meta.toUpperCase()
  if (upper === 'UTILITY') return 'Utility'
  if (upper === 'AUTHENTICATION') return 'Authentication'
  return 'Marketing'
}

function normalizeQualityScore(
  raw: MetaTemplate['quality_score'],
): 'GREEN' | 'YELLOW' | 'RED' | null {
  const score =
    typeof raw === 'string' ? raw : raw?.score ? String(raw.score) : null
  if (!score) return null
  const upper = score.toUpperCase()
  return upper === 'GREEN' || upper === 'YELLOW' || upper === 'RED'
    ? (upper as 'GREEN' | 'YELLOW' | 'RED')
    : null
}

function parseButtons(metaButtons: MetaButton[] | undefined): TemplateButton[] {
  if (!metaButtons?.length) return []
  const out: TemplateButton[] = []
  for (const b of metaButtons) {
    switch (b.type?.toUpperCase()) {
      case 'QUICK_REPLY':
        out.push({ type: 'QUICK_REPLY', text: b.text })
        break
      case 'URL':
        out.push({
          type: 'URL',
          text: b.text,
          url: b.url ?? '',
          example: Array.isArray(b.example) ? b.example[0] : b.example,
        })
        break
      case 'PHONE_NUMBER':
        out.push({
          type: 'PHONE_NUMBER',
          text: b.text,
          phone_number: sanitizeTemplatePhoneNumber(b.phone_number ?? ''),
        })
        break
      case 'COPY_CODE':
        out.push({
          type: 'COPY_CODE',
          text: b.text,
          example: Array.isArray(b.example) ? b.example[0] ?? '' : b.example ?? '',
        })
        break
      // OTP, FLOW, etc — out of scope for v1; drop silently.
    }
  }
  return out
}

function extractSampleValues(
  body: MetaTemplateComponent | undefined,
  header: MetaTemplateComponent | undefined,
): TemplateSampleValues | null {
  // Meta returns body_text as a 2D array — one row per example set.
  // We take the first row (most templates have exactly one).
  const bodySample = body?.example?.body_text?.[0]
  const headerSample = header?.example?.header_text
  if (!bodySample?.length && !headerSample?.length) return null
  const sv: TemplateSampleValues = {}
  if (bodySample?.length) sv.body = bodySample
  if (headerSample?.length) sv.header = headerSample
  return sv
}

function toValidUUID(str: string): string {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (uuidRegex.test(str)) return str
  const hex = Array.from(new TextEncoder().encode(str))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .padEnd(32, '0')
    .slice(0, 32)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export async function POST(request: Request) {
  try {
    const accCtx = await getAccountContext(request as any)
    let user = accCtx?.user
    let accountId = accCtx?.accountId

    if (!user) {
      try {
        const supabase = await createClient()
        const { data: { user: sbUser } } = await supabase.auth.getUser()
        if (sbUser) {
          user = { uid: sbUser.id, email: sbUser.email || undefined }
          const { data: profile } = await supabase
            .from('profiles')
            .select('account_id')
            .eq('user_id', sbUser.id)
            .maybeSingle()
          accountId = profile?.account_id || `acct-${sbUser.id}`
        }
      } catch (sbAuthErr) {
        console.warn('[whatsapp/templates/sync] Supabase auth fallback error:', sbAuthErr)
      }
    }

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!accountId) {
      accountId = `acct-${user.uid}`
    }

    const db = getAdminDb()
    let config: any = await getWhatsAppConfigForAccount(accountId)

    // 1b. Extra Firestore lookup paths (user.uid fallback)
    if (!config) {
      try {
        let fsDoc = await db.collection('whatsapp_configs').doc(accountId).get()
        if (!fsDoc.exists && user.uid) {
          fsDoc = await db.collection('whatsapp_configs').doc(user.uid).get()
        }
        if (fsDoc.exists) {
          config = fsDoc.data()
        } else {
          const nestedFsDoc = await db.doc(`accounts/${accountId}/whatsapp_config/config`).get()
          if (nestedFsDoc.exists) {
            config = nestedFsDoc.data()
          }
        }
      } catch (fsErr) {
        console.warn('[whatsapp/templates/sync] Firestore read warning:', fsErr)
      }
    }

    // 2. Read from Supabase fallback
    if (!config) {
      try {
        const supabase = await createClient()
        const { data: sbConfig } = await supabase
          .from('whatsapp_config')
          .select('*')
          .eq('account_id', accountId)
          .maybeSingle()
        if (sbConfig) {
          config = sbConfig
        } else {
          const { data: sbUserConfig } = await supabase
            .from('whatsapp_config')
            .select('*')
            .eq('user_id', user.uid)
            .maybeSingle()
          if (sbUserConfig) config = sbUserConfig
        }
      } catch (sbErr) {
        console.warn('[whatsapp/templates/sync] Supabase read warning:', sbErr)
      }
    }

    const wabaId =
      config?.waba_id ||
      config?.wabaId ||
      process.env.WHATSAPP_WABA_ID ||
      process.env.WhatsAppBusinessaccountID

    const envToken =
      process.env.PERMANENT_TOKEN ||
      process.env.permanent_token ||
      process.env.WHATSAPP_ACCESS_TOKEN ||
      ''

    const rawToken =
      config?.decrypted_access_token ||
      config?.access_token ||
      config?.accessToken ||
      config?.system_user_token ||
      envToken

    if (!rawToken || !wabaId) {
      return NextResponse.json(
        {
          error:
            'WhatsApp Cloud API credentials or WABA ID not found. Please connect your Meta WhatsApp Business account in Settings first.',
        },
        { status: 400 },
      )
    }

    let accessToken = ''
    const trimmedRaw = String(rawToken).trim()
    if (trimmedRaw.startsWith('EAAG') || trimmedRaw.startsWith('EAA')) {
      accessToken = trimmedRaw
    } else {
      try {
        const dec = decrypt(trimmedRaw).trim()
        if (dec && !dec.includes(':')) {
          accessToken = dec
        }
      } catch {
        // Ignore decrypt error and check env fallback below
      }
    }

    if (!accessToken && envToken) {
      const trimmedEnv = envToken.trim()
      if (trimmedEnv.startsWith('EAAG') || trimmedEnv.startsWith('EAA')) {
        accessToken = trimmedEnv
      }
    }

    if (!accessToken) {
      return NextResponse.json(
        {
          error:
            'WhatsApp access token could not be decrypted. Please re-save your Meta Access Token in Settings → WhatsApp.',
        },
        { status: 400 },
      )
    }

    const supabase = await createClient()
    const metaTemplates: MetaTemplate[] = []
    let nextUrl:
      | string
      | null = `${META_API_BASE}/${wabaId}/message_templates?limit=100&fields=id,name,language,status,category,components,quality_score`
    const PAGE_CAP = 20
    let pageCount = 0

    while (nextUrl && pageCount < PAGE_CAP) {
      pageCount++
      const metaRes: Response = await fetch(nextUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })

      if (!metaRes.ok) {
        let metaErr = `Meta API error: ${metaRes.status}`
        try {
          const body = await metaRes.json()
          if (body?.error?.message) metaErr = body.error.message
        } catch {
          // response wasn't JSON — keep the fallback
        }
        return NextResponse.json({ error: metaErr }, { status: 502 })
      }

      const metaBody: {
        data?: MetaTemplate[]
        paging?: { next?: string }
      } = await metaRes.json()
      if (metaBody.data) metaTemplates.push(...metaBody.data)
      nextUrl = metaBody.paging?.next ?? null
    }

    let inserted = 0
    let updated = 0
    const errors: { name: string; language: string; message: string }[] = []

    for (const t of metaTemplates) {
      const body = (t.components ?? []).find((c) => c.type === 'BODY')
      const header = (t.components ?? []).find((c) => c.type === 'HEADER')
      const footer = (t.components ?? []).find((c) => c.type === 'FOOTER')
      const buttons = (t.components ?? []).find((c) => c.type === 'BUTTONS')

      const parsedButtons = parseButtons(buttons?.buttons)
      const sampleValues = extractSampleValues(body, header)

      const carousel = (t.components ?? []).find((c) => c.type === 'CAROUSEL')
      const isCarousel = !!carousel

      // Read existing Firestore doc first so previously uploaded Carousel card URLs
      // are preserved when Meta returns only opaque header_handle tokens.
      const docId = `${accountId}_${t.name}_${t.language}`.replace(/[^a-zA-Z0-9_-]/g, '_')
      const acctDocRef = db
        .collection('accounts')
        .doc(accountId)
        .collection('templates')
        .doc(docId)
      const existingFsSnap = await acctDocRef.get().catch(() => null)
      const existingFsData = existingFsSnap?.exists ? existingFsSnap.data() : null

      // Normalize Carousel cards and extract card-level buttons if top-level buttons are empty
      let normalizedCards: any[] | undefined
      let carouselButtons: TemplateButton[] = []
      if (isCarousel && Array.isArray(carousel.cards)) {
        const existingCards = Array.isArray(existingFsData?.cards) ? existingFsData.cards : []
        normalizedCards = carousel.cards.map((rawCard: any, idx: number) => {
          const comps: MetaTemplateComponent[] = Array.isArray(rawCard?.components) ? rawCard.components : []
          const cHeader = comps.find((c) => c.type === 'HEADER')
          const cBody = comps.find((c) => c.type === 'BODY')
          const cBtns = comps.find((c) => c.type === 'BUTTONS')
          if (idx === 0 && cBtns?.buttons?.length) {
            carouselButtons = parseButtons(cBtns.buttons)
          }
          const prevCard = existingCards[idx]
          const fmt = (cHeader?.format || prevCard?.header_format || 'IMAGE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE'
          const handleVal = cHeader?.example?.header_handle?.[0] || prevCard?.header_handle || null
          const mediaUrl = prevCard?.header_media_url || rawCard?.header_media_url || (typeof handleVal === 'string' && handleVal.startsWith('http') ? handleVal : null)
          return {
            header_format: fmt,
            header_media_url: mediaUrl,
            header_handle: handleVal,
            body_text: cBody?.text ?? rawCard?.body_text ?? prevCard?.body_text ?? '',
          }
        })
      }

      const finalButtons = parsedButtons.length ? parsedButtons : carouselButtons

      const headerFormat = header?.format?.toUpperCase()
      let headerType: string | null = null
      if (isCarousel) {
        headerType = 'carousel'
      } else if (
        headerFormat === 'TEXT' ||
        headerFormat === 'IMAGE' ||
        headerFormat === 'VIDEO' ||
        headerFormat === 'DOCUMENT'
      ) {
        headerType = headerFormat.toLowerCase()
      }

      const row = {
        account_id: accountId,
        user_id: toValidUUID(user.uid),
        name: t.name,
        category: normalizeCategory(t.category),
        language: t.language,
        header_type: headerType,
        header_content: header?.text ?? null,
        header_media_url: existingFsData?.header_media_url ?? null,
        header_handle: header?.example?.header_handle?.[0] ?? null,
        body_text: body?.text ?? '',
        footer_text: footer?.text ?? null,
        buttons: finalButtons.length ? finalButtons : null,
        ...(isCarousel && normalizedCards ? { cards: normalizedCards } : {}),
        sample_values: sampleValues,
        status: normalizeStatus(t.status),
        meta_template_id: t.id,
        quality_score: normalizeQualityScore(t.quality_score),
        submission_error: null,
        rejection_reason: normalizeStatus(t.status) === 'REJECTED' ? (t as any).reason || (t as any).rejected_reason || null : null,
        updated_at: new Date().toISOString(),
      }

      // 1. Primary: write to Firestore (`message_templates` + `accounts/{accountId}/templates`)
      let firestoreSynced = false
      try {
        const fsPayload = cleanForFirestore({ id: docId, ...row })
        await Promise.all([
          db.collection('message_templates').doc(docId).set(fsPayload, { merge: true }),
          acctDocRef.set(fsPayload, { merge: true }),
        ])
        firestoreSynced = true
        if (existingFsSnap?.exists) {
          updated++
        } else {
          inserted++
        }
      } catch (fsErr) {
        const msg = fsErr instanceof Error ? fsErr.message : 'Firestore write failed'
        console.warn('Firestore template sync write warning:', msg)
        errors.push({ name: t.name, language: t.language, message: msg })
      }

      // 2. Best-effort mirror to Supabase (do not fail sync if Supabase schema/env is absent)
      try {
        const { data: existing } = await supabase
          .from('message_templates')
          .select('id')
          .eq('name', t.name)
          .eq('language', t.language)
          .maybeSingle()

        if (existing?.id) {
          let { error: updErr } = await supabase
            .from('message_templates')
            .update(row)
            .eq('id', existing.id)

          if (updErr) {
            const { user_id, ...rowWithoutUserId } = row
            const retryRes = await supabase
              .from('message_templates')
              .update(rowWithoutUserId)
              .eq('id', existing.id)
            updErr = retryRes.error
          }

          if (!updErr && !firestoreSynced) updated++
        } else {
          let { error: insErr } = await supabase
            .from('message_templates')
            .insert(row)

          if (insErr) {
            const { user_id, ...rowWithoutUserId } = row
            const retryRes = await supabase
              .from('message_templates')
              .insert(rowWithoutUserId)
            insErr = retryRes.error
          }

          if (!insErr && !firestoreSynced) inserted++
        }
      } catch (sbSyncErr) {
        console.warn('[whatsapp/templates/sync] Supabase mirror skipped:', sbSyncErr)
      }
    }

    return NextResponse.json({
      success: errors.length === 0,
      total: metaTemplates.length,
      inserted,
      updated,
      errors,
      truncated: pageCount >= PAGE_CAP && nextUrl !== null,
    })
  } catch (error) {
    console.error('Error syncing WhatsApp templates:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to sync templates',
      },
      { status: 500 },
    )
  }
}

