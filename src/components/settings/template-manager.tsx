'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  AlertCircle,
  X,
  Pencil,
  RotateCcw,
  Upload,
  MessageSquare,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  uploadAccountMedia,
  MEDIA_MAX_BYTES_BY_KIND,
} from '@/lib/storage/upload-media';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';
import { SettingsPanelHead } from './settings-panel-head';
import { TemplatePreview } from './template-preview';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  MessageTemplate,
  TemplateButton,
  TemplateSampleValues,
} from '@/types';
import { templateStatusConfig } from '@/lib/template-status';
import { sanitizeTemplatePhoneNumber } from '@/lib/whatsapp/phone-utils';
import {
  extractVariableIndices,
  TEMPLATE_LIMITS,
} from '@/lib/whatsapp/template-validators';

const CATEGORIES = ['Marketing', 'Utility', 'Authentication'] as const;
type HeaderFormat = 'none' | 'text' | 'image' | 'video' | 'document' | 'audio' | 'location';
const HEADER_FORMATS: HeaderFormat[] = ['none', 'text', 'image', 'video', 'document', 'audio', 'location'];

const categoryColors: Record<string, string> = {
  Marketing: 'bg-purple-600/20 text-purple-400 border-purple-600/30',
  Utility: 'bg-blue-600/20 text-blue-400 border-blue-600/30',
  Authentication: 'bg-amber-600/20 text-amber-400 border-amber-600/30',
};

interface TemplateFormData {
  name: string;
  category: MessageTemplate['category'];
  template_type: 'STANDARD' | 'CAROUSEL';
  language: string;
  header_format: HeaderFormat;
  header_content: string;
  header_media_url: string;
  header_sample: string;
  body_text: string;
  body_samples: string[];
  footer_text: string;
  buttons: TemplateButton[];
  cards: { header_format: 'IMAGE' | 'VIDEO'; header_media_url: string; body_text: string }[];
  ui_template_type: string;
}

const emptyForm: TemplateFormData = {
  name: 'my_template',
  category: 'Marketing',
  template_type: 'STANDARD',
  language: 'en_US',
  header_format: 'none',
  header_content: '',
  header_media_url: '',
  header_sample: '',
  body_text: 'Hello {{1}}, your order {{2}} has been confirmed! 🎉',
  body_samples: ['John', 'ORD-1234'],
  footer_text: 'Reply STOP to unsubscribe',
  buttons: [
    { type: 'QUICK_REPLY', text: 'Track Order' },
    { type: 'URL', text: 'View Details', url: 'https://example.com/orders/{{1}}', example: 'https://example.com/orders/12345' },
  ],
  cards: [],
  ui_template_type: 'Text Template',
};

const COMMON_LANGUAGE_CODES = [
  'en_US',
  'en_GB',
  'en',
  'es',
  'es_ES',
  'es_MX',
  'fr',
  'fr_FR',
  'de',
  'it',
  'pt_BR',
  'pt_PT',
  'nl',
  'pl',
  'ru',
  'tr',
  'lt',
];

function emptyButton(type: TemplateButton['type']): TemplateButton {
  switch (type) {
    case 'QUICK_REPLY':
      return { type: 'QUICK_REPLY', text: 'Quick Reply' };
    case 'URL':
      return { type: 'URL', text: 'Visit Website', url: 'https://example.com' };
    case 'PHONE_NUMBER':
      return { type: 'PHONE_NUMBER', text: 'Call Now', phone_number: '' };
    case 'COPY_CODE':
      return { type: 'COPY_CODE', text: 'Copy Code', example: 'PROMO10' };
  }
}

export function TemplateManager() {
  const t = useTranslations('Settings.templates');
  const supabase = createClient();
  const { user, accountId, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [form, setForm] = useState<TemplateFormData>(emptyForm);
  // Non-null when the dialog is editing an existing row — switches the
  // submit handler from POST /submit to PATCH /[id] and changes the
  // dialog title + CTA. Set to the template id to pre-fill from a row.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Template selected for the confirm-delete dialog. The destructive
  // action goes through this two-step so a slip on the trash icon
  // doesn't take the template off Meta as well as locally.
  const [templateToDelete, setTemplateToDelete] =
    useState<MessageTemplate | null>(null);
  // Header-image upload (issue #230). Uploads to the account-scoped
  // chat-media bucket and stores the public URL in header_media_url; the
  // submit route turns that into a Meta Resumable-Upload handle.
  const [uploadingHeader, setUploadingHeader] = useState(false);
  const [uploadingCardIdx, setUploadingCardIdx] = useState<number | null>(null);
  const headerFileRef = useRef<HTMLInputElement>(null);

  // Body variable indices — `[1, 2, 3]` for "{{1}} {{2}} {{3}}". We
  // re-run the extractor on every render to keep the sample-value rows
  // in sync with what the user typed.
  const bodyVarCount = useMemo(
    () => extractVariableIndices(form.body_text).length,
    [form.body_text],
  );
  const headerVarCount = useMemo(
    () =>
      form.header_format === 'text'
        ? extractVariableIndices(form.header_content).length
        : 0,
    [form.header_format, form.header_content],
  );

  // Resize body_samples so it always has exactly bodyVarCount entries.
  // (We mutate via setForm in an effect so React owns the state.)
  useEffect(() => {
    setForm((prev) => {
      if (prev.body_samples.length === bodyVarCount) return prev;
      const next = prev.body_samples.slice(0, bodyVarCount);
      while (next.length < bodyVarCount) next.push('');
      return { ...prev, body_samples: next };
    });
  }, [bodyVarCount]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetchTemplates(user.id, accountId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, accountId]);

  const hasPendingTemplate = useMemo(
    () => templates.some((tmpl) => (tmpl.status || '').toUpperCase() === 'PENDING'),
    [templates],
  );

  // Automatically poll Meta every 15s while any template is PENDING so status
  // flips to APPROVED / REJECTED without requiring a manual "Sync from Meta" click.
  useEffect(() => {
    if (!user || !hasPendingTemplate || syncing) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch('/api/whatsapp/templates/sync', { method: 'POST' });
        if (!res.ok || cancelled) return;
        await fetchTemplates(user.id, accountId || undefined, true);
      } catch {
        // Silent background poll — manual "Sync from Meta" surfaces errors explicitly.
      }
    };

    const timer = setInterval(poll, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, accountId, hasPendingTemplate, syncing]);

  async function fetchTemplates(_userId?: string, accId?: string, silent = false) {
    try {
      if (!silent) setLoading(true);
      const res = await fetch('/api/whatsapp/templates');
      const result = await res.json();
      if (res.ok && Array.isArray(result.templates) && result.templates.length > 0) {
        setTemplates(result.templates);
        return;
      }
      let query = supabase.from('message_templates').select('*');
      if (accId) {
        query = query.eq('account_id', accId);
      }
      const { data } = await query.order('created_at', { ascending: false });
      setTemplates(data || []);
    } catch (err) {
      console.error('Failed to fetch templates:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  function buildSubmitPayload() {
    const sample_values: TemplateSampleValues = {};
    if (form.body_samples.some((v) => v.trim())) {
      sample_values.body = form.body_samples.map((v) => v.trim());
    }
    if (form.header_format === 'text' && form.header_sample.trim()) {
      sample_values.header = [form.header_sample.trim()];
    }

    return {
      id: editingId || undefined,
      name: form.name.trim(),
      category: form.category,
      language: form.language.trim() || 'en_US',
      header_type: form.template_type === 'CAROUSEL' 
        ? 'CAROUSEL' 
        : (form.header_format === 'none' ? undefined : form.header_format),
      header_content:
        form.header_format === 'text' && form.template_type !== 'CAROUSEL' ? form.header_content.trim() : undefined,
      header_media_url:
        form.header_format !== 'none' && form.header_format !== 'text' && form.template_type !== 'CAROUSEL'
          ? form.header_media_url.trim() || undefined
          : undefined,
      body_text: form.body_text.trim(),
      footer_text: form.template_type === 'CAROUSEL' ? undefined : (form.footer_text.trim() || undefined),
      buttons:
        form.buttons.length > 0
          ? form.buttons.map((b) =>
              b.type === 'PHONE_NUMBER' && b.phone_number
                ? { ...b, phone_number: sanitizeTemplatePhoneNumber(b.phone_number) }
                : b,
            )
          : undefined,
      cards: form.template_type === 'CAROUSEL' && form.cards.length > 0 ? form.cards.map(c => ({
        header_format: c.header_format,
        header_media_url: c.header_media_url.trim() || undefined,
        body_text: c.body_text.trim(),
      })) : undefined,
      sample_values:
        Object.keys(sample_values).length > 0 ? sample_values : undefined,
    };
  }

  function openEdit(template: MessageTemplate) {
    const validId = template.id || template.meta_template_id || (template as any).docId || template.name;
    const isCarouselTemplate =
      (template.header_type || '').toUpperCase() === 'CAROUSEL' ||
      (Array.isArray(template.cards) && template.cards.length > 0);
    setEditingId(validId ? String(validId) : null);
    setForm({
      name: template.name,
      category: template.category,
      template_type: isCarouselTemplate ? 'CAROUSEL' : 'STANDARD',
      language: template.language || 'en_US',
      header_format: (isCarouselTemplate ? 'none' : ((template.header_type || 'none').toLowerCase())) as HeaderFormat,
      header_content: template.header_content ?? '',
      header_media_url: template.header_media_url ?? '',
      header_sample: template.sample_values?.header?.[0] ?? '',
      body_text: template.body_text,
      body_samples: template.sample_values?.body ?? [],
      footer_text: template.footer_text ?? '',
      buttons: (template.buttons ?? []).map((b) =>
        b.type === 'PHONE_NUMBER' && b.phone_number
          ? { ...b, phone_number: sanitizeTemplatePhoneNumber(b.phone_number) }
          : b,
      ),
      cards: Array.isArray(template.cards)
        ? template.cards.map((c: any) => ({
            header_format: (c?.header_format || 'IMAGE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE',
            header_media_url: c?.header_media_url ?? '',
            body_text: c?.body_text ?? '',
          }))
        : [],
      ui_template_type: isCarouselTemplate
        ? 'Text + Carousel'
        : template.header_type?.toLowerCase() === 'image'
        ? 'Text + Image'
        : template.header_type?.toLowerCase() === 'video'
        ? 'Text + Video'
        : template.header_type?.toLowerCase() === 'document'
        ? 'Text + Document'
        : 'Text Template',
    });
    setDialogOpen(true);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  async function handleSubmit() {
    // AUTHENTICATION is blocked by the persistent banner + disabled
    // submit button; this is a defensive second line of defense.
    if (form.category === 'Authentication') return;
    try {
      setSubmitting(true);
      const isEdit = Boolean(editingId && editingId !== 'null' && editingId !== 'undefined');
      const url = isEdit
        ? `/api/whatsapp/templates/${encodeURIComponent(editingId!)}`
        : '/api/whatsapp/templates/submit';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSubmitPayload()),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || `${isEdit ? 'Edit' : 'Submit'} failed (HTTP ${res.status})`,
        );
      }
      // Refresh first, then close — re-opening the dialog
      // immediately should not show a stale list.
      if (user) await fetchTemplates(user.id);
      toast.success(
        data.dry_run
          ? isEdit
            ? t('toastSaveEditDry')
            : t('toastSaveNewDry')
          : isEdit
            ? t('toastSubmitEditSuccess')
            : t('toastSubmitNewSuccess'),
      );
      setDialogOpen(false);
      setForm(emptyForm);
      setEditingId(null);
    } catch (err) {
      console.error('Submit error:', err);
      toast.error(err instanceof Error ? err.message : t('toastSubmitFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncFromMeta() {
    if (!user) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/whatsapp/templates/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Sync failed (HTTP ${res.status})`);
      }
      toast.success(
        t('toastSyncCount', { total: data.total }) +
          (data.inserted || data.updated
            ? t('toastSyncDetails', { inserted: data.inserted, updated: data.updated })
            : ''),
      );
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        const preview = data.errors.slice(0, 3).map(
          (e: { name: string; language: string; message: string }) =>
            `${e.name} (${e.language})`,
        );
        const suffix =
          data.errors.length > 3 ? `, +${data.errors.length - 3} more` : '';
        toast.error(t('toastSyncFailed', { preview: preview.join(', ') + suffix }));
      }
      if (data.truncated) {
        // Use error (not warning) so the message survives long
        // enough to read — sonner's `warning` auto-dismisses on
        // the same short timer as `success`.
        toast.error(
          t('toastSyncTruncated'),
          { duration: 10000 },
        );
      }
      await fetchTemplates(user.id);
    } catch (err) {
      console.error('Template sync error:', err);
      toast.error(err instanceof Error ? err.message : t('toastSyncError'));
    } finally {
      setSyncing(false);
    }
  }

  async function confirmDelete() {
    const target = templateToDelete;
    if (!target || deletingId) return;
    setDeletingId(target.id);
    try {
      // Route handler scopes the Meta delete via hsm_id (so sibling
      // language variants survive) and falls through to remove the
      // local row. Local-only rows skip the Meta call.
      const res = await fetch(`/api/whatsapp/templates/${target.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Delete failed (HTTP ${res.status})`);
      }
      toast.success(t('toastDeleteSuccess'));
      setTemplates((prev) => prev.filter((t) => t.id !== target.id));
      setTemplateToDelete(null);
    } catch (err) {
      console.error('Delete error:', err);
      toast.error(err instanceof Error ? err.message : t('toastDeleteError'));
    } finally {
      setDeletingId(null);
    }
  }

  // The patch type unions every field across button variants. The
  // conditional rendering below ensures only fields valid for the
  // current button's `type` reach this function, so the runtime
  // assertion + per-type spread preserves discriminated-union
  // invariants without forcing every call site to thread the type
  // through generics (which TS can't infer from a partial literal).
  type ButtonPatch = {
    text?: string;
    url?: string;
    phone_number?: string;
    example?: string;
  };
  function updateButton(index: number, patch: ButtonPatch) {
    setForm((prev) => {
      const current = prev.buttons[index];
      if (!current) return prev;
      const next = [...prev.buttons];
      // Per-variant spread keeps the discriminant pinned. Switch
      // exhaustiveness is enforced by TypeScript.
      switch (current.type) {
        case 'QUICK_REPLY':
          next[index] = {
            ...current,
            ...(patch.text !== undefined && { text: patch.text }),
          };
          break;
        case 'URL':
          next[index] = {
            ...current,
            ...(patch.text !== undefined && { text: patch.text }),
            ...(patch.url !== undefined && { url: patch.url }),
            ...(patch.example !== undefined && { example: patch.example }),
          };
          break;
        case 'PHONE_NUMBER':
          next[index] = {
            ...current,
            ...(patch.text !== undefined && { text: patch.text }),
            ...(patch.phone_number !== undefined && {
              phone_number: patch.phone_number,
            }),
          };
          break;
        case 'COPY_CODE':
          next[index] = {
            ...current,
            ...(patch.text !== undefined && { text: patch.text }),
            ...(patch.example !== undefined && { example: patch.example }),
          };
          break;
      }
      return { ...prev, buttons: next };
    });
  }

  function changeButtonType(index: number, type: TemplateButton['type']) {
    setForm((prev) => {
      const next = [...prev.buttons];
      next[index] = emptyButton(type);
      return { ...prev, buttons: next };
    });
  }

  function removeButton(index: number) {
    setForm((prev) => ({
      ...prev,
      buttons: prev.buttons.filter((_, i) => i !== index),
    }));
  }

  function addButton() {
    const maxAllowed =
      form.template_type === 'CAROUSEL' ? 3 : TEMPLATE_LIMITS.maxButtonsTotal;
    if (form.buttons.length >= maxAllowed) {
      if (form.template_type === 'CAROUSEL') {
        toast.error('Carousel cards support up to 3 buttons per card.');
      }
      return;
    }
    setForm((prev) => ({
      ...prev,
      buttons: [...prev.buttons, emptyButton('QUICK_REPLY')],
    }));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  const headerNeedsMedia =
    form.header_format !== 'none' && form.header_format !== 'text';

  async function handleHeaderImageFile(file: File) {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      toast.error(t('toastInvalidImage'));
      return;
    }
    if (file.size > MEDIA_MAX_BYTES_BY_KIND.image) {
      toast.error(
        t('toastImageTooLarge', { size: (file.size / 1024 / 1024).toFixed(1) }),
      );
      return;
    }
    setUploadingHeader(true);
    try {
      const { publicUrl } = await uploadAccountMedia('chat-media', file);
      setForm((f) => ({ ...f, header_media_url: publicUrl }));
      toast.success(t('toastUploadSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('toastUploadFailed'));
    } finally {
      setUploadingHeader(false);
    }
  }

  /**
   * Auto-formats any uploaded Carousel card image into Meta's exact 1200x628
   * (1.91:1 landscape) studio-framed JPEG so WhatsApp never crops product photos.
   */
  async function formatCarouselCardImage(file: File): Promise<File> {
    if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
      return file;
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      const TARGET_W = 1200;
      const TARGET_H = 628;
      const PADDING = 28;
      const canvas = document.createElement('canvas');
      canvas.width = TARGET_W;
      canvas.height = TARGET_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, TARGET_W, TARGET_H);

      const availW = TARGET_W - PADDING * 2;
      const availH = TARGET_H - PADDING * 2;
      const scale = Math.min(availW / img.width, availH / img.height);
      const drawW = Math.round(img.width * scale);
      const drawH = Math.round(img.height * scale);
      const dx = Math.round((TARGET_W - drawW) / 2);
      const dy = Math.round((TARGET_H - drawH) / 2);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
      );
      if (!blob) return file;
      return new File([blob], `carousel-card-${Date.now()}.jpg`, {
        type: 'image/jpeg',
      });
    } catch {
      return file;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleCardImageFile(index: number, file: File) {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      toast.error(t('toastInvalidImage'));
      return;
    }
    if (file.size > MEDIA_MAX_BYTES_BY_KIND.image) {
      toast.error(
        t('toastImageTooLarge', { size: (file.size / 1024 / 1024).toFixed(1) }),
      );
      return;
    }
    setUploadingCardIdx(index);
    try {
      const formattedFile = await formatCarouselCardImage(file);
      const { publicUrl } = await uploadAccountMedia('chat-media', formattedFile);
      setForm((f) => {
        const next = [...f.cards];
        next[index] = { ...next[index], header_media_url: publicUrl };
        return { ...f, cards: next };
      });
      toast.success(t('toastUploadSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('toastUploadFailed'));
    } finally {
      setUploadingCardIdx(null);
    }
  }

  return (
    <section className="animate-in fade-in-50 space-y-4 duration-200">
      <SettingsPanelHead
        title={t('title')}
        description={t('description')}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleSyncFromMeta}
              disabled={syncing}
              title={t('syncTitle')}
            >
              <RefreshCw className={`size-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? t('syncing') : t('syncFromMeta')}
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              {t('newTemplate')}
            </Button>
          </div>
        }
      />

      {templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-muted-foreground text-sm">{t('noTemplates')}</p>
            <p className="text-muted-foreground text-xs mt-1">
              {t('createFirst')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {templates.map((template) => {
            const statusKey = template.status || 'DRAFT';
            const status = templateStatusConfig[statusKey];
            return (
              <Card key={template.id}>
                <CardContent className="flex items-start justify-between pt-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-medium text-foreground">{template.name}</h3>
                      <Badge
                        className={`text-xs border ${categoryColors[template.category] || ''}`}
                      >
                        {template.category}
                      </Badge>
                      <Badge className={`text-xs border ${status.classes}`}>
                        {status.label}
                      </Badge>
                      {template.language && (
                        <span className="text-xs text-muted-foreground uppercase">
                          {template.language}
                        </span>
                      )}
                      {template.quality_score && (
                        <span
                          className={`text-[10px] uppercase font-medium ${
                            template.quality_score === 'GREEN'
                              ? 'text-emerald-400'
                              : template.quality_score === 'YELLOW'
                                ? 'text-yellow-400'
                                : 'text-red-400'
                          }`}
                          title="Meta quality score"
                        >
                          {template.quality_score}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {template.body_text}
                    </p>
                    {template.footer_text && (
                      <p className="text-xs text-muted-foreground italic">
                        {template.footer_text}
                      </p>
                    )}
                    {(template.rejection_reason || template.submission_error) && (
                      <div className="flex items-start gap-1.5 text-xs text-red-400 bg-red-950/20 border border-red-900/40 rounded px-2 py-1.5">
                        <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
                        <span>
                          {template.rejection_reason || template.submission_error}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    {statusKey === 'APPROVED' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(template)}
                        title={t('editTitle')}
                        aria-label={t('editLabel')}
                        className="text-muted-foreground hover:text-primary hover:bg-primary/10 h-8 px-2"
                      >
                        <Pencil className="size-3.5" />
                        {t('edit')}
                      </Button>
                    )}
                    {(statusKey === 'REJECTED' || statusKey === 'PAUSED') && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(template)}
                        title={t('resubmitTitle')}
                        aria-label={t('resubmitLabel')}
                        className="text-muted-foreground hover:text-primary hover:bg-primary/10 h-8 px-2"
                      >
                        <RotateCcw className="size-3.5" />
                        {t('resubmit')}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setTemplateToDelete(template)}
                      disabled={deletingId === template.id}
                      aria-label={
                        template.meta_template_id
                          ? t('deleteMetaLocallyAria')
                          : t('deleteLocallyAria')
                      }
                      title={
                        template.meta_template_id
                          ? t('deleteMetaLocallyTitle')
                          : t('deleteLocallyTitle')
                      }
                      className="text-muted-foreground hover:text-red-400 hover:bg-red-950/30 h-8 w-8"
                    >
                      {deletingId === template.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingId(null);
            setForm(emptyForm);
          }
        }}
      >
        <DialogContent
          className="flex flex-col bg-card border-0 p-0 gap-0 overflow-hidden shadow-2xl sm:rounded-2xl"
          style={{ width: '95vw', maxWidth: '1200px', height: '90vh', maxHeight: '90vh' }}
        >
          <div className="bg-gradient-to-r from-[#00a884] to-[#008069] px-6 py-5 shrink-0 relative overflow-hidden">
            <div className="absolute -right-4 -top-8 opacity-10">
              <MessageSquare className="w-32 h-32" />
            </div>
            <DialogHeader className="relative z-10">
              <DialogTitle className="text-white text-2xl font-bold flex items-center gap-2">
                {editingId ? t('dialogEditTitle') : t('dialogNewTitle')}
              </DialogTitle>
              <DialogDescription className="text-emerald-50 text-sm mt-1">
                {editingId ? t('dialogEditDesc') : t('dialogNewDesc')}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-background">
            {/* Left side: Preview - fixed width */}
            <div className="w-full md:w-[380px] shrink-0 bg-[#f0f2f5] p-5 overflow-y-auto border-r border-border/50">
              <TemplatePreview
                bodyText={form.body_text}
                headerType={form.template_type === 'CAROUSEL' ? 'CAROUSEL' : form.header_format}
                headerMediaUrl={form.header_media_url}
                footerText={form.footer_text}
                buttons={form.buttons}
                cards={form.cards}
              />
            </div>

            {/* Right side: Form - fills remaining space */}
            <div className="flex-1 min-w-0 overflow-y-auto p-6 space-y-4">
              {form.category === 'Authentication' && (
                <div className="flex items-start gap-2 rounded border border-amber-700/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-300 shrink-0">
                  <AlertCircle className="size-4 mt-0.5 shrink-0" />
                  <p>{t.rich('authWarning', { bold: (chunks) => <strong>{chunks}</strong> })}</p>
                </div>
              )}

              <div className="space-y-4">
              <div className="space-y-2">
              <Label className="text-muted-foreground">{t('templateName')}</Label>
              <Input
                placeholder={t('namePlaceholder')}
                value={form.name}
                onChange={(e) => {
                  // WhatsApp only allows lowercase, digits, and underscores.
                  // Auto-format for better UX: convert spaces/hyphens to underscores, lowercase, strip invalid chars.
                  let val = e.target.value.toLowerCase();
                  val = val.replace(/[\s-]/g, '_');
                  val = val.replace(/[^a-z0-9_]/g, '');
                  setForm({ ...form, name: val });
                }}
                disabled={editingId !== null}
                className="bg-muted border-border text-foreground placeholder:text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <p className="text-[11px] text-muted-foreground">
                {editingId
                  ? t('nameFixed')
                  : t('nameHint')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-muted-foreground">{t('category')}</Label>
                <Select
                  value={form.category}
                  onValueChange={(val) =>
                    setForm({
                      ...form,
                      category: val as MessageTemplate['category'],
                    })
                  }
                >
                  <SelectTrigger className="w-full bg-muted border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border">
                    {CATEGORIES.map((cat) => (
                      <SelectItem
                        key={cat}
                        value={cat}
                        className="text-popover-foreground focus:bg-muted focus:text-popover-foreground"
                      >
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-muted-foreground">{t('language')}</Label>
                <Input
                  list="template-language-codes"
                  placeholder="en_US"
                  value={form.language}
                  onChange={(e) =>
                    setForm({ ...form, language: e.target.value })
                  }
                  disabled={editingId !== null}
                  className="bg-muted border-border text-foreground placeholder:text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <datalist id="template-language-codes">
                  {COMMON_LANGUAGE_CODES.map((code) => (
                    <option key={code} value={code} />
                  ))}
                </datalist>
                <p className="text-[11px] text-muted-foreground">
                  {editingId ? (
                    t('langFixed')
                  ) : (
                    <span>{t.rich('langHint', { code: (chunks) => <code>{chunks}</code> })}</span>
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-2 mt-4">
              <Label className="text-muted-foreground">Template Type *</Label>
              <Select
                value={form.ui_template_type}
                onValueChange={(val: string | null) => {
                  const safeVal = val || 'Text Template';
                  let tType: 'STANDARD' | 'CAROUSEL' = 'STANDARD';
                  let hFormat: HeaderFormat = 'none';
                  if (safeVal.includes('Image')) hFormat = 'image';
                  else if (safeVal.includes('Video')) hFormat = 'video';
                  else if (safeVal.includes('Document')) hFormat = 'document';
                  else if (safeVal.includes('Audio')) hFormat = 'audio';
                  else if (safeVal.includes('Location')) hFormat = 'location';
                  else if (safeVal.includes('Carousel')) tType = 'CAROUSEL';
                  
                  setForm({
                    ...form,
                    ui_template_type: safeVal,
                    template_type: tType,
                    header_format: hFormat,
                  });
                }}
              >
                <SelectTrigger className="w-full bg-muted border-border text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border max-h-[300px]">
                  {[
                    'Text Template',
                    'Text + Image',
                    'Text + Document',
                    'Text + Audio',
                    'Text + Video',
                    'Text + Buttons',
                    'Text + Lists',
                    'Text + Poll',
                    'Text + Interactive Buttons (5)',
                    'Text + Carousel',
                    'Text + Contact (vCard)',
                    'Text + Location'
                  ].map((type) => (
                    <SelectItem key={type} value={type} className="text-popover-foreground">
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.template_type === 'STANDARD' && (
              <>
              {form.header_format === 'text' && (
                <div className="space-y-2 mt-2">
                  <Label className="text-muted-foreground">{t('headerTextPlaceholder')}</Label>
                  <Input
                    id="template-header-text"
                    aria-label="Header text"
                    placeholder={t('headerTextPlaceholder')}
                    value={form.header_content}
                    onChange={(e) =>
                      setForm({ ...form, header_content: e.target.value })
                    }
                    maxLength={TEMPLATE_LIMITS.headerTextMaxLength}
                    className="bg-muted border-border text-foreground placeholder:text-muted-foreground"
                  />
                  {headerVarCount > 0 && (
                    <Input
                      id="template-header-sample"
                      aria-label={t('headerSampleAria')}
                      placeholder={t('headerSamplePlaceholder')}
                      value={form.header_sample}
                      onChange={(e) =>
                        setForm({ ...form, header_sample: e.target.value })
                      }
                      className="bg-muted border-border text-foreground placeholder:text-muted-foreground"
                    />
                  )}
                </div>
              )}

              {headerNeedsMedia && (
                <div className="space-y-2 mt-2">
                  {form.header_format === 'image' && (
                    <div className="flex items-center gap-2">
                      <input
                        ref={headerFileRef}
                        type="file"
                        accept="image/jpeg,image/png"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleHeaderImageFile(f);
                          e.target.value = '';
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingHeader}
                        onClick={() => headerFileRef.current?.click()}
                      >
                        {uploadingHeader ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {t('uploadImage')}
                      </Button>
                      <span className="text-[11px] text-muted-foreground">
                        {t('uploadHint')}
                      </span>
                    </div>
                  )}
                  {form.header_format !== 'image' && (
                    <Input
                      placeholder={t('mediaUrlPlaceholder', { format: form.header_format })}
                      value={form.header_media_url}
                      onChange={(e) =>
                        setForm({ ...form, header_media_url: e.target.value })
                      }
                      className="bg-muted border-border text-foreground placeholder:text-muted-foreground"
                    />
                  )}
                  {form.header_format === 'image' && form.header_media_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.header_media_url}
                      alt="Header sample"
                      className="max-h-28 rounded-md border border-border object-contain"
                    />
                  )}
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {form.header_format === 'image'
                      ? t('imageHint')
                      : t('mediaHint')}
                    {form.header_format === 'video' &&
                      t('videoHint')}
                    {form.header_format === 'document' &&
                      t('documentHint')}
                  </p>
                </div>
              )}
              </>
            )}

            <div className="space-y-2 mt-4">
              <Label className="text-muted-foreground">{t('bodyText')}</Label>
              <Textarea
                placeholder={t('bodyPlaceholder')}
                value={form.body_text}
                onChange={(e) =>
                  setForm({ ...form, body_text: e.target.value })
                }
                rows={4}
                maxLength={TEMPLATE_LIMITS.bodyMaxLength}
                className="bg-muted border-border text-foreground placeholder:text-muted-foreground resize-none"
              />
              <p className="text-[11px] text-muted-foreground">
                {t('bodyHint')}
              </p>

              {bodyVarCount > 0 && (
                <div className="space-y-1.5 pt-1">
                  <Label className="text-[11px] text-muted-foreground">
                    {t('sampleValues')}
                  </Label>
                  {form.body_samples.map((val, i) => {
                    const inputId = `template-body-sample-${i}`;
                    return (
                      <Input
                        key={i}
                        id={inputId}
                        aria-label={t('sampleAria', { var: `{{${i + 1}}}` })}
                        placeholder={t('samplePlaceholder', { var: `{{${i + 1}}}` })}
                        value={val}
                        onChange={(e) => {
                          const next = [...form.body_samples];
                          next[i] = e.target.value;
                          setForm({ ...form, body_samples: next });
                        }}
                        className="bg-muted border-border text-foreground placeholder:text-muted-foreground"
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {form.template_type === 'STANDARD' && (
            <div className="space-y-2">
              <Label className="text-muted-foreground">{t('footer')}</Label>
              <Input
                placeholder={t('footerPlaceholder')}
                value={form.footer_text}
                onChange={(e) =>
                  setForm({ ...form, footer_text: e.target.value })
                }
                maxLength={TEMPLATE_LIMITS.footerMaxLength}
                className="bg-muted border-border text-foreground placeholder:text-muted-foreground"
              />
            </div>
            )}

            {form.template_type === 'CAROUSEL' && (
              <div className="space-y-4 bg-muted/20 p-4 rounded-lg border border-border">
                <div className="flex items-center justify-between">
                  <Label className="text-muted-foreground font-semibold">Carousel Cards</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (form.cards.length >= 10) {
                        toast.error('Maximum 10 cards allowed');
                        return;
                      }
                      setForm({
                        ...form,
                        cards: [
                          ...form.cards,
                          { header_format: 'IMAGE', header_media_url: '', body_text: '' },
                        ],
                      });
                    }}
                    className="h-7 text-xs"
                  >
                    <Plus className="size-3 mr-1" /> Add Card
                  </Button>
                </div>
                {form.cards.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Add at least 2 cards for a carousel.</p>
                ) : (
                  <div className="space-y-4">
                    {form.cards.map((card, idx) => (
                      <div key={idx} className="space-y-3 rounded border border-border bg-background p-3 relative">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-2 top-2 h-6 w-6 text-muted-foreground hover:text-destructive"
                          onClick={() => {
                            const next = [...form.cards];
                            next.splice(idx, 1);
                            setForm({ ...form, cards: next });
                          }}
                        >
                          <X className="size-3.5" />
                        </Button>
                        <h4 className="text-sm font-medium">Card {idx + 1}</h4>
                        
                        <div className="space-y-1.5">
                          <Label className="text-xs text-muted-foreground">Header Image (Auto-fitted to 1200×628 WhatsApp Carousel)</Label>
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="file"
                                accept="image/jpeg,image/png"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleCardImageFile(idx, f);
                                  e.target.value = '';
                                }}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={uploadingCardIdx === idx}
                                onClick={(e) => (e.currentTarget.previousElementSibling as HTMLInputElement)?.click()}
                                className="w-full text-xs"
                              >
                                {uploadingCardIdx === idx ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />
                                ) : (
                                  <Upload className="h-3.5 w-3.5 mr-2" />
                                )}
                                Choose Image
                              </Button>
                            </div>
                            {card.header_media_url && (
                              <div className="relative rounded-md overflow-hidden border border-border aspect-[1.91/1] w-full max-w-[260px] bg-white">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={card.header_media_url}
                                  alt={`Card ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="icon"
                                  className="absolute top-1 right-1 h-6 w-6 opacity-80 hover:opacity-100"
                                  onClick={() => {
                                    const next = [...form.cards];
                                    next[idx] = { ...card, header_media_url: '' };
                                    setForm({ ...form, cards: next });
                                  }}
                                >
                                  <X className="size-3" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <div className="space-y-1.5">
                          <Label className="text-xs text-muted-foreground">Card Body Text</Label>
                          <Textarea
                            placeholder="e.g. Executive Office Desk — Flat 20% Off • Free Delivery"
                            value={card.body_text}
                            onChange={(e) => {
                              const next = [...form.cards];
                              next[idx] = { ...card, body_text: e.target.value };
                              setForm({ ...form, cards: next });
                            }}
                            rows={2}
                            maxLength={160}
                            className="bg-muted border-border text-foreground placeholder:text-muted-foreground resize-none text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-muted-foreground">{t('buttons')}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addButton}
                  disabled={
                    form.buttons.length >=
                    (form.template_type === 'CAROUSEL' ? 3 : TEMPLATE_LIMITS.maxButtonsTotal)
                  }
                  className="border-border bg-transparent text-muted-foreground hover:bg-muted h-7 text-xs"
                >
                  <Plus className="size-3" />
                  {t('addButton')}
                </Button>
              </div>
              {form.template_type === 'CAROUSEL' && (
                <p
                  className={`text-[11px] font-medium ${
                    form.buttons.length > 3 ? 'text-red-500 font-semibold' : 'text-amber-600'
                  }`}
                >
                  {form.buttons.length > 3
                    ? `Carousel allows up to 3 buttons per card — please remove ${form.buttons.length - 3} button(s).`
                    : 'Carousel cards support up to 3 buttons per card (Quick Reply, Call Now, Visit Website).'}
                </p>
              )}
              {form.buttons.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  {t('buttonsLimit', { max: TEMPLATE_LIMITS.maxButtonsTotal })}
                </p>
              ) : (
                <div className="space-y-2">
                  {form.buttons.map((btn, i) => (
                    <div
                      key={i}
                      className="space-y-2 rounded border border-border bg-muted/50 p-2"
                    >
                      <div className="flex items-center gap-2">
                        <Select
                          value={btn.type}
                          onValueChange={(val) => {
                            // Same null guard as the Header Select
                            // (per PR 148): @base-ui Select fires
                            // onValueChange(null) on deselect.
                            if (!val) return;
                            changeButtonType(i, val as TemplateButton['type']);
                          }}
                        >
                          <SelectTrigger className="w-40 bg-muted border-border text-foreground h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-popover border-border">
                            <SelectItem
                              value="QUICK_REPLY"
                              className="text-popover-foreground focus:bg-muted focus:text-popover-foreground"
                            >
                              {t('btnQuickReply')}
                            </SelectItem>
                            <SelectItem
                              value="URL"
                              className="text-popover-foreground focus:bg-muted focus:text-popover-foreground"
                            >
                              {t('btnUrl')}
                            </SelectItem>
                            <SelectItem
                              value="PHONE_NUMBER"
                              className="text-popover-foreground focus:bg-muted focus:text-popover-foreground"
                            >
                              {t('btnPhone')}
                            </SelectItem>
                            <SelectItem
                              value="COPY_CODE"
                              className="text-popover-foreground focus:bg-muted focus:text-popover-foreground"
                            >
                              {t('btnCopyCode')}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          placeholder={t('btnLabelPlaceholder')}
                          value={btn.text}
                          maxLength={TEMPLATE_LIMITS.buttonTextMaxLength}
                          onChange={(e) =>
                            updateButton(i, { text: e.target.value })
                          }
                          className="flex-1 bg-muted border-border text-foreground placeholder:text-muted-foreground h-8 text-xs"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeButton(i)}
                          className="text-muted-foreground hover:text-red-400 hover:bg-red-950/30 size-7"
                        >
                          <X className="size-3.5" />
                        </Button>
                      </div>
                      {btn.type === 'URL' && (
                        <div className="space-y-1 pl-1">
                          <Input
                            placeholder={t('urlPlaceholder')}
                            value={btn.url}
                            onChange={(e) =>
                              updateButton(i, { url: e.target.value })
                            }
                            className="bg-muted border-border text-foreground placeholder:text-muted-foreground h-8 text-xs"
                          />
                          {extractVariableIndices(btn.url).length > 0 && (
                            <Input
                              placeholder={t('urlSamplePlaceholder')}
                              value={btn.example ?? ''}
                              onChange={(e) =>
                                updateButton(i, { example: e.target.value })
                              }
                              className="bg-muted border-border text-foreground placeholder:text-muted-foreground h-8 text-xs"
                            />
                          )}
                        </div>
                      )}
                      {btn.type === 'PHONE_NUMBER' && (
                        <div className="space-y-1">
                          <Input
                            placeholder={t('phonePlaceholder') || '+91XXXXXXXXXX or 1800XXXXXXX'}
                            value={btn.phone_number}
                            onChange={(e) => {
                              const val = e.target.value;
                              const digits = val.replace(/\D/g, '');
                              if (/^91(1800|1860)\d*$/.test(digits)) {
                                updateButton(i, { phone_number: digits.slice(2) });
                              } else {
                                updateButton(i, { phone_number: val });
                              }
                            }}
                            onBlur={(e) => {
                              updateButton(i, {
                                phone_number: sanitizeTemplatePhoneNumber(e.target.value),
                              });
                            }}
                            className="bg-muted border-border text-foreground placeholder:text-muted-foreground h-8 text-xs font-mono"
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Supports India (+91XXXXXXXXXX), Saudi (+9665XXXXXXXX), UAE (+9715XXXXXXXX) &amp; Toll-Free (1800 / 1860).
                          </p>
                        </div>
                      )}
                      {btn.type === 'COPY_CODE' && (
                        <Input
                          placeholder={t('codePlaceholder')}
                          value={btn.example}
                          onChange={(e) =>
                            updateButton(i, { example: e.target.value })
                          }
                          className="bg-muted border-border text-foreground placeholder:text-muted-foreground h-8 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-popover">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              className="border-border text-muted-foreground hover:bg-muted"
            >
              {t('cancel')}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || form.category === 'Authentication'}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {editingId ? t('saving') : t('submitting')}
                </>
              ) : editingId ? (
                t('saveResubmit')
              ) : (
                t('submitApproval')
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm-delete dialog. Surfacing the meta_template_id case
          separately so users understand a real Meta delete is happening,
          not just a local cleanup. */}
      <Dialog
        open={templateToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTemplateToDelete(null);
        }}
      >
        <DialogContent className="bg-popover border-border sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-popover-foreground">{t('deleteDialogTitle')}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {templateToDelete?.meta_template_id
                ? t('deleteMetaDesc', { name: templateToDelete.name })
                : t('deleteLocalDesc', { name: templateToDelete?.name || '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="bg-popover border-border">
            <Button
              variant="outline"
              onClick={() => setTemplateToDelete(null)}
              disabled={deletingId !== null}
              className="border-border text-muted-foreground hover:bg-muted"
            >
              {t('cancel')}
            </Button>
            <Button
              onClick={confirmDelete}
              disabled={deletingId !== null}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deletingId !== null ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {t('deleting')}
                </>
              ) : (
                t('delete')
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
