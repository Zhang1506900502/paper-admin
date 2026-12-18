<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { NButton, NSpace, NTag, NTooltip } from 'naive-ui';
import type { DataTableColumns, DataTableRowKey, SelectGroupOption, SelectOption } from 'naive-ui';
import { useAuth } from '@/hooks/business/auth';
import {
  ALL_DISCIPLINE_OPTIONS,
  ASSET_TYPE_OPTIONS,
  COMPILE_STATUS_OPTIONS,
  DEFAULT_TAXONOMY,
  EVIDENCE_REGIME_OPTIONS,
  MATERIAL_STATUS_OPTIONS,
  QUALITY_TIER_OPTIONS,
  SECTION_ROLE_GROUPS,
  SECTION_ROLE_OPTIONS,
  TOP_DISCIPLINE_OPTIONS,
  batchUpdateWritingMaterialStatus,
  compileWritingMaterial,
  deleteWritingMaterial,
  exportWritingWikiZip,
  fetchWritingMaterialCoverage,
  fetchWritingMaterialTaxonomy,
  fetchWritingMaterials,
  getGateBlockRate,
  getOptionLabel,
  importWritingWikiZip,
  isHighBlockRate,
  migrateLegacyWritingMaterials,
  normalizeWritingMaterial,
  type WritingMaterialAssetType,
  type WritingMaterialCoverageResponse,
  type WritingMaterialItem,
  type WritingMaterialStatus,
  type WritingMaterialTaxonomy
} from '@/service/api/writing-materials';
import AcademicSkillsPanel from './modules/AcademicSkillsPanel.vue';
import CoverageHeatmap from './modules/CoverageHeatmap.vue';
import MaterialEditorDrawer from './modules/MaterialEditorDrawer.vue';
import PaperDecomposeModal from './modules/PaperDecomposeModal.vue';
import VisualPlaybooksDrawer from './modules/VisualPlaybooksDrawer.vue';
import WikiPlaygroundModal from './modules/WikiPlaygroundModal.vue';

defineOptions({ name: 'ContentWritingMaterials' });

const route = useRoute();
const { hasAuth } = useAuth();
const canManage = computed(() => hasAuth('material:manage'));

type CenterPrimaryView = 'materials' | 'l0';
const activeCenterView = ref<CenterPrimaryView>(route.query.view === 'l0' ? 'l0' : 'materials');

watch(
  () => route.query.view,
  val => {
    if (val === 'l0') activeCenterView.value = 'l0';
    else if (val === 'materials') activeCenterView.value = 'materials';
  }
);

const tierCapsuleOptions: Array<{ label: string; value: '' | WritingMaterialAssetType; badge: string }> = [
  { label: '全部 L1~L4', value: '', badge: 'ALL' },
  { label: 'L1 提纲与视觉原型', value: 'outline_archetype', badge: 'L1' },
  { label: 'L2 章节语步蓝图', value: 'section_blueprint', badge: 'L2' },
  { label: 'L3 优质段落范本', value: 'prose_exemplar', badge: 'L3' },
  { label: 'L4 修辞微组件', value: 'rhetorical_pattern', badge: 'L4' }
];

const taxonomy = ref<WritingMaterialTaxonomy>({ ...DEFAULT_TAXONOMY });
const coverage = ref<WritingMaterialCoverageResponse | null>(null);
const coverageLoading = ref(false);

const items = ref<WritingMaterialItem[]>([]);
const total = ref(0);
const tableLoading = ref(false);
const checkedRowKeys = ref<DataTableRowKey[]>([]);
const compilingId = ref('');
const batchOperating = ref(false);
const exportingZip = ref(false);
const importingZip = ref(false);
const migratingLegacy = ref(false);

const zipInputRef = ref<HTMLInputElement | null>(null);

const filters = reactive({
  page: 1,
  page_size: 20,
  asset_type: '',
  discipline_code: '',
  section_role: '',
  evidence_regime: '',
  status: '',
  compile_status: '',
  quality_tier: '',
  keyword: ''
});

// Drawers & Modals state
const showEditor = ref(false);
const showVisualRules = ref(false);
const editingMaterial = ref<WritingMaterialItem | null>(null);
const editorPrefillDiscipline = ref('');
const editorPrefillRole = ref('');
const editorPrefillAssetType = ref<WritingMaterialAssetType | ''>('');

const showDecomposeModal = ref(false);
const showPlaygroundModal = ref(false);
const playgroundSlug = ref('');

const showMigrateModal = ref(false);
const migrateOptions = reactive({
  include_writing_styles: true,
  include_outline_references: true,
  overwrite: false,
  auto_compile: true
});

let listReqToken = 0;

/** Filter dropdown options with built-in fallback dictionaries */
const assetTypeFilterOptions = computed<SelectOption[]>(() => [
  { label: '全部资产粒度 (L1~L4)', value: '' },
  ...taxonomy.value.asset_types.map(item => ({ label: item.label, value: item.value }))
]);

const disciplineFilterOptions = computed<SelectOption[]>(() => {
  const seen = new Set<string>();
  const combined = [...taxonomy.value.discipline_codes, ...taxonomy.value.sub_discipline_codes];
  const unique = combined.filter(item => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });
  return [{ label: '全部国标学科', value: '' }, ...unique.map(item => ({ label: item.label, value: item.value }))];
});

const sectionRoleFilterOptions = computed<Array<SelectOption | SelectGroupOption>>(() => [
  { label: '全部章节功能角色 (20项)', value: '' },
  ...SECTION_ROLE_GROUPS.map(group => ({
    type: 'group' as const,
    label: group.label,
    key: group.key,
    children: group.roles.map(role => ({
      label: `${role.label} (${role.value})`,
      value: role.value
    }))
  }))
]);

const evidenceFilterOptions = computed<SelectOption[]>(() => [
  { label: '全部证据形态', value: '' },
  ...taxonomy.value.evidence_regimes.map(item => ({ label: item.label, value: item.value }))
]);

const statusFilterOptions: SelectOption[] = [
  { label: '全部发布状态', value: '' },
  ...MATERIAL_STATUS_OPTIONS.map(item => ({ label: item.label, value: item.value }))
];

const compileFilterOptions: SelectOption[] = [
  { label: '全部编译状态', value: '' },
  ...COMPILE_STATUS_OPTIONS.map(item => ({ label: item.label, value: item.value }))
];

const tierFilterOptions: SelectOption[] = [
  { label: '全部质量等级', value: '' },
  ...QUALITY_TIER_OPTIONS.map(item => ({ label: item.label, value: item.value }))
];

async function loadTaxonomy() {
  if (!canManage.value) return;
  const { data, error } = await fetchWritingMaterialTaxonomy();
  if (!error && data) {
    taxonomy.value = {
      asset_types: data.asset_types?.length ? data.asset_types : ASSET_TYPE_OPTIONS,
      discipline_codes: data.discipline_codes?.length ? data.discipline_codes : TOP_DISCIPLINE_OPTIONS,
      sub_discipline_codes: data.sub_discipline_codes?.length
        ? data.sub_discipline_codes
        : DEFAULT_TAXONOMY.sub_discipline_codes,
      section_roles: data.section_roles?.length ? data.section_roles : SECTION_ROLE_OPTIONS,
      evidence_regimes: data.evidence_regimes?.length ? data.evidence_regimes : EVIDENCE_REGIME_OPTIONS,
      doc_types: data.doc_types?.length ? data.doc_types : DEFAULT_TAXONOMY.doc_types,
      academic_levels: data.academic_levels?.length ? data.academic_levels : DEFAULT_TAXONOMY.academic_levels,
      research_types: data.research_types?.length ? data.research_types : DEFAULT_TAXONOMY.research_types
    };
  }
}

async function loadCoverage() {
  if (!canManage.value) return;
  coverageLoading.value = true;
  try {
    const { data, error } = await fetchWritingMaterialCoverage();
    if (!error && data) {
      coverage.value = data;
    }
  } finally {
    coverageLoading.value = false;
  }
}

async function loadList() {
  if (!canManage.value) return;
  const token = ++listReqToken;
  tableLoading.value = true;
  try {
    const { data, error } = await fetchWritingMaterials({ ...filters });
    if (!error && data && token === listReqToken) {
      const rawList = Array.isArray(data.items) ? data.items : [];
      items.value = rawList.map(item => normalizeWritingMaterial(item));
      total.value = Number(data.total ?? items.value.length);
    }
  } finally {
    if (token === listReqToken) tableLoading.value = false;
  }
}

async function refreshAll() {
  await Promise.all([loadCoverage(), loadList()]);
}

function handleSearch() {
  filters.page = 1;
  checkedRowKeys.value = [];
  loadList();
}

function handleSelectTierCapsule(assetType: '' | WritingMaterialAssetType) {
  activeCenterView.value = 'materials';
  filters.asset_type = assetType;
  filters.page = 1;
  checkedRowKeys.value = [];
  loadList();
}

function handleResetFilters(archetypesOnly = false) {
  activeCenterView.value = 'materials';
  Object.assign(filters, {
    page: 1,
    asset_type: archetypesOnly ? 'outline_archetype' : '',
    discipline_code: '',
    section_role: '',
    evidence_regime: '',
    status: archetypesOnly ? 'published' : '',
    compile_status: '',
    quality_tier: '',
    keyword: ''
  });
  checkedRowKeys.value = [];
  loadList();
}

function handlePageSizeChange(size: number) {
  filters.page_size = size;
  filters.page = 1;
  loadList();
}

/** Heatmap interactive handlers */
function handleHeatmapSelectCell(payload: { disciplineCode: string; sectionRole: string }) {
  filters.discipline_code = payload.disciplineCode;
  filters.section_role = payload.sectionRole;
  filters.page = 1;
  loadList();
}

function handleHeatmapClearCell() {
  filters.discipline_code = '';
  filters.section_role = '';
  filters.page = 1;
  loadList();
}

function handleHeatmapQuickFilter(payload: { status?: string; compile_status?: string }) {
  if (payload.status !== undefined) filters.status = payload.status;
  if (payload.compile_status !== undefined) filters.compile_status = payload.compile_status;
  filters.page = 1;
  loadList();
}

function openCreateDrawer(prefill?: {
  disciplineCode?: string;
  sectionRole?: string;
  assetType?: WritingMaterialAssetType;
}) {
  editingMaterial.value = null;
  editorPrefillDiscipline.value = prefill?.disciplineCode || filters.discipline_code || '';
  editorPrefillRole.value = prefill?.sectionRole || filters.section_role || '';
  editorPrefillAssetType.value = prefill?.assetType || (filters.asset_type as WritingMaterialAssetType) || '';
  showEditor.value = true;
}

function openEditDrawer(row: WritingMaterialItem) {
  editingMaterial.value = row;
  editorPrefillDiscipline.value = '';
  editorPrefillRole.value = '';
  editorPrefillAssetType.value = '';
  showEditor.value = true;
}

function openPlayground(slug = '') {
  playgroundSlug.value = slug;
  showPlaygroundModal.value = true;
}

async function handleCompileSingle(row: WritingMaterialItem) {
  if (!canManage.value) return;
  compilingId.value = row.id;
  try {
    const { error } = await compileWritingMaterial(row.id);
    if (!error) {
      window.$message?.success(`已触发「${row.title}」Wiki 三态编译`);
      await refreshAll();
    }
  } finally {
    compilingId.value = '';
  }
}

async function handleTogglePublish(row: WritingMaterialItem) {
  if (!canManage.value) return;
  const nextStatus: WritingMaterialStatus = row.status === 'published' ? 'disabled' : 'published';
  const { error } = await batchUpdateWritingMaterialStatus({
    ids: [row.id],
    status: nextStatus,
    action: nextStatus === 'published' ? 'publish' : 'disable'
  });
  if (!error) {
    window.$message?.success(nextStatus === 'published' ? '素材已发布上线' : '素材已停用下线');
    await refreshAll();
  }
}

function handleDeleteSingle(row: WritingMaterialItem) {
  if (!canManage.value) return;
  window.$dialog?.warning({
    title: '删除写作语义素材',
    content: `确认删除「${row.title} (${row.slug})」？删除后将自动重建对应分组的分层 Wiki 索引页。`,
    positiveText: '确认删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      const { error } = await deleteWritingMaterial(row.id);
      if (error) return false;
      window.$message?.success('素材已删除');
      checkedRowKeys.value = checkedRowKeys.value.filter(k => k !== row.id);
      await refreshAll();
      return true;
    }
  });
}

/** Batch toolbar actions */
async function handleBatchAction(mode: 'publish' | 'disable' | 'recompile') {
  if (!canManage.value) return;
  const ids = checkedRowKeys.value.map(String).filter(Boolean);
  if (!ids.length) {
    window.$message?.warning('请先在表格左侧勾选需要批量操作的素材');
    return;
  }

  batchOperating.value = true;
  try {
    const payload =
      mode === 'publish'
        ? { ids, status: 'published' as const, action: 'publish' as const }
        : mode === 'disable'
          ? { ids, status: 'disabled' as const, action: 'disable' as const }
          : { ids, action: 'recompile' as const, recompile: true };

    const { error } = await batchUpdateWritingMaterialStatus(payload);
    if (!error) {
      const labelMap = {
        publish: `已批量发布 ${ids.length} 条素材`,
        disable: `已批量停用 ${ids.length} 条素材`,
        recompile: `已将 ${ids.length} 条素材重新投递 Wiki 编译队列`
      };
      window.$message?.success(labelMap[mode]);
      checkedRowKeys.value = [];
      await refreshAll();
    }
  } finally {
    batchOperating.value = false;
  }
}

async function handleRunLegacyMigration() {
  if (!canManage.value) return;
  if (!migrateOptions.include_writing_styles && !migrateOptions.include_outline_references) {
    window.$message?.warning('请至少勾选一项存量迁移数据源');
    return;
  }
  migratingLegacy.value = true;
  try {
    const { data, error } = await migrateLegacyWritingMaterials({ ...migrateOptions });
    if (!error) {
      const totalMigrated =
        data?.migrated_count ?? Number(data?.migrated_styles_count || 0) + Number(data?.migrated_outlines_count || 0);
      window.$message?.success(data?.message || `存量平滑迁移完成（处理 ${totalMigrated} 条资产并入列编译）`);
      showMigrateModal.value = false;
      await refreshAll();
    }
  } finally {
    migratingLegacy.value = false;
  }
}

async function handleExportWikiZip() {
  exportingZip.value = true;
  try {
    const { error } = await exportWritingWikiZip('writing-wiki.zip', true);
    if (!error) {
      window.$message?.success('已触发下载标准 Markdown Wiki 包 (writing-wiki.zip)');
    } else {
      window.$message?.error((error as Error).message || '导出 Wiki 包失败');
    }
  } finally {
    exportingZip.value = false;
  }
}

function triggerImportWikiZip() {
  if (!canManage.value) return;
  if (zipInputRef.value) {
    zipInputRef.value.value = '';
    zipInputRef.value.click();
  }
}

async function handleZipFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.zip')) {
    window.$message?.warning('请选择标准 .zip 格式的 Writing Wiki 目录压缩包');
    return;
  }

  importingZip.value = true;
  try {
    const { data, error } = await importWritingWikiZip(file);
    if (!error) {
      const imported = data?.imported_count ?? 0;
      const updated = data?.updated_count ?? 0;
      window.$message?.success(data?.message || `Wiki 包导入完成：新增 ${imported} 条，更新 ${updated} 条`);
      await refreshAll();
    }
  } finally {
    importingZip.value = false;
  }
}

/** Asset type tag coloring */
const assetTypeTagMap: Record<
  WritingMaterialAssetType,
  { short: string; type: 'warning' | 'info' | 'success' | 'default' }
> = {
  outline_archetype: { short: 'L1 提纲原型', type: 'warning' },
  section_blueprint: { short: 'L2 语步蓝图', type: 'info' },
  prose_exemplar: { short: 'L3 优质片段', type: 'success' },
  rhetorical_pattern: { short: 'L4 修辞组件', type: 'default' }
};

const columns: DataTableColumns<WritingMaterialItem> = [
  {
    type: 'selection',
    width: 42
  },
  {
    title: 'Slug / 素材标题与适用边界',
    key: 'title',
    minWidth: 270,
    render: row =>
      h('div', { class: 'cell-title-block' }, [
        h('div', { class: 'title-line' }, [
          h('span', { class: 'material-title' }, row.title || '未命名素材'),
          row.slug ? h('code', { class: 'slug-pill' }, row.slug) : null
        ]),
        row.applies_when
          ? h('div', { class: 'applies-preview', title: row.applies_when }, row.applies_when)
          : h('div', { class: 'applies-preview muted' }, '（尚未填写适用边界说明）')
      ])
  },
  {
    title: '资产粒度',
    key: 'asset_type',
    width: 130,
    render: row => {
      const meta = assetTypeTagMap[row.asset_type] || { short: row.asset_type, type: 'default' as const };
      const visuals = row.structural_skeleton.recommended_visuals;
      return h(NSpace, { vertical: true, size: 4 }, () => [
        h(NTag, { size: 'small', type: meta.type }, { default: () => meta.short }),
        row.asset_type === 'outline_archetype'
          ? h(NButton, { size: 'tiny', text: true, type: 'primary', onClick: () => openEditDrawer(row) }, () =>
              Array.isArray(visuals) && visuals.length ? `原型推荐 ${visuals.length} 项` : '沿用学科规则'
            )
          : null,
        row.inject_mode === 'skeleton_plus_micro_sample'
          ? h(NTag, { size: 'tiny', bordered: false, type: 'warning' }, { default: () => '附异域微样' })
          : null
      ]);
    }
  },
  {
    title: '学科门类 & 章节功能角色',
    key: 'taxonomy',
    minWidth: 235,
    render: row => {
      const discText = row.discipline_codes
        .slice(0, 3)
        .map(code => getOptionLabel(ALL_DISCIPLINE_OPTIONS, code))
        .join('、');
      const roles = row.section_roles.slice(0, 2);
      const extraRoleCount = Math.max(0, row.section_roles.length - 2);
      return h('div', { class: 'tax-cell' }, [
        h('div', { class: 'disc-line' }, discText || '00 通用学术'),
        h(
          NSpace,
          { size: 4 },
          {
            default: () => [
              ...roles.map(role =>
                h(
                  NTag,
                  { size: 'tiny', bordered: false, type: 'info' },
                  { default: () => getOptionLabel(SECTION_ROLE_OPTIONS, role) }
                )
              ),
              extraRoleCount > 0
                ? h(NTag, { size: 'tiny', bordered: false }, { default: () => `+${extraRoleCount}` })
                : null
            ]
          }
        )
      ]);
    }
  },
  {
    title: '证据形态',
    key: 'evidence_regimes',
    width: 155,
    render: row =>
      row.evidence_regimes.length
        ? h(
            NSpace,
            { vertical: true, size: 3 },
            {
              default: () =>
                row.evidence_regimes.slice(0, 2).map(reg =>
                  h(
                    NTag,
                    { size: 'tiny', bordered: false },
                    {
                      default: () => getOptionLabel(EVIDENCE_REGIME_OPTIONS, reg).replace(/\s*\(.*?\)/, '')
                    }
                  )
                )
            }
          )
        : h('span', { class: 'text-xs opacity-50' }, '不限形态')
  },
  {
    title: '质量 / AIGC',
    key: 'quality_tier',
    width: 120,
    render: row => {
      const tierOpt = QUALITY_TIER_OPTIONS.find(t => t.value === row.quality_tier);
      const aigc = row.style_fingerprint?.aigc_risk_score;
      return h(NSpace, { vertical: true, size: 4 }, () => [
        h(
          NTag,
          { size: 'small', type: tierOpt?.tagType || 'info' },
          { default: () => `${row.quality_tier} 级 (${row.quality_score})` }
        ),
        typeof aigc === 'number'
          ? h(
              NTag,
              { size: 'tiny', type: aigc > 35 ? 'warning' : 'success', bordered: false },
              { default: () => `AIGC ${Math.round(aigc)}${aigc > 35 ? ' ⚠' : ''}` }
            )
          : null
      ]);
    }
  },
  {
    title: '编译状态',
    key: 'compile_status',
    width: 110,
    render: row => {
      const meta = COMPILE_STATUS_OPTIONS.find(c => c.value === row.compile_status) || COMPILE_STATUS_OPTIONS[0];
      const tagNode = h(NTag, { size: 'small', type: meta.tagType }, { default: () => meta.label });
      if (row.compile_status === 'failed' && row.compile_error) {
        return h(
          NTooltip,
          { trigger: 'hover' },
          {
            trigger: () => tagNode,
            default: () => `编译失败：${row.compile_error}`
          }
        );
      }
      return tagNode;
    }
  },
  {
    title: '线上命中 / 门禁统计',
    key: 'telemetry',
    width: 185,
    render: row => {
      const highBlock = isHighBlockRate(row);
      const ratePct = Math.round(getGateBlockRate(row) * 100);
      return h('div', { class: 'telemetry-cell' }, [
        h(
          'div',
          { class: 'telemetry-nums' },
          `命中 ${row.hit_count} · 过 ${row.gate_pass_count} / 拦 ${row.gate_block_count}`
        ),
        highBlock
          ? h(
              NTooltip,
              { trigger: 'hover' },
              {
                trigger: () =>
                  h(NTag, { size: 'tiny', type: 'error' }, { default: () => `⚠ 拦截率 ${ratePct}% (>25%)` }),
                default: () =>
                  '该素材线上三道门禁拦截率超过 25%，可能残留原范文特征词或定型长句，请点击「编辑」精修去实体化语步骨架与禁用实体列表！'
              }
            )
          : row.gate_pass_count + row.gate_block_count > 0
            ? h(NTag, { size: 'tiny', type: 'success', bordered: false }, { default: () => `通过率 ${100 - ratePct}%` })
            : h('span', { class: 'text-xs opacity-45' }, '暂无生成回流')
      ]);
    }
  },
  {
    title: '状态',
    key: 'status',
    width: 86,
    render: row => {
      const meta = MATERIAL_STATUS_OPTIONS.find(s => s.value === row.status) || MATERIAL_STATUS_OPTIONS[0];
      return h(NTag, { size: 'small', type: meta.tagType }, { default: () => meta.label });
    }
  },
  {
    title: '操作',
    key: 'actions',
    width: 268,
    fixed: 'right',
    render: row =>
      h(
        NSpace,
        { size: 4 },
        {
          default: () => [
            h(
              NButton,
              { size: 'tiny', secondary: true, onClick: () => openEditDrawer(row) },
              { default: () => (canManage.value ? '编辑' : '详情') }
            ),
            h(
              NButton,
              {
                size: 'tiny',
                secondary: true,
                type: 'info',
                loading: compilingId.value === row.id,
                disabled: !canManage.value,
                onClick: () => handleCompileSingle(row)
              },
              { default: () => '编译' }
            ),
            h(
              NButton,
              {
                size: 'tiny',
                secondary: true,
                type: row.status === 'published' ? 'warning' : 'success',
                disabled: !canManage.value,
                onClick: () => handleTogglePublish(row)
              },
              { default: () => (row.status === 'published' ? '停用' : '发布') }
            ),
            h(
              NButton,
              {
                size: 'tiny',
                quaternary: true,
                type: 'primary',
                onClick: () => openPlayground(row.slug)
              },
              { default: () => '试写' }
            ),
            h(
              NButton,
              {
                size: 'tiny',
                quaternary: true,
                type: 'error',
                disabled: !canManage.value,
                onClick: () => handleDeleteSingle(row)
              },
              { default: () => '删除' }
            )
          ]
        }
      )
  }
];

onMounted(async () => {
  if (!canManage.value) return;
  await Promise.all([loadTaxonomy(), loadCoverage(), loadList()]);
});

onUnmounted(() => {
  listReqToken += 1;
});
</script>

<template>
  <NSpace vertical :size="14" class="materials-console">
    <!-- Hidden file input for Wiki ZIP import -->
    <input
      ref="zipInputRef"
      type="file"
      accept=".zip,application/zip"
      class="hidden-file-input"
      @change="handleZipFileSelected"
    />

    <!-- Top Unified Writing Semantic Center Navigation (L0 ~ L4 + Visual Playbooks + Routing Playground) -->
    <NCard size="small" class="semantic-center-hero">
      <div class="center-nav-top">
        <div class="center-brand">
          <div class="center-title-row">
            <h2 class="center-title">写作语义中心</h2>
            <NTag size="small" type="primary" :bordered="false">L0 ～ L4 统一治理架构</NTag>
          </div>
          <p class="center-desc">
            统一管控 L0 强制红线规范、L1 提纲与视觉原型、L2 章节语步蓝图、L3 优质段落范本与 L4 修辞微组件
          </p>
        </div>

        <NSpace :size="8" align="center" wrap>
          <NButton size="small" secondary type="info" @click="openPlayground('')">
            <template #icon><SvgIcon icon="mdi:lightning-bolt-outline" /></template>
            语义路由与试写台
          </NButton>
          <NButton size="small" type="primary" secondary @click="showVisualRules = true">
            <template #icon><SvgIcon icon="mdi:table-eye" /></template>
            学科图表规则
          </NButton>
        </NSpace>
      </div>

      <div class="center-view-bar">
        <div class="primary-view-tabs" role="tablist" aria-label="写作语义中心主视图切换">
          <button
            type="button"
            role="tab"
            class="view-tab-btn"
            :class="{ active: activeCenterView === 'materials' }"
            :aria-selected="activeCenterView === 'materials'"
            @click="activeCenterView = 'materials'"
          >
            <span class="tab-badge">L1~L4</span>
            <span>L1~L4 语义素材与原型库</span>
          </button>
          <button
            type="button"
            role="tab"
            class="view-tab-btn"
            :class="{ active: activeCenterView === 'l0' }"
            :aria-selected="activeCenterView === 'l0'"
            @click="activeCenterView = 'l0'"
          >
            <span class="tab-badge l0">L0</span>
            <span>L0 强制写作规范（红线与快照约束）</span>
          </button>
        </div>

        <!-- Quick L1~L4 Tier Capsules & Archetype Visual Stats -->
        <div class="tier-capsule-row">
          <div class="tier-capsules" aria-label="L1~L4 层级快捷筛选胶囊">
            <button
              v-for="cap in tierCapsuleOptions"
              :key="cap.badge"
              type="button"
              class="tier-capsule"
              :class="{ active: activeCenterView === 'materials' && filters.asset_type === cap.value }"
              @click="handleSelectTierCapsule(cap.value)"
            >
              {{ cap.label }}
            </button>
          </div>

          <NSpace v-if="canManage" align="center" :size="10" wrap>
            <NText v-if="coverage?.summary?.published_archetypes != null" depth="3" class="text-xs">
              已发布 {{ coverage.summary.published_archetypes }} 条 L1 原型（{{
                coverage.summary.archetypes_with_visuals
              }}
              条含图表推荐）
            </NText>
            <NButton size="tiny" quaternary type="primary" @click="handleResetFilters(true)">
              <template #icon><SvgIcon icon="mdi:filter-outline" /></template>
              筛选已发布 L1 原型
            </NButton>
          </NSpace>
        </div>
      </div>
    </NCard>

    <VisualPlaybooksDrawer v-if="showVisualRules" @close="showVisualRules = false" />

    <!-- View B: L0 Mandatory Academic Writing Skills & Redlines -->
    <AcademicSkillsPanel v-if="activeCenterView === 'l0'" />

    <!-- View A: L1 ~ L4 Semantic Materials & Outline Archetypes -->
    <template v-else>
      <!-- Permission Guard Banner -->
      <NAlert v-if="!canManage" type="warning">
        当前账号缺少
        <code>material:manage</code>
        权限，仅超级管理员与内容运营管理员可维护 L1～L4 写作语义素材与原型库。
      </NAlert>

      <!-- 1. Top Statistics + Interactive Discipline x SectionRole Coverage Heatmap -->
      <CoverageHeatmap
        :coverage="coverage"
        :loading="coverageLoading"
        :can-manage="canManage"
        :selected-discipline="filters.discipline_code"
        :selected-role="filters.section_role"
        :discipline-options="taxonomy.discipline_codes"
        @select-cell="handleHeatmapSelectCell"
        @clear-cell="handleHeatmapClearCell"
        @quick-create="openCreateDrawer"
        @quick-filter="handleHeatmapQuickFilter"
      />

      <!-- 2. Multi-Dimensional Material Management Main Card -->
      <NCard title="L1~L4 语义素材与提纲视觉原型库（零向量 LLM Wiki 资产管理）" size="small">
        <template #header-extra>
          <NSpace :size="8" wrap>
            <NButton size="small" secondary type="info" @click="openPlayground('')">
              ⚡ Wiki 路由与仿写试写调试台
            </NButton>
            <NButton size="small" secondary type="primary" :disabled="!canManage" @click="showDecomposeModal = true">
              📄 标杆论文一键拆解
            </NButton>
            <NButton size="small" type="primary" :disabled="!canManage" @click="openCreateDrawer()">
              + 单条精录新增
            </NButton>
          </NSpace>
        </template>

        <!-- Batch Operations & Wiki Bundle Bar -->
        <div class="batch-toolbar">
          <NSpace :size="8" align="center" wrap>
            <span class="batch-label">
              已选
              <strong>{{ checkedRowKeys.length }}</strong>
              项：
            </span>
            <NButton
              size="tiny"
              secondary
              type="success"
              :loading="batchOperating"
              :disabled="!canManage || !checkedRowKeys.length"
              @click="handleBatchAction('publish')"
            >
              批量发布
            </NButton>
            <NButton
              size="tiny"
              secondary
              type="warning"
              :loading="batchOperating"
              :disabled="!canManage || !checkedRowKeys.length"
              @click="handleBatchAction('disable')"
            >
              批量停用
            </NButton>
            <NButton
              size="tiny"
              secondary
              type="info"
              :loading="batchOperating"
              :disabled="!canManage || !checkedRowKeys.length"
              @click="handleBatchAction('recompile')"
            >
              批量重编译
            </NButton>
          </NSpace>

          <NSpace :size="8" align="center" wrap>
            <NButton size="tiny" secondary :disabled="!canManage" @click="showMigrateModal = true">
              ⇄ 存量一键冷启动迁移
            </NButton>
            <NButton size="tiny" secondary :loading="exportingZip" :disabled="!canManage" @click="handleExportWikiZip">
              ↓ 导出 Wiki 包 (.zip)
            </NButton>
            <NButton size="tiny" secondary :loading="importingZip" :disabled="!canManage" @click="triggerImportWikiZip">
              ↑ 导入 Wiki 包 (.zip)
            </NButton>
            <NButton size="tiny" quaternary :loading="tableLoading || coverageLoading" @click="refreshAll">
              刷新
            </NButton>
          </NSpace>
        </div>

        <!-- Multi-Dimensional Filter Controls -->
        <div class="filter-grid">
          <NSelect
            v-model:value="filters.asset_type"
            size="small"
            :options="assetTypeFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.discipline_code"
            size="small"
            filterable
            :options="disciplineFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.section_role"
            size="small"
            filterable
            :options="sectionRoleFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.evidence_regime"
            size="small"
            :options="evidenceFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.status"
            size="small"
            :options="statusFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.compile_status"
            size="small"
            :options="compileFilterOptions"
            @update:value="handleSearch"
          />
          <NSelect
            v-model:value="filters.quality_tier"
            size="small"
            :options="tierFilterOptions"
            @update:value="handleSearch"
          />
          <div class="keyword-search-cell">
            <NInput
              v-model:value="filters.keyword"
              size="small"
              clearable
              placeholder="搜索 Slug / 标题 / 适用边界 / 关键词…"
              @keyup.enter="handleSearch"
            />
            <NButton size="small" type="primary" :loading="tableLoading" @click="handleSearch">查询</NButton>
            <NButton size="small" @click="handleResetFilters()">重置</NButton>
          </div>
        </div>

        <!-- Main Materials Data Table -->
        <NDataTable
          v-model:checked-row-keys="checkedRowKeys"
          class="mt-3"
          size="small"
          :columns="columns"
          :data="items"
          :loading="tableLoading"
          :row-key="(row: WritingMaterialItem) => row.id"
          :scroll-x="1480"
        />

        <div class="pagination-bar">
          <span class="text-xs opacity-65">共 {{ total }} 条写作语义资产</span>
          <NPagination
            v-model:page="filters.page"
            :page-size="filters.page_size"
            :item-count="total"
            :page-sizes="[20, 50, 100]"
            show-size-picker
            size="small"
            @update:page="loadList"
            @update:page-size="handlePageSizeChange"
          />
        </div>
      </NCard>
    </template>

    <!-- 3A. Single Material Editor & AI Compile Drawer -->
    <MaterialEditorDrawer
      v-model:show="showEditor"
      :editing-item="editingMaterial"
      :prefill-discipline="editorPrefillDiscipline"
      :prefill-section-role="editorPrefillRole"
      :prefill-asset-type="editorPrefillAssetType"
      :taxonomy="taxonomy"
      :can-manage="canManage"
      @saved="refreshAll"
      @view-rules="showVisualRules = true"
    />

    <!-- 3B. Benchmark Paper One-Click Decompose Modal -->
    <PaperDecomposeModal
      v-model:show="showDecomposeModal"
      :taxonomy="taxonomy"
      :can-manage="canManage"
      @imported="refreshAll"
    />

    <!-- 4. Built-in Wiki Routing & Imitation Firewall Playground Drawer -->
    <WikiPlaygroundModal v-model:show="showPlaygroundModal" :initial-slug="playgroundSlug" :taxonomy="taxonomy" />

    <!-- Legacy Cold-Start Migration Modal -->
    <NModal
      v-model:show="showMigrateModal"
      preset="card"
      title="存量资产一键平滑迁移（冷启动）"
      style="width: min(540px, 94vw)"
      :mask-closable="!migratingLegacy"
    >
      <NSpace vertical :size="12">
        <NAlert type="info" :bordered="false">
          将现有系统中的「写作风格范本库 (
          <code>writing-styles</code>
          )」与「参考提纲库 (
          <code>reference_outlines</code>
          )」平滑导入为 LLM Wiki 写作语义资产，保持老链路零中断。
        </NAlert>
        <NCheckbox v-model:checked="migrateOptions.include_writing_styles">
          迁移存量「写作风格范本库」（转为 L3 段落优质片段和 L4 修辞微组件）
        </NCheckbox>
        <NCheckbox v-model:checked="migrateOptions.include_outline_references">
          迁移存量「参考提纲库」（自动转为 L1 提纲原型 `outline_archetype`）
        </NCheckbox>
        <NCheckbox v-model:checked="migrateOptions.auto_compile">
          入库后自动投递 River 异步队列执行三态去实体化编译
        </NCheckbox>
        <NCheckbox v-model:checked="migrateOptions.overwrite">
          若存在同名 Slug 则覆盖更新（默认跳过已有条目保证幂等安全）
        </NCheckbox>
      </NSpace>
      <template #footer>
        <NSpace justify="end">
          <NButton size="small" :disabled="migratingLegacy" @click="showMigrateModal = false">取消</NButton>
          <NButton size="small" type="primary" :loading="migratingLegacy" @click="handleRunLegacyMigration">
            立即执行冷启动迁移
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.center-nav-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--n-border-color, #e5e7eb);
  flex-wrap: wrap;
}

.center-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.center-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.center-desc {
  margin: 4px 0 0;
  font-size: 12px;
  opacity: 0.68;
}

.center-view-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 12px;
}

.primary-view-tabs {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: rgba(148, 163, 184, 0.11);
  align-self: flex-start;
  flex-wrap: wrap;
}

.view-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 13px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}

.view-tab-btn:hover {
  background: rgba(255, 255, 255, 0.55);
}

.view-tab-btn.active {
  background: var(--n-card-color, #ffffff);
  border-color: var(--n-border-color, #e5e7eb);
  color: var(--n-primary-color, #4f46e5);
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
}

.tab-badge {
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--n-primary-color, #4f46e5);
  font-size: 11px;
  font-weight: 700;
}

.tab-badge.l0 {
  background: rgba(225, 29, 72, 0.12);
  color: #e11d48;
}

.tier-capsule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.tier-capsules {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.tier-capsule {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: var(--n-card-color, #ffffff);
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;
}

.tier-capsule:hover {
  border-color: var(--n-primary-color, #4f46e5);
}

.tier-capsule.active {
  border-color: var(--n-primary-color, #4f46e5);
  background: color-mix(in srgb, var(--n-primary-color, #4f46e5) 11%, transparent);
  color: var(--n-primary-color, #4f46e5);
  font-weight: 600;
}

.hidden-file-input {
  display: none;
}

.batch-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  margin-bottom: 12px;
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.07);
  border: 1px solid var(--n-border-color, #e5e7eb);
  flex-wrap: wrap;
}

.batch-label {
  font-size: 12px;
  opacity: 0.8;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.keyword-search-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pagination-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.materials-console :deep(.cell-title-block) {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 2px 0;
}

.materials-console :deep(.title-line) {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.materials-console :deep(.material-title) {
  font-weight: 600;
  font-size: 13px;
  color: #0f172a;
  line-height: 1.45;
}

.materials-console :deep(.slug-pill) {
  padding: 1px 7px;
  border-radius: 5px;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #4338ca;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 500;
}

.materials-console :deep(.applies-preview) {
  font-size: 12px;
  line-height: 1.55;
  color: #475569;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.materials-console :deep(.applies-preview.muted) {
  color: #94a3b8;
}

.materials-console :deep(.tax-cell) {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.materials-console :deep(.disc-line) {
  font-size: 12px;
  font-weight: 500;
}

.materials-console :deep(.telemetry-cell) {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.materials-console :deep(.telemetry-nums) {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1100px) {
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .filter-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
