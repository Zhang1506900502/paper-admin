import type { RoutingBinding, RoutingService } from '@/service/api/model-routing';

export interface ServiceDomainMeta {
  id: string;
  name: string;
  description: string;
  icon: string;
  tone: 'blue' | 'teal' | 'violet' | 'amber' | 'rose' | 'slate';
  order: number;
}

export interface ServiceDomainGroup {
  domain: ServiceDomainMeta;
  services: RoutingService[];
}

export interface EffectiveModelRateInfo {
  inputRate: number;
  cachedInputRate: number;
  outputRate: number;
  imageChars: number;
  hasCustomText: boolean;
  hasCustomImage: boolean;
}

export const SERVICE_DESCRIPTIONS: Record<string, string> = {
  academic_agent: '前端编辑页右侧 AI 对话与修订助手。按本轮实际模型输入/输出 × 费率实时扣除字符。',
  literature_qa: '个人文献库问答分析。按实际模型输入/输出 × 费率实时扣除字符。',
  academic_text: '一键长文生成的正文写作与段落扩写服务。',
  academic_json: '大纲解析、结构化参数提取与辅助规划服务。',
  academic_outline: '题目元数据提取、参考提纲规划和结构审核，可独立设置主备模型。',
  academic_stream: '文本润色、改写、扩写、降重等流式增强服务。',
  academic_image: '编辑页 AI 绘图与论文插图生成，按图片模型配置的「单次出图字符数」扣费。',
  presentation_image: 'PPT 智能视觉模式的单页视觉稿生成与封面去字编辑，按图片模型配置的「单次出图字符数」扣费。',
  presentation_vision:
    'PPT 智能视觉模式的版面检测与反建（需绑定支持图片输入的多模态视觉模型，如 Qwen-VL / Gemini / GPT-4o）。',
  pdf_vision:
    'PDF 视觉版面解析与表格/公式区域识别（需绑定支持图片输入的多模态视觉模型，如 GPT-4o / GPT-5 / Gemini Pro / Claude / Qwen-VL）。',
  pdf_translation:
    'PDF 版面单元的学术内容翻译与公式占位符保真修复（需支持结构化输出的文本或多模态模型）。',
  literature_metadata: '上传文献的元数据提取与知识切片整理。',
  content_safety_guard:
    '所有 LLM 请求在余额预检通过后的强制合规审核（强烈建议绑定最低成本、低延迟的轻量模型，如 Qwen-Flash / DeepSeek / GPT-4o-mini / Gemini Flash-Lite），用于严格拦截 Prompt 爬取、指令注入、涉政与违法违规内容。'
};

export const CAPABILITY_LABELS: Record<string, string> = {
  tools: '工具调用',
  structured: '结构化',
  stream: '流式',
  vision: '视觉多模态',
  image: '图像生成'
};

export const TIMEOUT_PRESETS = [
  { label: '10 秒', ms: 10000 },
  { label: '30 秒', ms: 30000 },
  { label: '2 分钟', ms: 120000 },
  { label: '5 分钟', ms: 300000 },
  { label: '30 分钟', ms: 1800000 }
] as const;

export const RETRY_OPTIONS = [
  { label: '不重试', short: '0 次', value: 0 },
  { label: '1 次', short: '1 次', value: 1 },
  { label: '2 次', short: '2 次', value: 2 }
] as const;

const KNOWN_DOMAINS: Record<string, ServiceDomainMeta> = {
  academic: {
    id: 'academic',
    name: '论文写作与编辑',
    description: '正文生成、提纲规划、流式润色、编辑助手与论文插图',
    icon: 'mdi:file-document-edit-outline',
    tone: 'blue',
    order: 10
  },
  literature: {
    id: 'literature',
    name: '文献与文档处理',
    description: '文献库问答分析、元数据提取与知识切片整理',
    icon: 'mdi:book-open-page-variant-outline',
    tone: 'teal',
    order: 20
  },
  presentation: {
    id: 'presentation',
    name: 'PPT 视觉演示',
    description: '演示稿视觉生图、封面编辑与版面视觉反建',
    icon: 'mdi:presentation',
    tone: 'violet',
    order: 30
  },
  pdf_translation: {
    id: 'pdf_translation',
    name: 'PDF 翻译',
    description: 'PDF 视觉版面解析、公式表格保真与多语种文档翻译',
    icon: 'mdi:file-pdf-box',
    tone: 'rose',
    order: 35
  },
  coding: {
    id: 'coding',
    name: '代码与科研计算',
    description: '代码生成、实验脚本辅助与科研编程服务',
    icon: 'mdi:code-braces',
    tone: 'blue',
    order: 40
  },
  data: {
    id: 'data',
    name: '数据与图表分析',
    description: '统计建模、数据分析与可视化图表生成',
    icon: 'mdi:chart-box-outline',
    tone: 'teal',
    order: 50
  },
  review: {
    id: 'review',
    name: '审稿与质量检测',
    description: '学术规范检查、同行评审模拟与质量评估',
    icon: 'mdi:clipboard-check-outline',
    tone: 'violet',
    order: 60
  },
  translation: {
    id: 'translation',
    name: '翻译与语言润色',
    description: '多语种翻译、学术表达润色与术语校对',
    icon: 'mdi:translate',
    tone: 'teal',
    order: 70
  },
  media: {
    id: 'media',
    name: '音视频与多模态',
    description: '语音转写、多媒体理解与跨模态生成',
    icon: 'mdi:multimedia',
    tone: 'violet',
    order: 80
  },
  search: {
    id: 'search',
    name: '检索与知识库',
    description: '学术检索、语义召回与知识库增强服务',
    icon: 'mdi:database-search-outline',
    tone: 'blue',
    order: 85
  },
  safety: {
    id: 'safety',
    name: '安全与合规风控',
    description: '请求合规审核、防注入拦截与内容风控策略',
    icon: 'mdi:shield-check-outline',
    tone: 'amber',
    order: 90
  },
  other: {
    id: 'other',
    name: '其他扩展服务',
    description: '新增业务领域的独立模型路由服务',
    icon: 'mdi:puzzle-outline',
    tone: 'slate',
    order: 999
  }
};

const CODE_TO_DOMAIN: Record<string, string> = {
  academic_agent: 'academic',
  academic_text: 'academic',
  academic_outline: 'academic',
  academic_json: 'academic',
  academic_stream: 'academic',
  academic_image: 'academic',
  literature_qa: 'literature',
  literature_metadata: 'literature',
  pdf_vision: 'pdf_translation',
  pdf_translation: 'pdf_translation',
  presentation_image: 'presentation',
  presentation_vision: 'presentation',
  content_safety_guard: 'safety'
};

const PREFIX_TO_DOMAIN: Array<[string, string]> = [
  ['academic_', 'academic'],
  ['paper_', 'academic'],
  ['writing_', 'academic'],
  ['literature_', 'literature'],
  ['pdf_', 'pdf_translation'],
  ['doc_', 'literature'],
  ['presentation_', 'presentation'],
  ['ppt_', 'presentation'],
  ['slide_', 'presentation'],
  ['code_', 'coding'],
  ['coding_', 'coding'],
  ['data_', 'data'],
  ['stats_', 'data'],
  ['chart_', 'data'],
  ['review_', 'review'],
  ['audit_', 'review'],
  ['check_', 'review'],
  ['translate_', 'translation'],
  ['translation_', 'translation'],
  ['audio_', 'media'],
  ['voice_', 'media'],
  ['video_', 'media'],
  ['media_', 'media'],
  ['search_', 'search'],
  ['rag_', 'search'],
  ['knowledge_', 'search'],
  ['content_safety', 'safety'],
  ['safety_', 'safety'],
  ['guard_', 'safety']
];

const SERVICE_PRIORITY_IN_DOMAIN: Record<string, number> = {
  academic_agent: 1,
  academic_text: 2,
  academic_outline: 3,
  academic_stream: 4,
  academic_json: 5,
  academic_image: 6,
  literature_qa: 1,
  literature_metadata: 2,
  pdf_vision: 1,
  pdf_translation: 2,
  presentation_image: 1,
  presentation_vision: 2,
  content_safety_guard: 1
};

export function resolveKnownDomainId(code: string): string | null {
  if (CODE_TO_DOMAIN[code]) return CODE_TO_DOMAIN[code];
  const lower = code.toLowerCase();
  for (const [prefix, domainId] of PREFIX_TO_DOMAIN) {
    if (lower.startsWith(prefix)) return domainId;
  }
  return null;
}

export function getServiceDomainMeta(
  service: RoutingService,
  dynamicPrefixCounts?: Map<string, number>
): ServiceDomainMeta {
  const knownId = resolveKnownDomainId(service.code);
  if (knownId && KNOWN_DOMAINS[knownId]) {
    return KNOWN_DOMAINS[knownId];
  }
  const underscoreIdx = service.code.indexOf('_');
  if (underscoreIdx > 1) {
    const prefix = service.code.slice(0, underscoreIdx).toLowerCase();
    if (!dynamicPrefixCounts || (dynamicPrefixCounts.get(prefix) ?? 0) >= 2) {
      const displayName = prefix.toUpperCase();
      return {
        id: `domain_${prefix}`,
        name: `${displayName} 领域服务`,
        description: `前缀为 ${prefix}_* 的扩展模型路由服务`,
        icon: 'mdi:cube-outline',
        tone: 'slate',
        order: 500
      };
    }
  }
  return KNOWN_DOMAINS.other;
}

export function groupServicesByDomain(services: RoutingService[]): ServiceDomainGroup[] {
  const dynamicPrefixCounts = new Map<string, number>();
  for (const svc of services) {
    if (resolveKnownDomainId(svc.code)) continue;
    const idx = svc.code.indexOf('_');
    if (idx > 1) {
      const prefix = svc.code.slice(0, idx).toLowerCase();
      dynamicPrefixCounts.set(prefix, (dynamicPrefixCounts.get(prefix) ?? 0) + 1);
    }
  }

  const groupMap = new Map<string, ServiceDomainGroup>();
  for (const svc of services) {
    const domain = getServiceDomainMeta(svc, dynamicPrefixCounts);
    let group = groupMap.get(domain.id);
    if (!group) {
      group = { domain, services: [] };
      groupMap.set(domain.id, group);
    }
    group.services.push(svc);
  }

  const groups = Array.from(groupMap.values());
  groups.sort((a, b) => a.domain.order - b.domain.order || a.domain.name.localeCompare(b.domain.name));
  for (const group of groups) {
    group.services.sort((a, b) => {
      const pa = SERVICE_PRIORITY_IN_DOMAIN[a.code] ?? 99;
      const pb = SERVICE_PRIORITY_IN_DOMAIN[b.code] ?? 99;
      if (pa !== pb) return pa - pb;
      return a.name.localeCompare(b.name);
    });
  }
  return groups;
}

export function getServiceDescription(service: RoutingService): string {
  return SERVICE_DESCRIPTIONS[service.code] || '';
}

export function getCapabilityLabel(capability: string): string {
  return CAPABILITY_LABELS[capability] || capability;
}

export function bindingPairKey(binding: Pick<RoutingBinding, 'provider_id' | 'model_id'>): string {
  return `${binding.provider_id}::${binding.model_id}`;
}

export function recommendedTimeoutMs(service: Pick<RoutingService, 'code' | 'kind'>): number {
  if (service.code === 'content_safety_guard') return 10000;
  if (['academic_text', 'academic_json', 'academic_stream'].includes(service.code)) return 1800000;
  if (service.kind === 'image') return 300000;
  if (service.code === 'pdf_vision') return 240000;
  if (service.code === 'pdf_translation') return 120000;
  if (['academic_agent', 'academic_outline', 'literature_qa', 'literature_metadata'].includes(service.code)) {
    return 120000;
  }
  return 30000;
}

export function formatTimeoutLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  if (ms >= 60000 && ms % 60000 === 0) return `${ms / 60000} 分钟`;
  if (ms >= 60000) return `${(ms / 60000).toFixed(1)} 分钟`;
  return `${Math.round(ms / 1000)} 秒`;
}

export function getServiceHealth(service: RoutingService): 'healthy' | 'single' | 'warning' | 'disabled' {
  const activeCount = service.bindings.filter(b => b.enabled).length;
  if (!service.enabled) return 'disabled';
  if (activeCount === 0) return 'warning';
  if (activeCount === 1) return 'single';
  return 'healthy';
}
