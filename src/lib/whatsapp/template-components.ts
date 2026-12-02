/**
 * Translate our local template row shape into the `components` array
 * shape that Meta's POST /{waba_id}/message_templates endpoint expects.
 *
 * Keep this function pure and JSON-shaped — the submit route and the
 * (future) edit route both call it, and unit tests assert the exact
 * payload by snapshot.
 *
 * Spec reference:
 *   https://developers.facebook.com/docs/whatsapp/business-management-api/message-templates/components
 */

import type { TemplatePayload } from './template-validators';
import { sanitizeTemplatePhoneNumber } from './phone-utils';
import type { TemplateButton } from '@/types';

export interface MetaComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | 'CAROUSEL';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  text?: string;
  buttons?: MetaButtonPayload[];
  cards?: MetaCarouselCard[];
  example?: {
    header_text?: string[];
    header_url?: string[];
    header_handle?: string[];
    body_text?: string[][];
  };
}

export interface MetaCarouselCard {
  components: MetaComponent[];
}

interface MetaButtonPayload {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
  text: string;
  url?: string;
  phone_number?: string;
  example?: string[];
}

function buildHeaderComponent(payload: TemplatePayload): MetaComponent | null {
  const { header_type, header_content, header_media_url, header_handle } = payload;
  if (!header_type) return null;
  const normalizedType = String(header_type).toLowerCase();
  if (normalizedType === 'none' || normalizedType === 'carousel') return null;

  if (normalizedType === 'text') {
    const headerSample = payload.sample_values?.header;
    const component: MetaComponent = {
      type: 'HEADER',
      format: 'TEXT',
      text: header_content,
    };
    if (headerSample && headerSample.length > 0) {
      component.example = { header_text: headerSample };
    }
    return component;
  }

  const format: 'IMAGE' | 'VIDEO' | 'DOCUMENT' =
    normalizedType === 'image'
      ? 'IMAGE'
      : normalizedType === 'video'
        ? 'VIDEO'
        : 'DOCUMENT';
  const component: MetaComponent = { type: 'HEADER', format };
  if (header_handle) {
    component.example = { header_handle: [header_handle] };
  } else if (header_media_url) {
    component.example = { header_url: [header_media_url] };
  }
  return component;
}

function buildBodyComponent(payload: TemplatePayload): MetaComponent {
  const component: MetaComponent = {
    type: 'BODY',
    text: payload.body_text,
  };
  const bodySample = payload.sample_values?.body;
  if (bodySample && bodySample.length > 0) {
    // Meta expects body_text as a 2D array — outer is "examples",
    // inner is the values for each variable. We submit a single
    // example row.
    component.example = { body_text: [bodySample] };
  }
  return component;
}

function buildFooterComponent(payload: TemplatePayload): MetaComponent | null {
  if (!payload.footer_text?.trim()) return null;
  return { type: 'FOOTER', text: payload.footer_text };
}

function buildButtonPayload(b: TemplateButton): MetaButtonPayload {
  switch (b.type) {
    case 'QUICK_REPLY':
      return { type: 'QUICK_REPLY', text: b.text };
    case 'URL': {
      const payload: MetaButtonPayload = {
        type: 'URL',
        text: b.text,
        url: b.url,
      };
      if (b.example) payload.example = [b.example];
      return payload;
    }
    case 'PHONE_NUMBER':
      return {
        type: 'PHONE_NUMBER',
        text: b.text,
        phone_number: sanitizeTemplatePhoneNumber(b.phone_number),
      };
    case 'COPY_CODE':
      return { type: 'COPY_CODE', text: b.text, example: [b.example] };
  }
}

function buildButtonsComponent(payload: TemplatePayload): MetaComponent | null {
  if (!payload.buttons || payload.buttons.length === 0) return null;
  return {
    type: 'BUTTONS',
    buttons: payload.buttons.map(buildButtonPayload),
  };
}

export interface MetaTemplateSubmitPayload {
  name: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  language: string;
  components: MetaComponent[];
}

const CATEGORY_TO_META: Record<
  'Marketing' | 'Utility' | 'Authentication',
  MetaTemplateSubmitPayload['category']
> = {
  Marketing: 'MARKETING',
  Utility: 'UTILITY',
  Authentication: 'AUTHENTICATION',
};

function buildCarouselComponent(payload: TemplatePayload): MetaComponent | null {
  const isCarousel =
    String(payload.header_type || '').toUpperCase() === 'CAROUSEL' ||
    (Array.isArray(payload.cards) && payload.cards.length > 0);
  if (!isCarousel || !payload.cards || payload.cards.length === 0) return null;

  return {
    type: 'CAROUSEL',
    cards: payload.cards.map((card) => {
      const cardComponents: MetaComponent[] = [];
      const resolvedFormat: 'IMAGE' | 'VIDEO' =
        String(card.header_format || '').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE';
      const header: MetaComponent = { type: 'HEADER', format: resolvedFormat };
      if (card.header_handle) {
        header.example = { header_handle: [card.header_handle] };
      } else if (card.header_media_url) {
        header.example = { header_url: [card.header_media_url] };
      }
      cardComponents.push(header);

      if (card.body_text?.trim()) {
        cardComponents.push({ type: 'BODY', text: card.body_text });
      }

      if (payload.buttons && payload.buttons.length > 0) {
        cardComponents.push({
          type: 'BUTTONS',
          buttons: payload.buttons.map(buildButtonPayload),
        });
      }

      return { components: cardComponents };
    }),
  };
}

/**
 * Assemble the full submit payload (name + category + language +
 * components in canonical order: HEADER → BODY → FOOTER → BUTTONS).
 */
export function buildMetaTemplatePayload(
  payload: TemplatePayload,
): MetaTemplateSubmitPayload {
  const components: MetaComponent[] = [];
  const isCarousel =
    String(payload.header_type || '').toUpperCase() === 'CAROUSEL';
  
  if (isCarousel) {
    if (payload.body_text?.trim()) {
      components.push(buildBodyComponent(payload));
    }
    const carousel = buildCarouselComponent(payload);
    if (carousel) components.push(carousel);
  } else {
    const header = buildHeaderComponent(payload);
    if (header) components.push(header);
    components.push(buildBodyComponent(payload));
    const footer = buildFooterComponent(payload);
    if (footer) components.push(footer);
    const buttons = buildButtonsComponent(payload);
    if (buttons) components.push(buttons);
  }

  return {
    name: payload.name,
    category: CATEGORY_TO_META[payload.category],
    language: payload.language,
    components,
  };
}
