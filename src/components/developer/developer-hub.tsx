'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { getClientAuth } from '@/lib/firebase/client';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  API_SCOPES,
  SCOPE_DESCRIPTIONS,
  type ApiScope,
} from '@/lib/api-keys/scopes';
import {
  WEBHOOK_EVENTS,
  WEBHOOK_EVENT_DESCRIPTIONS,
  type WebhookEvent,
} from '@/lib/webhooks/events';

interface ApiKeyItem {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  allowed_ips?: string[];
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface WebhookItem {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  last_delivery_at: string | null;
  failure_count: number;
  created_at: string;
}

interface ApiLogItem {
  id: string;
  key_name?: string | null;
  method: string;
  endpoint: string;
  status: number;
  to?: string | null;
  message_type?: string | null;
  duration_ms?: number | null;
  error?: string | null;
  created_at: string;
}

interface TemplateOption {
  name: string;
  language: string;
  category?: string;
  header_type?: string | null;
  header_content?: string | null;
  header_media_url?: string | null;
  body_text?: string;
  footer_text?: string | null;
  buttons?: Array<{
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
    text: string;
    url?: string;
    phone_number?: string;
    example?: string;
  }>;
}

const DEFAULT_SYSTEM_TEMPLATES: TemplateOption[] = [
  {
    name: 'hello_world',
    language: 'en_US',
    category: 'Utility',
    header_type: 'none',
    body_text: 'Welcome and congratulations! This message confirms that your WhatsApp Cloud API integration is live.',
  },
  {
    name: 'otp_verification',
    language: 'en_US',
    category: 'Authentication',
    header_type: 'none',
    body_text: '{{1}} is your verification code. For your security, do not share this OTP with anyone. Valid for 10 minutes.',
    footer_text: 'Security Verification',
    buttons: [
      { type: 'COPY_CODE', text: 'Copy Code', example: '492018' },
    ],
  },
  {
    name: 'order_status_update',
    language: 'en_US',
    category: 'Utility',
    header_type: 'text',
    header_content: 'Order Confirmed ✅',
    body_text: 'Hello {{1}}, your order #{{2}} has been confirmed and is being processed for dispatch.\n\nEstimated Delivery: 2-3 business days.',
    footer_text: 'Thank you for choosing us!',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Track Package' },
      { type: 'PHONE_NUMBER', text: 'Call Support', phone_number: '+919511450914' },
    ],
  },
  {
    name: 'kisan_digital',
    language: 'en_US',
    category: 'Marketing',
    header_type: 'image',
    header_media_url: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1200&q=80',
    body_text: 'Hello {{1}}! Welcome to Kisan Digital. We bring modern agriculture tools and high-quality seeds directly to your doorstep.',
    footer_text: 'Kisan Digital WhatsApp Official',
    buttons: [
      { type: 'URL', text: 'Visit Website', url: 'https://www.techmine.online' },
      { type: 'QUICK_REPLY', text: 'Talk to Expert' },
    ],
  },
  {
    name: 'kisan_choice',
    language: 'en_US',
    category: 'Marketing',
    header_type: 'image',
    header_media_url: 'https://images.unsplash.com/photo-1595246140625-573b715d11dc?w=1200&q=80',
    body_text: 'Dear {{1}}, thank you for your inquiry about Kisan Choice services. Our specialist will connect with you shortly.',
    footer_text: 'Kisan Choice • Your Trusted Partner',
  },
  {
    name: 'tech_mine',
    language: 'en_US',
    category: 'Marketing',
    header_type: 'image',
    header_media_url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&q=80',
    body_text: 'Welcome to Techmine CRM! Accelerate your customer reach with official WhatsApp Cloud API automation and unified team inbox.',
    footer_text: 'Powered by Techmine Online',
  },
];

type CodeLang = 'curl' | 'nodejs' | 'python' | 'php';

export function DeveloperHub() {
  const { canEditSettings, user, accountId } = useAuth();

  const getAuthHeaders = useCallback(async () => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    try {
      const auth = getClientAuth();
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } catch (e) {
      console.warn('[DeveloperHub] Failed to get auth token:', e);
    }
    return headers;
  }, []);

  const [baseUrl, setBaseUrl] = useState('https://your-domain.com');
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  // Data states with instant SWR sessionStorage hydration
  const [keys, setKeys] = useState<ApiKeyItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('wacrm_cached_dev_keys');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [webhooks, setWebhooks] = useState<WebhookItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('wacrm_cached_dev_webhooks');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [logs, setLogs] = useState<ApiLogItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('wacrm_cached_dev_logs');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [templates, setTemplates] = useState<TemplateOption[]>(DEFAULT_SYSTEM_TEMPLATES);
  const [loading, setLoading] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return !sessionStorage.getItem('wacrm_cached_dev_keys');
    } catch {
      return true;
    }
  });

  // Create API key dialog state
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<ApiScope[]>([
    'messages:send',
    'messages:read',
    'contacts:write',
  ]);
  const [allowedIpsRaw, setAllowedIpsRaw] = useState('');
  const [expiryDays, setExpiryDays] = useState<string>('never');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Create Webhook dialog state
  const [createWhOpen, setCreateWhOpen] = useState(false);
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<WebhookEvent[]>([
    'message.received',
    'message.status_updated',
  ]);
  const [creatingWh, setCreatingWh] = useState(false);
  const [revealedWhSecret, setRevealedWhSecret] = useState<string | null>(null);
  const [pingingWhId, setPingingWhId] = useState<string | null>(null);

  // Playground & Code Generator state
  const playKeyStorageKey = useMemo(() => {
    const scope = accountId || user?.id;
    return scope ? `techmine_dev_play_key_${scope}` : null;
  }, [accountId, user?.id]);

  const [playApiKey, setPlayApiKey] = useState('');
  const [copiedPlayKey, setCopiedPlayKey] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !playKeyStorageKey) return;
    try {
      const saved = localStorage.getItem(playKeyStorageKey);
      if (saved) setPlayApiKey(saved);
    } catch {}
  }, [playKeyStorageKey]);

  const updatePlayApiKey = useCallback(
    (next: string) => {
      setPlayApiKey(next);
      if (typeof window === 'undefined' || !playKeyStorageKey) return;
      try {
        const trimmed = next.trim();
        if (trimmed) {
          localStorage.setItem(playKeyStorageKey, trimmed);
        } else {
          localStorage.removeItem(playKeyStorageKey);
        }
      } catch {}
    },
    [playKeyStorageKey],
  );
  const [playChannel, setPlayChannel] = useState<'auto' | 'cloud_api' | 'coexistence'>('auto');
  const [playTo, setPlayTo] = useState('+919876543210');
  const [playCustomerName, setPlayCustomerName] = useState('Rahul Sharma');
  const [playType, setPlayType] = useState<'template' | 'text' | 'image' | 'document'>('template');
  const [playText, setPlayText] = useState('Hello! Your OTP verification code is 482910.');
  const [playOtpCode, setPlayOtpCode] = useState('492018');
  const [playTemplateName, setPlayTemplateName] = useState('hello_world');
  const [playTemplateLang, setPlayTemplateLang] = useState('en_US');
  const [playTemplateParams, setPlayTemplateParams] = useState('');
  const [templateMediaUrl, setTemplateMediaUrl] = useState('https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1200&q=80');
  const [templateVarValues, setTemplateVarValues] = useState<Record<string, string>>({
    '1': 'Rahul Sharma',
    '2': 'ORD-9921',
    '3': 'In Transit',
    'name': 'Rahul Sharma',
    'order_id': 'ORD-9921',
  });
  const [playMediaUrl, setPlayMediaUrl] = useState('https://example.com/invoice.pdf');
  const [codeLang, setCodeLang] = useState<CodeLang>('nodejs');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResponse, setTestResponse] = useState<{
    status: number;
    durationMs: number;
    body: unknown;
  } | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const loadAll = useCallback(async () => {
    if (keys.length === 0) setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const [keysRes, whRes, logsRes, tmplRes] = await Promise.all([
        fetch('/api/account/api-keys', { headers }),
        fetch('/api/account/webhooks', { headers }),
        fetch('/api/account/api-logs', { headers }),
        fetch('/api/whatsapp/templates?status=all', { headers }),
      ]);

      if (keysRes.ok) {
        const d = await keysRes.json();
        const incoming = Array.isArray(d.keys) ? d.keys : [];
        setKeys(incoming);
        try { sessionStorage.setItem('wacrm_cached_dev_keys', JSON.stringify(incoming)); } catch {}
      }
      if (whRes.ok) {
        const d = await whRes.json();
        const incoming = Array.isArray(d.webhooks) ? d.webhooks : [];
        setWebhooks(incoming);
        try { sessionStorage.setItem('wacrm_cached_dev_webhooks', JSON.stringify(incoming)); } catch {}
      }
      if (logsRes.ok) {
        const d = await logsRes.json();
        const incoming = Array.isArray(d.logs) ? d.logs : [];
        setLogs(incoming);
        try { sessionStorage.setItem('wacrm_cached_dev_logs', JSON.stringify(incoming)); } catch {}
      }
      if (tmplRes.ok) {
        const d = await tmplRes.json();
        const serverList: TemplateOption[] = Array.isArray(d.templates) ? d.templates : [];
        const merged: TemplateOption[] = [...serverList];
        for (const def of DEFAULT_SYSTEM_TEMPLATES) {
          if (!merged.some((m) => m.name.toLowerCase() === def.name.toLowerCase())) {
            merged.push(def);
          }
        }
        setTemplates(merged);
        if (merged.length > 0 && !merged.some((t: any) => t.name.toLowerCase() === playTemplateName.toLowerCase())) {
          setPlayTemplateName(merged[0].name);
          setPlayTemplateLang(merged[0].language || 'en_US');
          if (merged[0].header_media_url) {
            setTemplateMediaUrl(merged[0].header_media_url);
          }
        }
      }
    } catch (err) {
      console.error('[DeveloperHub] load error:', err);
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, playTemplateName]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeTemplate = useMemo(() => {
    const found = templates.find((t) => t.name.toLowerCase() === playTemplateName.trim().toLowerCase());
    if (found) return found;
    return DEFAULT_SYSTEM_TEMPLATES.find((t) => t.name.toLowerCase() === playTemplateName.trim().toLowerCase()) || null;
  }, [templates, playTemplateName]);

  const isHelloWorld = useMemo(() => {
    return playTemplateName.trim().toLowerCase() === 'hello_world';
  }, [playTemplateName]);

  const hasMediaHeader = useMemo(() => {
    const ht = (activeTemplate?.header_type || '').toLowerCase();
    return ['image', 'video', 'document'].includes(ht);
  }, [activeTemplate]);

  const detectedVariables = useMemo(() => {
    if (isHelloWorld) return [];
    if (!activeTemplate?.body_text) return [];
    const matches = activeTemplate.body_text.match(/\{\{([a-zA-Z0-9_-]+)\}\}/g);
    if (!matches) return [];
    return Array.from(new Set(matches.map((m) => m.replace(/[{}]/g, '').trim())));
  }, [activeTemplate, isHelloWorld]);

  const handleSelectTemplate = (name: string | null) => {
    if (!name) return;
    setPlayTemplateName(name);
    const found = templates.find((t) => t.name.toLowerCase() === name.toLowerCase())
      || DEFAULT_SYSTEM_TEMPLATES.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (found) {
      if (found.language) setPlayTemplateLang(found.language);
      if (found.header_media_url) setTemplateMediaUrl(found.header_media_url);
    }
  };

  const renderedBodyText = useMemo(() => {
    if (isHelloWorld) {
      return 'Welcome and congratulations! This message confirms that your WhatsApp Cloud API integration is live.';
    }
    if (!activeTemplate?.body_text) {
      return playText;
    }
    let txt = activeTemplate.body_text;
    detectedVariables.forEach((v, idx) => {
      const val = templateVarValues[v]?.trim() || `[Var ${idx + 1}]`;
      txt = txt.replaceAll(`{{${v}}}`, val);
    });
    return txt;
  }, [activeTemplate, isHelloWorld, detectedVariables, templateVarValues, playText]);

  // Build request JSON payload dynamically from form controls
  const requestPayload = useMemo(() => {
    const base: Record<string, unknown> = {
      to: playTo.trim() || '+919876543210',
      name: playCustomerName.trim() || undefined,
      type: playType,
    };

    if (playChannel !== 'auto') {
      base.channel = playChannel;
    }

    if (playType === 'text') {
      base.text = playText;
    } else if (playType === 'template') {
      const isOtp = playTemplateName.toLowerCase().includes('otp');
      const tmplObj: Record<string, unknown> = {
        name: playTemplateName.trim() || 'hello_world',
        language: playTemplateLang.trim() || 'en_US',
      };

      if (isOtp) {
        base.otp_code = playOtpCode.trim() || '492018';
      }

      if (hasMediaHeader && templateMediaUrl.trim()) {
        tmplObj.header_media_url = templateMediaUrl.trim();
      }

      if (!isHelloWorld) {
        if (isOtp) {
          tmplObj.params = [playOtpCode.trim() || '492018'];
        } else if (detectedVariables.length > 0) {
          tmplObj.params = detectedVariables.map((v, idx) => templateVarValues[v]?.trim() || `Value_${idx + 1}`);
        } else if (playTemplateParams.trim()) {
          tmplObj.params = playTemplateParams.split(',').map((s) => s.trim()).filter(Boolean);
        }

        if (activeTemplate?.buttons?.some((b) => b.type === 'COPY_CODE')) {
          const copyCodeBtnIdx = activeTemplate.buttons.findIndex((b) => b.type === 'COPY_CODE');
          const codeVal = isOtp ? (playOtpCode.trim() || '492018') : ((tmplObj.params as string[])?.[0] || '492018');
          tmplObj.button_params = {
            [copyCodeBtnIdx]: codeVal,
          };
        }
      }

      base.template = tmplObj;
    } else if (playType === 'image' || playType === 'document') {
      base.media_url = playMediaUrl.trim();
      if (playText.trim()) base.text = playText.trim();
      if (playType === 'document') base.filename = 'document.pdf';
    }

    return base;
  }, [
    playTo,
    playCustomerName,
    playChannel,
    playType,
    playText,
    playOtpCode,
    playTemplateName,
    playTemplateLang,
    hasMediaHeader,
    templateMediaUrl,
    isHelloWorld,
    detectedVariables,
    templateVarValues,
    playTemplateParams,
    playMediaUrl,
  ]);

  const codeSnippet = useMemo(() => {
    const keyDisplay = playApiKey.trim() || 'wacrm_live_YOUR_SECRET_API_KEY';
    const endpoint = `${baseUrl}/api/v1/messages`;
    const jsonPretty = JSON.stringify(requestPayload, null, 2);

    if (codeLang === 'curl') {
      return `curl -X POST "${endpoint}" \\
  -H "Authorization: Bearer ${keyDisplay}" \\
  -H "Content-Type: application/json" \\
  -d '${jsonPretty}'`;
    }

    if (codeLang === 'nodejs') {
      return `// Node.js / Next.js / Express — Send WhatsApp Message via External API
const response = await fetch("${endpoint}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${keyDisplay}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${jsonPretty.replace(/\n/g, '\n  ')}),
});

const result = await response.json();
console.log("WhatsApp API Response:", result);`;
    }

    if (codeLang === 'python') {
      const pyPayload = jsonPretty
        .replace(/:\s*true/g, ': True')
        .replace(/:\s*false/g, ': False')
        .replace(/:\s*null/g, ': None');

      return `# Python (Django / FastAPI / Flask / Celery) — Send WhatsApp Message
import requests

url = "${endpoint}"
headers = {
    "Authorization": "Bearer ${keyDisplay}",
    "Content-Type": "application/json",
}
payload = ${pyPayload}

response = requests.post(url, json=payload, headers=headers, timeout=15)
print(response.status_code, response.json())`;
    }

    return `<?php
// PHP / Laravel / WordPress / WooCommerce — Send WhatsApp Message
$ch = curl_init("${endpoint}");

$payload = json_encode(json_decode('${jsonPretty.replace(/'/g, "\\'")}'), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer ${keyDisplay}",
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => $payload,
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

echo "HTTP Code: " . $httpCode . "\\n";
echo "Response: " . $response . "\\n";`;
  }, [playApiKey, baseUrl, requestPayload, codeLang]);

  async function handleCreateKey() {
    if (!keyName.trim()) {
      toast.error('Please enter a name for your API key (e.g. Shopify Backend)');
      return;
    }
    setCreatingKey(true);
    try {
      const allowedIps = allowedIpsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const expiresInDays =
        expiryDays === 'never' ? undefined : Number(expiryDays);

      const headers = await getAuthHeaders();
      const res = await fetch('/api/account/api-keys', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: keyName.trim(),
          scopes: keyScopes,
          allowedIps,
          expiresInDays,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to create API key');
        return;
      }
      setRevealedKey(data.plaintext);
      // Auto-fill & persist into Playground so page refresh preserves the active test key!
      updatePlayApiKey(data.plaintext);
      toast.success('API Key generated! Copy it now — it will only be shown once.');
      void loadAll();
    } catch {
      toast.error('Network error while creating API key');
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleRevokeKey(key: ApiKeyItem) {
    setRevokingId(key.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/account/api-keys/${key.id}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || 'Failed to revoke key');
        return;
      }
      toast.success(`API key "${key.name}" revoked immediately`);
      if (key.key_prefix && playApiKey.trim().startsWith(key.key_prefix)) {
        updatePlayApiKey('');
      }
      setKeys((prev) =>
        prev.map((k) =>
          k.id === key.id ? { ...k, revoked_at: new Date().toISOString() } : k
        )
      );
    } catch {
      toast.error('Network error');
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeAllActiveKeys() {
    const active = keys.filter(
      (k) =>
        !k.revoked_at &&
        (!k.expires_at || new Date(k.expires_at).getTime() > Date.now())
    );
    if (active.length === 0) {
      toast.info('No active API keys to revoke');
      return;
    }
    const confirmed = window.confirm(
      `Emergency Revoke: Immediately kill all ${active.length} active API key(s)? Any external app using them will receive 401 Unauthorized instantly.`
    );
    if (!confirmed) return;

    setRevokingId('__ALL__');
    try {
      const headers = await getAuthHeaders();
      const nowIso = new Date().toISOString();
      await Promise.all(
        active.map((k) =>
          fetch(`/api/account/api-keys/${k.id}`, {
            method: 'DELETE',
            headers,
          })
        )
      );
      setKeys((prev) =>
        prev.map((k) => (k.revoked_at ? k : { ...k, revoked_at: nowIso }))
      );
      updatePlayApiKey('');
      toast.success(`All ${active.length} active API keys have been revoked immediately.`);
    } catch {
      toast.error('Error revoking keys. Please refresh and retry.');
    } finally {
      setRevokingId(null);
    }
  }

  async function handleCreateWebhook() {
    if (!whUrl.trim().startsWith('https://')) {
      toast.error('Webhook URL must start with https://');
      return;
    }
    if (whEvents.length === 0) {
      toast.error('Select at least one event');
      return;
    }
    setCreatingWh(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/account/webhooks', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: whUrl.trim(), events: whEvents }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to register webhook');
        return;
      }
      setRevealedWhSecret(data.secret);
      toast.success('Webhook endpoint registered!');
      void loadAll();
    } catch {
      toast.error('Network error while creating webhook');
    } finally {
      setCreatingWh(false);
    }
  }

  async function handleToggleWebhook(wh: WebhookItem, nextActive: boolean) {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/account/webhooks/${wh.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (res.ok) {
        setWebhooks((prev) =>
          prev.map((w) =>
            w.id === wh.id
              ? { ...w, is_active: nextActive, failure_count: nextActive ? 0 : w.failure_count }
              : w
          )
        );
        toast.success(nextActive ? 'Webhook enabled' : 'Webhook paused');
      }
    } catch {}
  }

  async function handleDeleteWebhook(wh: WebhookItem) {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/account/webhooks/${wh.id}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        setWebhooks((prev) => prev.filter((w) => w.id !== wh.id));
        toast.success('Webhook deleted');
      }
    } catch {}
  }

  async function handlePingWebhook(wh: WebhookItem) {
    setPingingWhId(wh.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/account/webhooks/${wh.id}`, {
        method: 'POST',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast.success(`Signed test ping delivered! (${data.status} OK in ${data.durationMs}ms)`);
        void loadAll();
      } else {
        toast.error(data.error || `Endpoint returned HTTP ${data.status || 'error'}`);
      }
    } catch {
      toast.error('Test ping failed');
    } finally {
      setPingingWhId(null);
    }
  }

  async function handleLiveTestSend() {
    if (!playApiKey.trim()) {
      toast.error('Paste your wacrm_live_... API key first (or create a new key above)');
      return;
    }
    setSendingTest(true);
    setTestResponse(null);
    const t0 = Date.now();
    try {
      const res = await fetch('/api/v1/messages', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${playApiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestPayload),
      });
      const data = await res.json().catch(() => ({}));
      const durationMs = Date.now() - t0;
      setTestResponse({ status: res.status, durationMs, body: data });

      if (res.ok) {
        toast.success('Message dispatched & synced to your CRM Inbox!');
        void loadAll();
      } else {
        toast.error(data?.error?.message || 'API returned an error');
      }
    } catch (err: any) {
      setTestResponse({
        status: 0,
        durationMs: Date.now() - t0,
        body: { error: err?.message || 'Network failure' },
      });
    } finally {
      setSendingTest(false);
    }
  }

  const activeKeysCount = keys.filter(
    (k) =>
      !k.revoked_at &&
      (!k.expires_at || new Date(k.expires_at).getTime() > Date.now())
  ).length;

  return (
    <div className="space-y-6 pb-12 font-poppins selection:bg-blue-100 selection:text-blue-900">
      {/* Top Hero Banner — Clean Enterprise Developer Portal */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Production API Gateway • SHA-256 + IP Lock + WAF Protected</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Developer API &amp; External Integration Hub
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Send WhatsApp OTPs, order alerts, invoices, and automated messages from any website, ERP, Shopify, or backend server — synced live with your{' '}
              <Link href="/inbox" className="font-semibold text-blue-800 dark:text-blue-400 hover:underline">
                Shared CRM Inbox
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canEditSettings && (
              <Button
                onClick={() => {
                  setRevealedKey(null);
                  setKeyName('');
                  setCreateKeyOpen(true);
                }}
                className="bg-blue-800 hover:bg-blue-900 text-white font-semibold px-4 rounded-xl shadow-xs transition-colors cursor-pointer h-10 gap-2 text-xs sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                Generate API Key
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => void loadAll()}
              className="border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-zinc-800 rounded-xl font-semibold text-xs h-10 gap-2 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-700' : 'text-slate-500'}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Live Metrics Quick Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4 pt-5 border-t border-slate-100 dark:border-zinc-800/80">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900/50">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active API Keys</p>
              <p className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{activeKeysCount} Active</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900/50">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Key Storage</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">SHA-256 Hashed</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-900/50">
              <Webhook className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Event Webhooks</p>
              <p className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{webhooks.length} Endpoints</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-slate-300 border border-slate-200/80 dark:border-zinc-700">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Recent API Calls</p>
              <p className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{logs.length} Logged</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="quickstart" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1.5 bg-slate-100 dark:bg-zinc-900 p-1.5 rounded-xl border border-slate-200/80 dark:border-zinc-800">
          <TabsTrigger value="quickstart" className="rounded-lg gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 data-[state=active]:bg-white dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white data-[state=active]:shadow-xs transition-all cursor-pointer">
            <Terminal className="h-4 w-4 text-blue-800 dark:text-blue-400" />
            Live Playground &amp; Code
          </TabsTrigger>
          <TabsTrigger value="keys" className="rounded-lg gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 data-[state=active]:bg-white dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white data-[state=active]:shadow-xs transition-all cursor-pointer">
            <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            API Keys ({keys.length})
          </TabsTrigger>
          <TabsTrigger value="webhooks" className="rounded-lg gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 data-[state=active]:bg-white dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white data-[state=active]:shadow-xs transition-all cursor-pointer">
            <Webhook className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Outgoing Webhooks ({webhooks.length})
          </TabsTrigger>
          <TabsTrigger value="logs" className="rounded-lg gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 data-[state=active]:bg-white dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white data-[state=active]:shadow-xs transition-all cursor-pointer">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            API Request Logs ({logs.length})
          </TabsTrigger>
          <TabsTrigger value="reference" className="rounded-lg gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 data-[state=active]:bg-white dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white data-[state=active]:shadow-xs transition-all cursor-pointer">
            <Code2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            Endpoints Reference
          </TabsTrigger>
        </TabsList>

        {/* ================= TAB 1: PLAYGROUND & CODE SNIPPETS ================= */}
        <TabsContent value="quickstart" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Interactive Builder */}
            <Card className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs bg-white dark:bg-zinc-950 overflow-hidden">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2.5 text-base font-bold">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-pink-50 dark:bg-zinc-800 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-900/40">
                    <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  </div>
                  <span>Interactive API Request Builder</span>
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Configure your request parameters below. Code snippets and live payloads update dynamically!
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Secret API Key</Label>
                    {keys.length === 0 && canEditSettings && (
                      <button
                        type="button"
                        onClick={() => setCreateKeyOpen(true)}
                        className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        + Generate Key First
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="password"
                      placeholder="wacrm_live_..."
                      value={playApiKey}
                      onChange={(e) => updatePlayApiKey(e.target.value)}
                      className="font-mono text-xs focus-visible:ring-blue-700"
                    />
                    {playApiKey.trim() && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 h-9 px-2.5 text-xs gap-1.5"
                        onClick={() => {
                          void navigator.clipboard.writeText(playApiKey.trim());
                          setCopiedPlayKey(true);
                          toast.success('Secret API key copied to clipboard');
                          setTimeout(() => setCopiedPlayKey(false), 1800);
                        }}
                        title="Copy saved Secret API Key"
                      >
                        {copiedPlayKey ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copiedPlayKey ? 'Copied' : 'Copy'}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Recipient Phone (E.164)</Label>
                    <Input
                      placeholder="+919876543210"
                      value={playTo}
                      onChange={(e) => setPlayTo(e.target.value)}
                      className="font-mono text-xs focus-visible:ring-blue-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Contact Name (Auto-saved in CRM)</Label>
                    <Input
                      placeholder="Rahul Sharma"
                      value={playCustomerName}
                      onChange={(e) => setPlayCustomerName(e.target.value)}
                      className="text-xs focus-visible:ring-blue-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Message Type</Label>
                    <Select
                      value={playType}
                      onValueChange={(v) => setPlayType(v as typeof playType)}
                    >
                      <SelectTrigger className="text-xs focus-visible:ring-blue-700">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="template">
                          Approved Template (OTP / Alerts)
                        </SelectItem>
                        <SelectItem value="text">
                          Text Message (Session / Chat)
                        </SelectItem>
                        <SelectItem value="image">Image with Caption</SelectItem>
                        <SelectItem value="document">PDF / Document (Invoice / Receipt)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Delivery Engine / Channel</Label>
                    <Select
                      value={playChannel}
                      onValueChange={(v) => setPlayChannel(v as typeof playChannel)}
                    >
                      <SelectTrigger className="text-xs focus-visible:ring-blue-700">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">
                          Auto (Smart Route: Cloud API or Phone QR)
                        </SelectItem>
                        <SelectItem value="cloud_api">
                          Meta Cloud API (Official WABA)
                        </SelectItem>
                        <SelectItem value="coexistence">
                          WhatsApp Coexistence (Linked Phone • ₹0 Fees)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {playType === 'template' && playTemplateName.toLowerCase().includes('otp') && (
                  <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    <Label className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center justify-between">
                      <span>OTP Verification Code</span>
                      <span className="text-[10px] uppercase font-mono font-bold">Auto-binds to Copy Code Button</span>
                    </Label>
                    <Input
                      placeholder="492018"
                      value={playOtpCode}
                      onChange={(e) => setPlayOtpCode(e.target.value)}
                      className="font-mono text-xs font-bold tracking-widest bg-white dark:bg-zinc-900 border-amber-500/40"
                    />
                  </div>
                )}

                {playType === 'template' && (
                  <div className="space-y-3.5 rounded-2xl border border-blue-200/60 dark:border-zinc-800 bg-blue-50/20 dark:bg-zinc-900/50 p-4 shadow-2xs">
                    {/* Header: Template Name + Language */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2 space-y-1">
                        <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                          <span>Choose WhatsApp Template</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {templates.length} Available
                          </span>
                        </Label>
                        <Select
                          value={playTemplateName}
                          onValueChange={handleSelectTemplate}
                        >
                          <SelectTrigger className="text-xs font-mono h-9 bg-white dark:bg-slate-950 focus-visible:ring-blue-700">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            {templates.map((t) => {
                              const varCount = t.body_text
                                ? (t.body_text.match(/\{\{([a-zA-Z0-9_-]+)\}\}/g) || []).length
                                : 0;
                              const isMedia = ['image', 'video', 'document'].includes(
                                (t.header_type || '').toLowerCase()
                              );
                              return (
                                <SelectItem key={`${t.name}_${t.language}`} value={t.name}>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold">{t.name}</span>
                                    <span className="text-[10px] text-muted-foreground">({t.language})</span>
                                    {isMedia && <span className="text-[10px] text-pink-600 font-bold">🖼️ media</span>}
                                    {varCount === 0 ? (
                                      <span className="text-[10px] text-blue-700 dark:text-blue-400 font-bold">✓ 0 vars</span>
                                    ) : (
                                      <span className="text-[10px] text-pink-600 dark:text-pink-400 font-bold">({varCount} vars)</span>
                                    )}
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Language Code</Label>
                        <Input
                          value={playTemplateLang}
                          onChange={(e) => setPlayTemplateLang(e.target.value)}
                          placeholder="en_US"
                          className="font-mono text-xs h-9 bg-white dark:bg-slate-950 focus-visible:ring-blue-700"
                        />
                      </div>
                    </div>

                    {/* Metadata Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Badge variant="outline" className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                        {activeTemplate?.category || 'Utility'}
                      </Badge>
                      {hasMediaHeader ? (
                        <Badge className="text-[10px] bg-pink-500/15 text-pink-700 dark:text-pink-400 border border-pink-500/30">
                          🖼️ {activeTemplate?.header_type?.toUpperCase()} Header Required
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-slate-500">
                          ⚡ Text Only Template
                        </Badge>
                      )}
                      {isHelloWorld || detectedVariables.length === 0 ? (
                        <Badge className="text-[10px] bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200">
                          ✓ 0 Parameters Needed
                        </Badge>
                      ) : (
                        <Badge className="text-[10px] bg-pink-50 text-pink-700 dark:bg-pink-950/40 dark:text-pink-300 border border-pink-200">
                          ⚙️ {detectedVariables.length} Parameters Required
                        </Badge>
                      )}
                    </div>

                    {/* Media Header URL input (if template has image/video/doc header) */}
                    {hasMediaHeader && (
                      <div className="space-y-1.5 rounded-xl border border-pink-500/20 bg-pink-50/30 dark:bg-pink-950/20 p-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-bold text-pink-900 dark:text-pink-300 flex items-center gap-1.5">
                            <ImageIcon className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                            Header Media HTTPS URL
                          </Label>
                          <span className="text-[10px] text-pink-600 dark:text-pink-400 font-mono">
                            Image / Video / PDF
                          </span>
                        </div>
                        <Input
                          value={templateMediaUrl}
                          onChange={(e) => setTemplateMediaUrl(e.target.value)}
                          placeholder="https://your-domain.com/banner.jpg"
                          className="text-xs font-mono h-8 bg-white dark:bg-slate-950 border-pink-200 dark:border-pink-800 focus-visible:ring-pink-500"
                        />
                        {templateMediaUrl && templateMediaUrl.startsWith('http') && (
                          <div className="flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                            <span className="text-pink-600 dark:text-pink-400 font-medium">Link:</span>
                            <span className="truncate max-w-[280px] font-mono text-[10px]">{templateMediaUrl}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Variable Inputs */}
                    {isHelloWorld || detectedVariables.length === 0 ? (
                      <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 p-3 text-xs text-blue-900 dark:text-blue-300 flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
                        <div>
                          <p className="font-semibold">Ready to Send — No Variables Required</p>
                          <p className="text-[11px] text-blue-700/90 dark:text-blue-400/90 mt-0.5">
                            This template is approved by Meta with zero parameters. The request will dispatch instantly without errors.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-xl border border-border/80 bg-white dark:bg-slate-950 p-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Template Variables ({detectedVariables.length} detected)
                          </Label>
                          <span className="text-[10px] text-pink-600 dark:text-pink-400 font-medium">
                            Fills {'{{1}}'}, {'{{2}}'} in body
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {detectedVariables.map((v) => (
                            <div key={v} className="space-y-1">
                              <Label className="text-[11px] font-mono text-muted-foreground">
                                Variable {'{{' + v + '}}'}
                              </Label>
                              <Input
                                value={templateVarValues[v] ?? ''}
                                onChange={(e) =>
                                  setTemplateVarValues((prev) => ({ ...prev, [v]: e.target.value }))
                                }
                                placeholder={`Value for {{${v}}}`}
                                className="text-xs font-mono h-8 bg-slate-50 dark:bg-slate-900 focus-visible:ring-blue-700"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Real-time WhatsApp Message Preview Card */}
                    <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/50 bg-gradient-to-br from-blue-50/50 to-pink-50/30 dark:from-zinc-900 dark:to-zinc-900 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                          <Smartphone className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                          Live WhatsApp Message Preview
                        </span>
                        <span className="text-[10px] text-muted-foreground uppercase font-mono">
                          Recipients See This
                        </span>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 shadow-xs space-y-2 text-xs">
                        {/* Header Media Banner */}
                        {hasMediaHeader && templateMediaUrl && (
                          <div className="w-full h-28 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center relative">
                            <img
                              src={templateMediaUrl}
                              alt="Header preview"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          </div>
                        )}

                        {/* Text Header (if any) */}
                        {activeTemplate?.header_content && (
                          <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                            {activeTemplate.header_content}
                          </div>
                        )}

                        {/* Rendered Body Text */}
                        <div className="whitespace-pre-line text-slate-700 dark:text-slate-300 leading-relaxed text-[11px] font-sans">
                          {renderedBodyText}
                        </div>

                        {/* Footer Text (if any) */}
                        {activeTemplate?.footer_text && (
                          <div className="text-[10px] text-muted-foreground border-t border-slate-100 dark:border-slate-800 pt-1">
                            {activeTemplate.footer_text}
                          </div>
                        )}

                        {/* Action Buttons (if any) */}
                        {activeTemplate?.buttons && activeTemplate.buttons.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                            {activeTemplate.buttons.map((btn, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[10px] font-semibold text-blue-800 dark:text-blue-300"
                              >
                                {btn.type === 'PHONE_NUMBER' ? (
                                  <Phone className="h-2.5 w-2.5" />
                                ) : btn.type === 'URL' ? (
                                  <ExternalLink className="h-2.5 w-2.5" />
                                ) : (
                                  <MessageSquare className="h-2.5 w-2.5" />
                                )}
                                {btn.text}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {(playType === 'image' || playType === 'document') && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Public Media HTTPS URL</Label>
                    <Input
                      value={playMediaUrl}
                      onChange={(e) => setPlayMediaUrl(e.target.value)}
                      placeholder="https://your-cdn.com/invoice-104.pdf"
                      className="font-mono text-xs focus-visible:ring-blue-700"
                    />
                  </div>
                )}

                {playType !== 'template' && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {playType === 'text' ? 'Message Text' : 'Caption (Optional)'}
                    </Label>
                    <Textarea
                      rows={3}
                      value={playText}
                      onChange={(e) => setPlayText(e.target.value)}
                      className="text-xs focus-visible:ring-blue-700"
                    />
                  </div>
                )}

                <Button
                  onClick={handleLiveTestSend}
                  disabled={sendingTest}
                  className="w-full bg-blue-800 hover:bg-blue-900 active:bg-blue-950 text-white font-bold h-12 rounded-2xl shadow-xl shadow-blue-900/25 transition-all active:scale-[0.99] cursor-pointer"
                >
                  {sendingTest ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                      <span>Sending via /api/v1/messages...</span>
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-4 w-4 text-white" />
                      <span>Send Live Test Request</span>
                    </>
                  )}
                </Button>

                {testResponse && (
                  <div className="rounded-2xl border border-slate-800 bg-[#0B101B] p-4 text-xs text-slate-100 shadow-xl space-y-2 font-mono">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                      <Badge
                        className={cn("px-2.5 py-0.5 text-xs font-bold font-mono rounded-lg",
                          testResponse.status >= 200 && testResponse.status < 300
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                        )}
                      >
                        HTTP {testResponse.status}
                      </Badge>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {testResponse.durationMs} ms
                      </span>
                    </div>
                    <pre className="max-h-56 overflow-auto font-mono text-[11px] text-blue-300 leading-relaxed scrollbar-thin">
                      {JSON.stringify(testResponse.body, null, 2)}
                    </pre>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right: Copy-Paste Code Snippets */}
            <Card className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs bg-white dark:bg-zinc-950 overflow-hidden flex flex-col">
              <CardHeader className="pb-3.5 flex flex-row items-center justify-between border-b border-slate-100 dark:border-zinc-800">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800 text-blue-800 dark:text-blue-400 border border-slate-200/80 dark:border-zinc-700">
                      <Code2 className="h-4 w-4" />
                    </div>
                    Ready-to-Paste External Project Code
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Drop this snippet into your external app, website, CRM, or backend server.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-zinc-900 p-1 border border-slate-200 dark:border-zinc-800">
                  {(['nodejs', 'curl', 'python', 'php'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCodeLang(lang)}
                      className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                        codeLang === lang
                          ? 'bg-blue-800 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      )}
                    >
                      {lang === 'nodejs'
                        ? 'Node.js'
                        : lang === 'curl'
                          ? 'cURL'
                          : lang === 'python'
                            ? 'Python'
                            : 'PHP'}
                    </button>
                  ))}
                </div>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col gap-4 p-5">
                <div className="relative flex-1 rounded-xl bg-slate-950 p-4 text-slate-100 border border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700 inline-block" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700 inline-block" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700 inline-block" />
                      <span className="ml-2 text-[11px] font-mono text-slate-400">
                        {codeLang === 'nodejs' ? 'whatsapp-api.js' : codeLang === 'curl' ? 'request.sh' : codeLang === 'python' ? 'whatsapp.py' : 'whatsapp.php'}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await navigator.clipboard.writeText(codeSnippet);
                        setCopiedSnippet(true);
                        toast.success('Code copied to clipboard!');
                        setTimeout(() => setCopiedSnippet(false), 2000);
                      }}
                      className="h-8 border-slate-700 bg-slate-900 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg cursor-pointer gap-1.5"
                    >
                      {copiedSnippet ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </Button>
                  </div>
                  <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-sky-300 scrollbar-thin">
                    {codeSnippet}
                  </pre>
                </div>

                {/* Architecture Highlights */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 p-4 text-xs">
                  <div className="space-y-1 p-1">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Auto CRM Sync</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                      Every phone messaged via API automatically creates a Contact &amp; syncs live in Shared Inbox.
                    </p>
                  </div>
                  <div className="space-y-1 p-1">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span>Scoped &amp; IP Locked</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                      Keys are bound strictly to your workspace with rate limits, Edge WAF &amp; optional IP allowlists.
                    </p>
                  </div>
                  <div className="space-y-1 p-1">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Zap className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>2-Way Webhooks</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                      Customer replies appear in your CRM Inbox and forward to your server via HMAC webhooks.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ================= TAB 2: API KEYS MANAGEMENT ================= */}
        <TabsContent value="keys" className="space-y-4">
          {/* Stolen / Exposed Key Protection Banner */}
          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Exposed or Stolen Key Protection
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                  Always lock production keys to your backend server&apos;s <strong className="text-slate-800 dark:text-slate-200">IP Allowlist</strong> and minimum required scopes. If a key is ever leaked (e.g. pushed to GitHub or frontend code), click <strong className="text-slate-800 dark:text-slate-200">Revoke</strong> or <strong className="text-slate-800 dark:text-slate-200">Emergency Revoke All</strong> to block it globally in under 1 second.
                </p>
              </div>
            </div>
            {canEditSettings && activeKeysCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                disabled={revokingId === '__ALL__'}
                onClick={() => void handleRevokeAllActiveKeys()}
                className="shrink-0 border-rose-300 dark:border-rose-800 bg-white dark:bg-zinc-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold rounded-xl h-9 gap-1.5 cursor-pointer"
              >
                {revokingId === '__ALL__' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                Emergency Revoke All ({activeKeysCount})
              </Button>
            )}
          </div>

          <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs bg-white dark:bg-zinc-950">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 dark:border-zinc-800">
              <div>
                <CardTitle className="text-base font-bold text-slate-900 dark:text-white">Workspace API Keys</CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Keys authenticate external calls via <code className="text-xs font-mono bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">Authorization: Bearer wacrm_live_...</code> or <code className="text-xs font-mono bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">X-API-Key</code>. Plaintext secrets are never stored.
                </CardDescription>
              </div>
              {canEditSettings && (
                <Button
                  size="sm"
                  onClick={() => {
                    setRevealedKey(null);
                    setKeyName('');
                    setCreateKeyOpen(true);
                  }}
                  className="bg-blue-800 hover:bg-blue-900 text-white font-semibold rounded-xl h-9 shadow-xs gap-1.5 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  New API Key
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {keys.length === 0 ? (
                <div className="py-10 text-center">
                  <KeyRound className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">No API keys minted yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Create a scoped API key to connect your external app or backend.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {keys.map((k) => {
                    const isRevoked = Boolean(k.revoked_at);
                    const isExpired =
                      !isRevoked &&
                      Boolean(k.expires_at && new Date(k.expires_at).getTime() <= Date.now());
                    return (
                      <div
                        key={k.id}
                        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold text-sm ${
                                isRevoked || isExpired
                                  ? 'line-through text-muted-foreground'
                                  : 'text-foreground'
                              }`}
                            >
                              {k.name}
                            </span>
                            {isRevoked ? (
                              <Badge variant="outline" className="text-[10px] text-red-400 border-red-500/30">
                                Revoked
                              </Badge>
                            ) : isExpired ? (
                              <Badge variant="outline" className="text-[10px] text-amber-400 border-amber-500/30">
                                Expired
                              </Badge>
                            ) : (
                              <Badge className="bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold">
                                Active
                              </Badge>
                            )}
                          </div>

                          <p className="font-mono text-xs text-muted-foreground">
                            {k.key_prefix}••••••••••••••••••••••••
                          </p>

                          <div className="flex flex-wrap gap-1">
                            {k.scopes.map((s) => (
                              <Badge key={s} variant="secondary" className="font-mono text-[10px]">
                                {s}
                              </Badge>
                            ))}
                            {k.allowed_ips && k.allowed_ips.length > 0 && (
                              <Badge variant="outline" className="text-[10px] border-blue-500/40 text-blue-400">
                                IP Lock: {k.allowed_ips.join(', ')}
                              </Badge>
                            )}
                          </div>

                          <p className="text-[11px] text-muted-foreground">
                            Created {new Date(k.created_at).toLocaleDateString()} ·{' '}
                            {k.last_used_at
                              ? `Last used ${new Date(k.last_used_at).toLocaleString()}`
                              : 'Never used yet'}
                            {k.expires_at ? ` · Expires ${new Date(k.expires_at).toLocaleDateString()}` : ''}
                          </p>
                        </div>

                        {!isRevoked && !isExpired && canEditSettings && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={revokingId === k.id}
                            onClick={() => handleRevokeKey(k)}
                            className="border-red-500/40 text-red-500 hover:bg-red-500/10"
                          >
                            {revokingId === k.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                Revoke
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================= TAB 3: OUTGOING WEBHOOKS ================= */}
        <TabsContent value="webhooks" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Outgoing Event Webhooks</CardTitle>
                <CardDescription className="text-xs">
                  Receive real-time HTTPS POST callbacks in your external app when a customer replies or message delivery status changes (`sent` → `delivered` → `read`). Signed with <code className="text-xs">X-Wacrm-Signature</code> (HMAC-SHA256).
                </CardDescription>
              </div>
              {canEditSettings && (
                <Button
                  size="sm"
                  onClick={() => {
                    setRevealedWhSecret(null);
                    setWhUrl('');
                    setCreateWhOpen(true);
                  }}
                  className="bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-xl h-9 shadow-xs gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Add Webhook Endpoint
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {webhooks.length === 0 ? (
                <div className="py-10 text-center">
                  <Globe className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">No webhook endpoints registered</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Register your server URL (e.g. <code className="text-xs">https://api.yoursite.com/webhooks/whatsapp</code>) to receive inbound replies & read receipts.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {webhooks.map((wh) => (
                    <div
                      key={wh.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs sm:text-sm font-semibold break-all">
                            {wh.url}
                          </span>
                          <Badge
                            className={
                              wh.is_active
                                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold'
                                : 'bg-muted text-muted-foreground text-[10px]'
                            }
                          >
                            {wh.is_active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {wh.events.map((ev) => (
                            <Badge key={ev} variant="secondary" className="font-mono text-[10px]">
                              {ev}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {wh.last_delivery_at
                            ? `Last delivered ${new Date(wh.last_delivery_at).toLocaleString()}`
                            : 'No deliveries yet'}
                          {wh.failure_count > 0 ? ` · ${wh.failure_count} consecutive failures` : ''}
                        </p>
                      </div>

                      {canEditSettings && (
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={wh.is_active}
                            onCheckedChange={(checked) => handleToggleWebhook(wh, checked)}
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pingingWhId === wh.id}
                            onClick={() => handlePingWebhook(wh)}
                            className="text-xs"
                          >
                            {pingingWhId === wh.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <>
                                <Send className="mr-1 h-3.5 w-3.5" />
                                Test Ping
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteWebhook(wh)}
                            className="border-red-500/40 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================= TAB 4: LIVE API REQUEST LOGS ================= */}
        <TabsContent value="logs">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Recent External API Activity</CardTitle>
                <CardDescription className="text-xs">
                  Real-time audit trail of requests made using your workspace API keys.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => void loadAll()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Refresh Logs
              </Button>
            </CardHeader>
            <CardContent>
              {logs.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  No external API requests logged yet. Fire a test call from the Playground tab!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className="py-2.5 pr-4 font-semibold">Timestamp</th>
                        <th className="py-2.5 pr-4 font-semibold">Endpoint</th>
                        <th className="py-2.5 pr-4 font-semibold">Status</th>
                        <th className="py-2.5 pr-4 font-semibold">Target / Type</th>
                        <th className="py-2.5 pr-4 font-semibold">API Key</th>
                        <th className="py-2.5 font-semibold">Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">
                            {new Date(l.created_at).toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-4 font-mono">
                            <span className="font-bold text-foreground">{l.method}</span>{' '}
                            {l.endpoint}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge
                              className={
                                l.status >= 200 && l.status < 300
                                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30 text-[10px]'
                                  : 'bg-red-500/15 text-red-500 border-red-500/30 text-[10px]'
                              }
                            >
                              {l.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-muted-foreground">
                            {l.to ? `${l.to} (${l.message_type || 'msg'})` : l.message_type || '—'}
                            {l.error && (
                              <span className="block text-[11px] text-red-400">{l.error}</span>
                            )}
                          </td>
                          <td className="py-2.5 pr-4">{l.key_name || 'API Key'}</td>
                          <td className="py-2.5 text-muted-foreground">
                            {l.duration_ms != null ? `${l.duration_ms}ms` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================= TAB 5: REST ENDPOINTS REFERENCE ================= */}
        <TabsContent value="reference">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">REST API v1 Endpoints Reference</CardTitle>
              <CardDescription className="text-xs">
                Base URL: <code className="font-mono text-foreground">{baseUrl}/api/v1</code> · Pass your key via{' '}
                <code className="font-mono">Authorization: Bearer wacrm_live_...</code> or{' '}
                <code className="font-mono">X-API-Key: wacrm_live_...</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {[
                {
                  method: 'GET',
                  path: '/api/v1/me',
                  scope: 'none',
                  desc: 'Verify API key health, bound workspace ID/name, and granted scopes.',
                },
                {
                  method: 'POST',
                  path: '/api/v1/messages',
                  scope: 'messages:send',
                  desc: 'Send single WhatsApp message (Template, Text, Image, Video, Document, Audio, or Interactive Buttons) to any E.164 phone number and sync into Shared Inbox.',
                },
                {
                  method: 'POST',
                  path: '/api/v1/broadcasts',
                  scope: 'broadcasts:send',
                  desc: 'Trigger bulk Meta-approved template broadcast (up to 1,000 recipients per request) with per-recipient dynamic variables.',
                },
                {
                  method: 'GET',
                  path: '/api/v1/broadcasts/{id}',
                  scope: 'broadcasts:send',
                  desc: 'Poll live sent, delivered, read, replied, and failed counters for an API broadcast.',
                },
                {
                  method: 'GET / POST',
                  path: '/api/v1/contacts',
                  scope: 'contacts:read / contacts:write',
                  desc: 'List CRM contacts or create/upsert leads with tags directly from external forms/CRMs.',
                },
                {
                  method: 'GET',
                  path: '/api/v1/conversations',
                  scope: 'conversations:read',
                  desc: 'Fetch conversation threads and read message history.',
                },
                {
                  method: 'GET / POST',
                  path: '/api/v1/webhooks',
                  scope: 'webhooks:manage',
                  desc: 'Programmatically register HTTPS webhook receivers for inbound replies and delivery receipts.',
                },
              ].map((ep) => (
                <div
                  key={ep.path}
                  className="flex flex-col gap-1.5 rounded-xl border border-border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px] font-bold">
                        {ep.method}
                      </Badge>
                      <code className="font-mono font-semibold text-foreground">{ep.path}</code>
                    </div>
                    <p className="text-muted-foreground">{ep.desc}</p>
                  </div>
                  <Badge variant="secondary" className="self-start sm:self-center font-mono text-[10px]">
                    Scope: {ep.scope}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ================= DIALOG: GENERATE API KEY ================= */}
      <Dialog
        open={createKeyOpen}
        onOpenChange={(open) => {
          setCreateKeyOpen(open);
          if (!open) setRevealedKey(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {revealedKey ? (
            <>
              <DialogHeader>
                <DialogTitle>Copy Your New Secret API Key</DialogTitle>
                <DialogDescription>
                  Save this key securely in your external server&apos;s <code className="text-xs">.env</code> file. For your security, we only store its SHA-256 hash and cannot display it again.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2">
                <Label className="text-xs">Secret Key (Auto-filled into Playground)</Label>
                <div className="flex gap-2">
                  <Input readOnly value={revealedKey} className="font-mono text-xs" />
                  <Button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(revealedKey);
                      toast.success('API Key copied!');
                    }}
                  >
                    <Copy className="mr-1.5 h-4 w-4" />
                    Copy
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setCreateKeyOpen(false)}>Done</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Generate External Integration API Key</DialogTitle>
                <DialogDescription>
                  Grant granular permissions and optional IP restrictions for your external project.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-1">
                <div className="space-y-1.5">
                  <Label className="text-xs">Project / Integration Name</Label>
                  <Input
                    placeholder="e.g. E-Commerce OTP Server / ERP Billing"
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">Permissions (Scopes)</Label>
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-border p-3 max-h-52 overflow-y-auto">
                    {API_SCOPES.map((scope) => (
                      <label key={scope} className="flex items-start gap-2.5 cursor-pointer text-xs">
                        <Checkbox
                          checked={keyScopes.includes(scope)}
                          onCheckedChange={(c) =>
                            setKeyScopes((prev) =>
                              c === true ? [...prev, scope] : prev.filter((s) => s !== scope)
                            )
                          }
                          className="mt-0.5"
                        />
                        <div>
                          <span className="font-mono font-semibold block">{scope}</span>
                          <span className="text-muted-foreground">{SCOPE_DESCRIPTIONS[scope]}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Allowed Server IPs (Optional)</Label>
                    <Input
                      placeholder="e.g. 203.0.113.10, 198.51.100.4"
                      value={allowedIpsRaw}
                      onChange={(e) => setAllowedIpsRaw(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Leave empty to allow requests from any server IP.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Key Expiration</Label>
                    <Select value={expiryDays} onValueChange={(v) => v && setExpiryDays(v)}>
                      <SelectTrigger className="text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="never">Never expires</SelectItem>
                        <SelectItem value="30">30 days</SelectItem>
                        <SelectItem value="90">90 days</SelectItem>
                        <SelectItem value="365">1 year</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateKeyOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateKey} disabled={creatingKey} className="bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-xl shadow-xs">
                  {creatingKey ? <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" /> : null}
                  Generate Secret Key
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ================= DIALOG: REGISTER WEBHOOK ================= */}
      <Dialog
        open={createWhOpen}
        onOpenChange={(open) => {
          setCreateWhOpen(open);
          if (!open) setRevealedWhSecret(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {revealedWhSecret ? (
            <>
              <DialogHeader>
                <DialogTitle>Copy Webhook Signing Secret</DialogTitle>
                <DialogDescription>
                  Use this secret to verify the <code className="text-xs">X-Wacrm-Signature</code> HMAC-SHA256 header on incoming webhook deliveries. Shown once!
                </DialogDescription>
              </DialogHeader>
              <div className="flex gap-2 py-2">
                <Input readOnly value={revealedWhSecret} className="font-mono text-xs" />
                <Button
                  onClick={async () => {
                    await navigator.clipboard.writeText(revealedWhSecret);
                    toast.success('Signing secret copied!');
                  }}
                >
                  <Copy className="mr-1.5 h-4 w-4" />
                  Copy
                </Button>
              </div>
              <DialogFooter>
                <Button onClick={() => setCreateWhOpen(false)}>Done</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Register Outgoing Webhook</DialogTitle>
                <DialogDescription>
                  We will send signed HTTPS POST JSON events to your URL whenever subscribed events occur.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-1">
                <div className="space-y-1.5">
                  <Label className="text-xs">Destination HTTPS URL</Label>
                  <Input
                    placeholder="https://api.yourproject.com/webhooks/whatsapp"
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">Events to Subscribe</Label>
                  <div className="space-y-2 rounded-xl border border-border p-3">
                    {WEBHOOK_EVENTS.map((ev) => (
                      <label key={ev} className="flex items-start gap-2.5 cursor-pointer text-xs">
                        <Checkbox
                          checked={whEvents.includes(ev)}
                          onCheckedChange={(c) =>
                            setWhEvents((prev) =>
                              c === true ? [...prev, ev] : prev.filter((x) => x !== ev)
                            )
                          }
                          className="mt-0.5"
                        />
                        <div>
                          <span className="font-mono font-semibold block">{ev}</span>
                          <span className="text-muted-foreground">
                            {WEBHOOK_EVENT_DESCRIPTIONS[ev]}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateWhOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateWebhook} disabled={creatingWh} className="bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-xl shadow-xs">
                  {creatingWh ? <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" /> : null}
                  Register Endpoint
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
