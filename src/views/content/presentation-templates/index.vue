<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, reactive, ref } from 'vue';
import type { DataTableColumns, SelectOption } from 'naive-ui';
import { NButton, NImage, NPopconfirm, NSpace, NSwitch, NTag, NTooltip, useThemeVars } from 'naive-ui';
import auroraCover from '@/assets/ppt-templates/aurora-fluid.webp';
import monoCover from '@/assets/ppt-templates/mono-architecture.webp';
import springCover from '@/assets/ppt-templates/spring-botanical.webp';
import scholarCover from '@/assets/ppt-templates/scholar-blue.webp';
import paperCover from '@/assets/ppt-templates/paper-minimal.webp';
import editorialCover from '@/assets/ppt-templates/editorial-red.webp';
import midnightCover from '@/assets/ppt-templates/midnight-tech.webp';
import {
  deletePresentationTemplate,
  fetchPresentationTemplateSlides,
  fetchPresentationTemplates,
  resolvePresentationAssetUrl,
  updatePresentationTemplate,
  uploadPresentationTemplate
} from '@/service/api/templates';
import type {
  PresentationTemplate,
  PresentationTemplateMetadata,
  PresentationTemplateSlide,
  PresentationTemplateSlidesResponse,
  PresentationTemplateStatus
} from '@/service/api/templates';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'PresentationTemplateAdmin' });

const MAX_PPTX_SIZE = 24 * 1024 * 1024;

const themeVars = useThemeVars();
const pageStyle = computed(() => ({
  '--tpl-card-bg': themeVars.value.cardColor,
  '--tpl-surface-bg': themeVars.value.bodyColor,
  '--tpl-border-color': themeVars.value.borderColor,
  '--tpl-muted-color': themeVars.value.textColor3,
  '--tpl-text-color': themeVars.value.textColor1,
  '--tpl-primary-color': themeVars.value.primaryColor
}));

const authStore = useAuthStore();
const canManage = computed(() => authStore.userInfo.buttons.includes('template:manage'));

const primaryCategories = [
  { label: '商务', value: 'business' },
  { label: '学术', value: 'academic' },
  { label: '科技', value: 'technology' },
  { label: '创意', value: 'creative' },
  { label: '教育', value: 'education' }
];

const sceneCategoryOptions = [
  { label: '学术答辩', value: '学术答辩' },
  { label: '总结汇报', value: '总结汇报' },
  { label: '教育培训', value: '教育培训' },
  { label: '商业计划', value: '商业计划' },
  { label: '科技发布', value: '科技发布' },
  { label: '调研分析', value: '调研分析' },
  { label: '党政人文', value: '党政人文' },
  { label: '极简商务', value: '极简商务' }
];

const filterCategoryOptions = [{ label: '全部分类', value: '' }, ...sceneCategoryOptions, ...primaryCategories];

const colorFamilyOptions = [
  { label: '科技蓝', value: 'blue', hex: '#2563eb' },
  { label: '曜石黑', value: 'dark', hex: '#111827' },
  { label: '青绿', value: 'green', hex: '#10b981' },
  { label: '暖金橙', value: 'amber', hex: '#f59e0b' },
  { label: '绯红', value: 'red', hex: '#ef4444' },
  { label: '极简灰白', value: 'neutral', hex: '#94a3b8' }
];

const filterColorOptions = [{ label: '全部色系', value: '', hex: '' }, ...colorFamilyOptions];

const toneOptions = [
  { label: '浅色', value: 'light' },
  { label: '深色', value: 'dark' }
];

const filterToneOptions = [{ label: '全部明暗', value: '' }, ...toneOptions];

const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '已就绪 (ready)', value: 'ready' },
  { label: '解析中 (processing)', value: 'processing' },
  { label: '等待解析 (pending)', value: 'pending' },
  { label: '解析失败 (failed)', value: 'failed' }
];

const ownerTypeOptions = [
  { label: '全部归属', value: '' },
  { label: '系统官方', value: 'system' },
  { label: '机构模板', value: 'org' },
  { label: '用户模板', value: 'user' }
];

const statusMeta: Record<
  PresentationTemplateStatus,
  { label: string; type: 'default' | 'warning' | 'success' | 'error' }
> = {
  pending: { label: '等待解析', type: 'default' },
  processing: { label: '解析中', type: 'warning' },
  ready: { label: '已就绪', type: 'success' },
  failed: { label: '解析失败', type: 'error' }
};

const layoutRoleMeta: Record<string, { label: string; type: 'default' | 'primary' | 'info' | 'success' | 'warning' }> =
  {
    cover: { label: '封面', type: 'primary' },
    toc: { label: '目录', type: 'info' },
    section: { label: '章节过渡', type: 'warning' },
    bullets: { label: '要点正文', type: 'default' },
    two_column: { label: '双栏对比', type: 'info' },
    metrics: { label: '数据指标', type: 'success' },
    process: { label: '流程步骤', type: 'warning' },
    chart_data: { label: '图表数据', type: 'success' },
    image_focus: { label: '图文展示', type: 'primary' },
    closing: { label: '致谢结尾', type: 'default' }
  };

const localTemplateCovers: Record<string, string> = {
  'aurora-fluid': auroraCover,
  'mono-architecture': monoCover,
  'spring-botanical': springCover,
  'scholar-blue': scholarCover,
  'paper-minimal': paperCover,
  'editorial-red': editorialCover,
  'midnight-tech': midnightCover
};

const items = ref<PresentationTemplate[]>([]);
const total = ref(0);
const loading = ref(false);
const saving = ref(false);
const pendingIds = ref<Set<string>>(new Set());

const filters = reactive({
  keyword: '',
  category: '',
  color: '',
  tone: '',
  status: '',
  owner_type: '',
  page: 1,
  page_size: 20
});

const editing = ref<PresentationTemplate | null>(null);
const showForm = ref(false);
const selectedFile = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const dragActive = ref(false);
const categoryTouched = ref(false);

const form = reactive<PresentationTemplateMetadata & { id: string }>({
  id: '',
  name: '',
  description: '',
  category: 'business',
  categories: [],
  tags: [],
  color_family: 'blue',
  tone: 'light',
  badge: '',
  featured: false,
  enabled: true,
  sort_order: 100
});

const showPreview = ref(false);
const previewLoading = ref(false);
const previewTemplate = ref<PresentationTemplate | null>(null);
const previewData = ref<PresentationTemplateSlidesResponse | null>(null);

let pollTimer: ReturnType<typeof setInterval> | undefined;
let listRequestId = 0;
let previewRequestId = 0;

function inferPrimaryCategory(categories: string[]): string {
  const first = categories[0] || '';
  if (first === '学术答辩' || first === '调研分析') return 'academic';
  if (first === '科技发布') return 'technology';
  if (first === '教育培训') return 'education';
  if (first === '党政人文') return 'creative';
  if (first === '总结汇报' || first === '商业计划' || first === '极简商务') return 'business';
  return 'business';
}

function getCategoryLabel(value: string): string {
  return primaryCategories.find(c => c.value === value)?.label || value;
}

function getColorInfo(value: string) {
  return colorFamilyOptions.find(c => c.value === value) || { label: value || '未设置', value, hex: '#94a3b8' };
}

function getSourceKindInfo(sourceKind: string): { label: string; type: 'primary' | 'info' | 'default' } {
  if (sourceKind === 'ai_generated') return { label: 'AI生成', type: 'info' };
  if (sourceKind === 'ooxml_pack' || !sourceKind) return { label: '官方PPTX', type: 'primary' };
  return { label: sourceKind, type: 'default' };
}

function getOwnerLabel(ownerType: string): string {
  if (ownerType === 'user') return '用户';
  if (ownerType === 'org') return '机构';
  return '';
}

function getLayoutRoleInfo(role: string) {
  return layoutRoleMeta[role] || { label: role || '通用版式', type: 'default' as const };
}

function resolveCoverUrl(item: PresentationTemplate): string {
  if (item.cover_data_url) return item.cover_data_url;
  if (item.cover_image_url) return resolvePresentationAssetUrl(item.cover_image_url);
  if (item.composite_image_url) return resolvePresentationAssetUrl(item.composite_image_url);
  return localTemplateCovers[item.id] || '';
}

function resolveSlideThumbUrl(slide: PresentationTemplateSlide, template: PresentationTemplate | null): string {
  if (slide.thumbnail_url) return resolvePresentationAssetUrl(slide.thumbnail_url);
  if (slide.slide_index === 1 && template) return resolveCoverUrl(template);
  return '';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderColorOptionLabel(option: SelectOption) {
  const hex = typeof option.hex === 'string' ? option.hex : '';
  return h('div', { class: 'color-option-label' }, [
    hex
      ? h('span', {
          class: 'color-swatch-dot',
          style: { backgroundColor: hex }
        })
      : null,
    h('span', {}, String(option.label || ''))
  ]);
}

function isPending(id: string) {
  return pendingIds.value.has(id);
}

function setPending(id: string, pending: boolean) {
  const next = new Set(pendingIds.value);
  if (pending) next.add(id);
  else next.delete(id);
  pendingIds.value = next;
}

function toMetadataPayload(
  item: PresentationTemplate,
  patch: Partial<PresentationTemplateMetadata> = {}
): PresentationTemplateMetadata {
  const categories = patch.categories ?? (Array.isArray(item.categories) ? [...item.categories] : []);
  const tags = patch.tags ?? (Array.isArray(item.tags) ? [...item.tags] : []);
  return {
    name: patch.name ?? item.name,
    description: patch.description ?? item.description ?? '',
    category: patch.category ?? (item.category || inferPrimaryCategory(categories)),
    categories,
    tags,
    color_family: patch.color_family ?? (item.color_family || 'blue'),
    tone: (patch.tone ?? (item.tone === 'dark' ? 'dark' : 'light')) as 'light' | 'dark',
    badge: patch.badge ?? item.badge ?? '',
    featured: patch.featured ?? Boolean(item.featured),
    enabled: patch.enabled ?? Boolean(item.enabled),
    sort_order: patch.sort_order ?? item.sort_order ?? 100
  };
}

async function load() {
  if (!canManage.value) return;
  const reqId = ++listRequestId;
  loading.value = true;
  try {
    const { data } = await fetchPresentationTemplates({ ...filters });
    if (reqId === listRequestId && data) {
      items.value = Array.isArray(data.items) ? data.items : [];
      total.value = typeof data.total === 'number' ? data.total : items.value.length;
    }
  } finally {
    if (reqId === listRequestId) loading.value = false;
  }
}

function handleSearch() {
  filters.page = 1;
  load();
}

function handleResetFilters() {
  filters.keyword = '';
  filters.category = '';
  filters.color = '';
  filters.tone = '';
  filters.status = '';
  filters.owner_type = '';
  filters.page = 1;
  load();
}

function openCreateModal() {
  editing.value = null;
  categoryTouched.value = false;
  Object.assign(form, {
    id: '',
    name: '',
    description: '',
    category: 'business',
    categories: [],
    tags: [],
    color_family: 'blue',
    tone: 'light',
    badge: '官方PPTX',
    featured: false,
    enabled: true,
    sort_order: 100
  });
  selectedFile.value = null;
  dragActive.value = false;
  if (fileInput.value) fileInput.value.value = '';
  showForm.value = true;
}

function openEditModal(item: PresentationTemplate) {
  editing.value = item;
  categoryTouched.value = true;
  Object.assign(form, {
    id: item.id,
    ...toMetadataPayload(item)
  });
  selectedFile.value = null;
  dragActive.value = false;
  if (fileInput.value) fileInput.value.value = '';
  showForm.value = true;
}

function handleCategoriesUpdate(values: string[]) {
  form.categories = values;
  if (!editing.value && !categoryTouched.value && values.length > 0) {
    form.category = inferPrimaryCategory(values);
  }
}

function applySelectedFile(file: File | null | undefined) {
  if (!file) {
    selectedFile.value = null;
    return;
  }
  if (!file.name.toLowerCase().endsWith('.pptx')) {
    window.$message?.error('仅支持上传 .pptx 格式的演示文稿模板');
    if (fileInput.value) fileInput.value.value = '';
    selectedFile.value = null;
    return;
  }
  if (file.size > MAX_PPTX_SIZE) {
    window.$message?.error('PPTX 模板文件大小不能超过 24 MB');
    if (fileInput.value) fileInput.value.value = '';
    selectedFile.value = null;
    return;
  }
  selectedFile.value = file;
  if (!form.name.trim()) {
    form.name = file.name.replace(/\.pptx$/i, '').slice(0, 80);
  }
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  applySelectedFile(input.files?.[0]);
}

function onDropFile(event: DragEvent) {
  event.preventDefault();
  dragActive.value = false;
  applySelectedFile(event.dataTransfer?.files?.[0]);
}

function clearSelectedFile() {
  selectedFile.value = null;
  if (fileInput.value) fileInput.value.value = '';
}

async function saveForm() {
  if (!form.name.trim()) {
    window.$message?.warning('请填写模板名称');
    return;
  }
  if (!editing.value && !selectedFile.value) {
    window.$message?.warning('请选择要上传的 .pptx 模板文件');
    return;
  }

  const normalizedCategories = form.categories.map(item => item.trim()).filter(Boolean);
  const normalizedTags = form.tags.map(item => item.trim()).filter(Boolean);
  const payload: PresentationTemplateMetadata = {
    name: form.name.trim(),
    description: form.description.trim(),
    category: form.category || inferPrimaryCategory(normalizedCategories),
    categories: normalizedCategories,
    tags: normalizedTags,
    color_family: form.color_family || 'blue',
    tone: form.tone === 'dark' ? 'dark' : 'light',
    badge: (form.badge || '').trim(),
    featured: Boolean(form.featured),
    enabled: Boolean(form.enabled),
    sort_order: Number.isFinite(form.sort_order) ? form.sort_order : 100
  };

  saving.value = true;
  try {
    const { error } = editing.value
      ? await updatePresentationTemplate(editing.value.id, payload)
      : await uploadPresentationTemplate(selectedFile.value!, payload);
    if (!error) {
      window.$message?.success(editing.value ? 'PPT 模板配置已保存' : 'PPTX 模板已上传并完成解析');
      showForm.value = false;
      if (!editing.value) filters.page = 1;
      await load();
    }
  } finally {
    saving.value = false;
  }
}

async function quickUpdate(
  item: PresentationTemplate,
  patch: Partial<PresentationTemplateMetadata>,
  successMessage: string
) {
  setPending(item.id, true);
  try {
    const payload = toMetadataPayload(item, patch);
    const { data, error } = await updatePresentationTemplate(item.id, payload);
    if (!error) {
      const idx = items.value.findIndex(entry => entry.id === item.id);
      if (idx >= 0) {
        items.value[idx] = data || { ...item, ...payload };
      }
      window.$message?.success(successMessage);
    }
  } finally {
    setPending(item.id, false);
  }
}

async function handleDelete(item: PresentationTemplate) {
  setPending(item.id, true);
  try {
    const { error } = await deletePresentationTemplate(item.id);
    if (!error) {
      window.$message?.success(`模板「${item.name}」已删除`);
      if (items.value.length <= 1 && filters.page > 1) {
        filters.page -= 1;
      }
      await load();
    }
  } finally {
    setPending(item.id, false);
  }
}

async function openPreviewModal(item: PresentationTemplate) {
  const reqId = ++previewRequestId;
  previewTemplate.value = item;
  previewData.value = null;
  showPreview.value = true;
  previewLoading.value = true;
  try {
    const { data } = await fetchPresentationTemplateSlides(item.id);
    if (reqId === previewRequestId && data) {
      previewData.value = data;
    }
  } finally {
    if (reqId === previewRequestId) previewLoading.value = false;
  }
}

const previewSlides = computed(() => previewData.value?.slides || []);

const previewRoleSummary = computed(() => {
  const counts = new Map<string, number>();
  for (const slide of previewSlides.value) {
    const role = slide.layout_role || 'unknown';
    counts.set(role, (counts.get(role) || 0) + 1);
  }
  return Array.from(counts.entries()).map(([role, count]) => ({
    role,
    count,
    ...getLayoutRoleInfo(role)
  }));
});

const columns = computed<DataTableColumns<PresentationTemplate>>(() => [
  {
    title: '封面',
    key: 'cover',
    width: 124,
    render: item => {
      const src = resolveCoverUrl(item);
      if (!src) {
        return h('div', { class: 'table-cover-empty' }, '暂无封面');
      }
      return h(
        'div',
        { class: 'table-cover-box' },
        h(NImage, {
          src,
          alt: `${item.name} 封面`,
          width: 96,
          height: 54,
          objectFit: 'cover',
          imgProps: { loading: 'lazy' }
        })
      );
    }
  },
  {
    title: '模板名称',
    key: 'name',
    minWidth: 220,
    render: item =>
      h('div', { class: 'tpl-name-cell' }, [
        h('div', { class: 'tpl-name-row' }, [
          h('span', { class: 'tpl-name-title' }, item.name),
          item.badge ? h(NTag, { size: 'tiny', bordered: false }, { default: () => item.badge }) : null
        ]),
        item.description ? h('div', { class: 'tpl-name-desc', title: item.description }, item.description) : null,
        h('div', { class: 'tpl-name-meta' }, [
          h('span', { class: 'tpl-id-code' }, item.id),
          h('span', {}, `v${item.version || 1}`),
          item.usage_count > 0 ? h('span', {}, `已用 ${item.usage_count} 次`) : null
        ])
      ])
  },
  {
    title: '分类 / 标签',
    key: 'categories',
    minWidth: 190,
    render: item => {
      const cats =
        Array.isArray(item.categories) && item.categories.length > 0
          ? item.categories
          : item.category
            ? [getCategoryLabel(item.category)]
            : [];
      const tags = Array.isArray(item.tags) ? item.tags : [];
      return h('div', { class: 'tpl-tag-stack' }, [
        h(
          'div',
          { class: 'tpl-tag-row' },
          cats.length
            ? cats.map(cat =>
                h(NTag, { key: `cat-${cat}`, size: 'small', type: 'info', bordered: false }, { default: () => cat })
              )
            : [h('span', { class: 'tpl-muted-text' }, '未分类')]
        ),
        tags.length
          ? h('div', { class: 'tpl-tag-row' }, [
              ...tags
                .slice(0, 4)
                .map(tag =>
                  h(NTag, { key: `tag-${tag}`, size: 'tiny', bordered: false }, { default: () => `#${tag}` })
                ),
              tags.length > 4 ? h('span', { class: 'tpl-muted-text' }, `+${tags.length - 4}`) : null
            ])
          : null
      ]);
    }
  },
  {
    title: '色系',
    key: 'color_family',
    width: 108,
    render: item => {
      const color = getColorInfo(item.color_family);
      return h('div', { class: 'color-option-label' }, [
        h('span', { class: 'color-swatch-dot', style: { backgroundColor: color.hex } }),
        h('span', {}, color.label)
      ]);
    }
  },
  {
    title: '明暗',
    key: 'tone',
    width: 78,
    render: item =>
      h(
        NTag,
        { size: 'small', bordered: false, type: item.tone === 'dark' ? 'default' : 'warning' },
        { default: () => (item.tone === 'dark' ? '深色' : '浅色') }
      )
  },
  {
    title: '页数',
    key: 'slide_count',
    width: 84,
    render: item =>
      h('div', { class: 'tpl-slides-cell' }, [
        h('strong', {}, `${item.slide_count || 0} 页`),
        h('span', { class: 'tpl-muted-text' }, item.aspect_ratio || '16:9')
      ])
  },
  {
    title: '来源',
    key: 'source_kind',
    width: 112,
    render: item => {
      const source = getSourceKindInfo(item.source_kind);
      const ownerLabel = getOwnerLabel(item.owner_type);
      return h('div', { class: 'tpl-tag-row' }, [
        h(NTag, { size: 'small', bordered: false, type: source.type }, { default: () => source.label }),
        ownerLabel ? h(NTag, { size: 'tiny', bordered: false }, { default: () => ownerLabel }) : null
      ]);
    }
  },
  {
    title: '解析状态',
    key: 'status',
    width: 104,
    render: item => {
      const meta = statusMeta[item.status] || { label: item.status || '未知', type: 'default' as const };
      const tag = h(NTag, { size: 'small', type: meta.type, bordered: false }, { default: () => meta.label });
      if (item.status === 'failed' && item.error_message) {
        return h(
          NTooltip,
          {},
          {
            trigger: () => tag,
            default: () => item.error_message
          }
        );
      }
      return tag;
    }
  },
  {
    title: '推荐',
    key: 'featured',
    width: 78,
    render: item =>
      h(NSwitch, {
        size: 'small',
        value: Boolean(item.featured),
        loading: isPending(item.id),
        disabled: !canManage.value || isPending(item.id) || item.status !== 'ready',
        'onUpdate:value': (value: boolean) => {
          quickUpdate(
            item,
            value ? { featured: true, enabled: true } : { featured: false },
            value ? '模板已设为推荐并上架' : '已取消推荐'
          );
        }
      })
  },
  {
    title: '上架',
    key: 'enabled',
    width: 82,
    render: item =>
      h(NSwitch, {
        size: 'small',
        value: Boolean(item.enabled),
        loading: isPending(item.id),
        disabled: !canManage.value || isPending(item.id) || item.status !== 'ready',
        'onUpdate:value': (value: boolean) => {
          quickUpdate(
            item,
            value ? { enabled: true } : { enabled: false, featured: false },
            value ? '模板已上架' : '模板已下架'
          );
        }
      })
  },
  {
    title: '排序',
    key: 'sort_order',
    width: 76
  },
  {
    title: '操作',
    key: 'actions',
    width: 212,
    fixed: 'right',
    render: item =>
      h(
        NSpace,
        { size: 'small', wrap: false },
        {
          default: () => [
            h(
              NButton,
              {
                size: 'small',
                secondary: true,
                type: 'info',
                disabled: !canManage.value || item.status === 'processing' || item.status === 'pending',
                onClick: () => openPreviewModal(item)
              },
              { default: () => '预览全套' }
            ),
            h(
              NButton,
              {
                size: 'small',
                disabled: !canManage.value || isPending(item.id),
                onClick: () => openEditModal(item)
              },
              { default: () => '配置' }
            ),
            h(
              NPopconfirm,
              {
                positiveText: '确认删除',
                negativeText: '取消',
                onPositiveClick: () => handleDelete(item)
              },
              {
                trigger: () =>
                  h(
                    NButton,
                    {
                      size: 'small',
                      type: 'error',
                      secondary: true,
                      loading: isPending(item.id),
                      disabled: !canManage.value || isPending(item.id)
                    },
                    { default: () => '删除' }
                  ),
                default: () => `确定删除模板「${item.name}」吗？删除后不可恢复。`
              }
            )
          ]
        }
      )
  }
]);

function pollPendingTemplates() {
  if (document.hidden || loading.value) return;
  if (items.value.some(item => item.status === 'pending' || item.status === 'processing')) {
    load();
  }
}

function handleVisibilityChange() {
  if (!document.hidden) {
    pollPendingTemplates();
  }
}

onMounted(() => {
  load();
  pollTimer = setInterval(pollPendingTemplates, 4000);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  clearInterval(pollTimer);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  listRequestId += 1;
  previewRequestId += 1;
});
</script>

<template>
  <NSpace vertical :size="16" :style="pageStyle">
    <NCard title="PPT 模板管理">
      <template #header-extra>
        <NSpace :size="10">
          <NButton :loading="loading" :disabled="!canManage" @click="load">刷新</NButton>
          <NButton type="primary" :disabled="!canManage" @click="openCreateModal">上传 PPTX 模板</NButton>
        </NSpace>
      </template>

      <NAlert v-if="!canManage" type="warning" class="mb-4">仅超级管理员和运营管理员可管理 PPT 模板。</NAlert>
      <NAlert type="info" :bordered="false">
        支持直接上传标准
        <code>.pptx</code>
        模板包，后台自动解析页数、色系、版式角色（
        <code>layout_role</code>
        ）并生成缩略图，零代码即可上架至前端模板广场；同时支持多分类、色系、明暗与推荐排序管理。
      </NAlert>

      <div v-if="canManage" class="filter-toolbar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="搜索模板名称、标签或 ID"
          style="width: 240px"
          @keyup.enter="handleSearch"
        />
        <NSelect
          v-model:value="filters.category"
          :options="filterCategoryOptions"
          style="width: 145px"
          @update:value="handleSearch"
        />
        <NSelect
          v-model:value="filters.color"
          :options="filterColorOptions"
          :render-label="renderColorOptionLabel"
          style="width: 145px"
          @update:value="handleSearch"
        />
        <NSelect
          v-model:value="filters.tone"
          :options="filterToneOptions"
          style="width: 120px"
          @update:value="handleSearch"
        />
        <NSelect
          v-model:value="filters.status"
          :options="statusOptions"
          style="width: 165px"
          @update:value="handleSearch"
        />
        <NSelect
          v-model:value="filters.owner_type"
          :options="ownerTypeOptions"
          style="width: 125px"
          @update:value="handleSearch"
        />
        <NButton type="primary" secondary @click="handleSearch">查询</NButton>
        <NButton @click="handleResetFilters">重置</NButton>
      </div>

      <NDataTable
        v-if="canManage"
        class="mt-4"
        :columns="columns"
        :data="items"
        :loading="loading"
        :row-key="(row: PresentationTemplate) => row.id"
        :scroll-x="1460"
      />

      <div v-if="canManage" class="pagination-bar">
        <span class="tpl-muted-text">共 {{ total }} 套模板</span>
        <NPagination
          v-model:page="filters.page"
          v-model:page-size="filters.page_size"
          :item-count="total"
          :page-sizes="[10, 20, 50, 100]"
          show-size-picker
          @update:page="load"
          @update:page-size="
            filters.page = 1;
            load();
          "
        />
      </div>
    </NCard>

    <!-- Upload / Edit PPTX Template Modal -->
    <NModal
      v-model:show="showForm"
      preset="card"
      :title="editing ? '配置 PPT 模板' : '上传 PPTX 模板'"
      style="width: min(680px, 95vw)"
    >
      <NForm :model="form" label-placement="top">
        <NFormItem v-if="!editing" label="PPTX 模板文件（不超过 24 MB）" required>
          <div
            class="pptx-dropzone"
            :class="{ 'is-dragging': dragActive, 'has-file': Boolean(selectedFile) }"
            @dragover.prevent="dragActive = true"
            @dragleave.prevent="dragActive = false"
            @drop="onDropFile"
            @click="fileInput?.click()"
          >
            <input
              ref="fileInput"
              type="file"
              accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              class="pptx-file-input"
              @change="onFileChange"
            />
            <template v-if="selectedFile">
              <div class="pptx-file-selected">
                <div>
                  <div class="pptx-file-name">{{ selectedFile.name }}</div>
                  <div class="pptx-file-meta">{{ formatFileSize(selectedFile.size) }} · 点击或拖入替换</div>
                </div>
                <NButton size="tiny" secondary @click.stop="clearSelectedFile">清除</NButton>
              </div>
            </template>
            <template v-else>
              <div class="pptx-dropzone-title">点击选择或拖拽 .pptx 文件到此处</div>
              <div class="pptx-dropzone-hint">上传后自动解析每页版式角色、可编辑槽位并生成预览图</div>
            </template>
          </div>
        </NFormItem>

        <NFormItem v-if="editing" label="模板 ID">
          <NInput :value="form.id" disabled />
        </NFormItem>

        <NGrid :cols="2" :x-gap="16">
          <NFormItemGi label="模板名称" required>
            <NInput v-model:value="form.name" placeholder="例如：清雅学术蓝答辩模板" :maxlength="80" />
          </NFormItemGi>
          <NFormItemGi label="角标（可选）">
            <NInput v-model:value="form.badge" placeholder="例如：官方PPTX / 精选" :maxlength="30" />
          </NFormItemGi>
        </NGrid>

        <NFormItem label="模板说明">
          <NInput
            v-model:value="form.description"
            type="textarea"
            placeholder="简要介绍适用场景、视觉风格与排版亮点"
            :maxlength="240"
            :rows="3"
          />
        </NFormItem>

        <NGrid :cols="2" :x-gap="16">
          <NFormItemGi label="场景分类（多选）">
            <NSelect
              :value="form.categories"
              :options="sceneCategoryOptions"
              multiple
              filterable
              tag
              clearable
              placeholder="选择或输入多个场景分类"
              @update:value="handleCategoriesUpdate"
            />
          </NFormItemGi>
          <NFormItemGi label="主分类（兼容分组）">
            <NSelect
              v-model:value="form.category"
              :options="primaryCategories"
              @update:value="categoryTouched = true"
            />
          </NFormItemGi>
        </NGrid>

        <NFormItem label="细粒度标签">
          <NDynamicTags v-model:value="form.tags" :max="12" />
        </NFormItem>

        <NGrid :cols="3" :x-gap="16">
          <NFormItemGi label="色系">
            <NSelect
              v-model:value="form.color_family"
              :options="colorFamilyOptions"
              :render-label="renderColorOptionLabel"
            />
          </NFormItemGi>
          <NFormItemGi label="明暗风格">
            <NRadioGroup v-model:value="form.tone">
              <NSpace>
                <NRadio value="light">浅色</NRadio>
                <NRadio value="dark">深色</NRadio>
              </NSpace>
            </NRadioGroup>
          </NFormItemGi>
          <NFormItemGi label="排序（越小越靠前）">
            <NInputNumber v-model:value="form.sort_order" :min="0" :max="1000000" :precision="0" style="width: 100%" />
          </NFormItemGi>
        </NGrid>

        <NFormItem label="展示设置">
          <NSpace align="center" :size="20">
            <NCheckbox v-model:checked="form.featured">设为精品推荐（优先展示）</NCheckbox>
            <NSwitch v-model:value="form.enabled" :disabled="Boolean(editing && editing.status !== 'ready')">
              <template #checked>已上架</template>
              <template #unchecked>未上架</template>
            </NSwitch>
          </NSpace>
        </NFormItem>

        <NAlert v-if="editing?.error_message" type="error" :bordered="false">
          最近一次解析错误：{{ editing.error_message }}
        </NAlert>
      </NForm>

      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="saving" @click="showForm = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="saveForm">
            {{ editing ? '保存配置' : '上传并解析模板' }}
          </NButton>
        </NSpace>
      </template>
    </NModal>

    <!-- Multi-Slide Preview Modal -->
    <NModal
      v-model:show="showPreview"
      preset="card"
      :title="`预览全套 · ${previewTemplate?.name || ''}`"
      style="width: min(1120px, 95vw); max-height: 90vh; overflow-y: auto"
    >
      <div v-if="previewTemplate" class="preview-summary-bar">
        <NSpace align="center" :size="10" wrap>
          <NTag size="small" :bordered="false" type="primary">
            {{ previewData?.slide_count ?? previewTemplate.slide_count ?? 0 }} 页
          </NTag>
          <NTag size="small" :bordered="false">
            比例 {{ previewData?.aspect_ratio || previewTemplate.aspect_ratio || '16:9' }}
          </NTag>
          <NTag size="small" :bordered="false">v{{ previewData?.version ?? previewTemplate.version ?? 1 }}</NTag>
          <NTag size="small" :bordered="false" :type="getSourceKindInfo(previewTemplate.source_kind).type">
            {{ getSourceKindInfo(previewTemplate.source_kind).label }}
          </NTag>
          <template v-if="previewRoleSummary.length">
            <span class="preview-summary-divider" />
            <span class="tpl-muted-text">版式分布：</span>
            <NTag v-for="item in previewRoleSummary" :key="item.role" size="small" :type="item.type" :bordered="false">
              {{ item.label }} ({{ item.role }}) ×{{ item.count }}
            </NTag>
          </template>
        </NSpace>
      </div>

      <NSpin :show="previewLoading">
        <NImageGroup v-if="previewSlides.length">
          <div class="slide-preview-grid">
            <article v-for="slide in previewSlides" :key="slide.slide_index" class="slide-preview-card">
              <div class="slide-thumb-frame">
                <NImage
                  v-if="resolveSlideThumbUrl(slide, previewTemplate)"
                  :src="resolveSlideThumbUrl(slide, previewTemplate)"
                  :alt="`第 ${slide.slide_index} 页 · ${slide.layout_role}`"
                  width="100%"
                  height="100%"
                  object-fit="contain"
                  :img-props="{ loading: 'lazy' }"
                />
                <div v-else class="slide-thumb-placeholder">第 {{ slide.slide_index }} 页暂无缩略图</div>
                <span class="slide-index-badge">P{{ slide.slide_index }}</span>
              </div>
              <div class="slide-preview-meta">
                <div class="slide-preview-head">
                  <span class="slide-page-title">第 {{ slide.slide_index }} 页</span>
                  <NTag size="small" :type="getLayoutRoleInfo(slide.layout_role).type" :bordered="false">
                    {{ getLayoutRoleInfo(slide.layout_role).label }} · {{ slide.layout_role }}
                  </NTag>
                </div>
                <div class="slide-capabilities">
                  <NTag v-if="slide.supports_image" size="tiny" type="success" :bordered="false">支持图片</NTag>
                  <NTag v-if="slide.supports_table" size="tiny" type="info" :bordered="false">支持表格</NTag>
                  <NTag v-if="slide.text_capacity > 0" size="tiny" :bordered="false">
                    容量 ~{{ slide.text_capacity }} 字
                  </NTag>
                </div>
              </div>
            </article>
          </div>
        </NImageGroup>

        <div
          v-else-if="!previewLoading && previewTemplate && resolveCoverUrl(previewTemplate)"
          class="fallback-preview"
        >
          <NImage
            :src="resolveCoverUrl(previewTemplate)"
            :alt="`${previewTemplate.name} 封面`"
            width="420"
            object-fit="contain"
          />
          <p class="tpl-muted-text">该内置模板暂未上传独立逐页缩略图，当前展示封面参考图。</p>
        </div>

        <NEmpty v-else-if="!previewLoading" class="py-12" description="暂无解析后的幻灯片预览" />
      </NSpin>
    </NModal>
  </NSpace>
</template>

<style scoped>
.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
}

.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
}

.table-cover-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 54px;
  overflow: hidden;
  border: 1px solid var(--tpl-border-color);
  border-radius: 6px;
  background: #f8fafc;
}

.table-cover-box :deep(.n-image),
.table-cover-box :deep(img) {
  display: block;
  width: 96px;
  height: 54px;
}

.table-cover-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 54px;
  border: 1px dashed var(--tpl-border-color);
  border-radius: 6px;
  color: var(--tpl-muted-color);
  font-size: 11px;
}

.tpl-name-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.tpl-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.tpl-name-title {
  font-weight: 600;
  color: var(--tpl-text-color);
  line-height: 1.35;
}

.tpl-name-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
  color: var(--tpl-muted-color);
  font-size: 12px;
}

.tpl-name-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--tpl-muted-color);
  font-size: 11px;
}

.tpl-id-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tpl-tag-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tpl-tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.tpl-slides-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.3;
}

.tpl-muted-text {
  color: var(--tpl-muted-color);
  font-size: 12px;
}

.color-option-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.color-swatch-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  flex-shrink: 0;
}

.pptx-dropzone {
  width: 100%;
  padding: 20px 16px;
  border: 1.5px dashed var(--tpl-border-color);
  border-radius: 10px;
  background: var(--tpl-surface-bg);
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.pptx-dropzone:hover,
.pptx-dropzone.is-dragging {
  border-color: var(--tpl-primary-color);
}

.pptx-dropzone.has-file {
  border-style: solid;
  text-align: left;
  padding: 14px 16px;
}

.pptx-file-input {
  display: none;
}

.pptx-dropzone-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--tpl-text-color);
}

.pptx-dropzone-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--tpl-muted-color);
}

.pptx-file-selected {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pptx-file-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--tpl-text-color);
  word-break: break-all;
}

.pptx-file-meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--tpl-muted-color);
}

.preview-summary-bar {
  margin-bottom: 16px;
  padding: 10px 12px;
  border: 1px solid var(--tpl-border-color);
  border-radius: 8px;
  background: var(--tpl-surface-bg);
}

.preview-summary-divider {
  display: inline-block;
  width: 1px;
  height: 14px;
  background: var(--tpl-border-color);
}

.slide-preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  min-height: 160px;
}

.slide-preview-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--tpl-border-color);
  border-radius: 10px;
  background: var(--tpl-card-bg);
}

.slide-thumb-frame {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-bottom: 1px solid var(--tpl-border-color);
  background: #f8fafc;
}

.slide-thumb-frame :deep(.n-image) {
  display: flex;
  width: 100%;
  height: 100%;
}

.slide-thumb-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--tpl-muted-color);
  font-size: 12px;
}

.slide-index-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
}

.slide-preview-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
}

.slide-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.slide-page-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--tpl-text-color);
}

.slide-capabilities {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fallback-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 24px 0;
}
</style>
