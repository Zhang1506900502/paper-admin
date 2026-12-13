<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { SelectGroupOption, SelectOption, UploadFileInfo } from 'naive-ui';
import {
  ACADEMIC_LEVEL_OPTIONS,
  ALL_DISCIPLINE_OPTIONS,
  DOC_TYPE_OPTIONS,
  EVIDENCE_REGIME_OPTIONS,
  MATERIAL_STATUS_OPTIONS,
  QUALITY_TIER_OPTIONS,
  RESEARCH_TYPE_OPTIONS,
  SECTION_ROLE_GROUPS,
  batchCreateWritingMaterials,
  decomposeBenchmarkPaper,
  type BenchmarkPaperDecomposeResponse,
  type DecomposedMaterialDraft,
  type WritingMaterialQualityTier,
  type WritingMaterialStatus,
  type WritingMaterialTaxonomy,
  type WritingMaterialUpsertPayload
} from '@/service/api/writing-materials';

defineOptions({ name: 'PaperDecomposeModal' });

interface Props {
  show: boolean;
  taxonomy?: WritingMaterialTaxonomy;
  canManage?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  taxonomy: undefined,
  canManage: false
});

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
  (e: 'imported'): void;
}>();

const visible = computed({
  get: () => props.show,
  set: (val: boolean) => emit('update:show', val)
});

const inputTab = ref<'upload' | 'paste'>('upload');
const selectedFile = ref<File | null>(null);
const uploadFileList = ref<UploadFileInfo[]>([]);
const decomposing = ref(false);
const submitting = ref(false);
const targetStatus = ref<WritingMaterialStatus>('reviewing');
const parentGroupId = ref('');

const meta = reactive({
  title: '',
  discipline_code: '02',
  academic_level: 'master',
  doc_type: 'thesis',
  research_type: 'generic',
  source_ref: '',
  pasted_text: ''
});

interface SelectableDraft extends DecomposedMaterialDraft {
  uid: string;
  checked: boolean;
  expanded: boolean;
  primary_role: string;
}

const outlineDraft = ref<SelectableDraft | null>(null);
const paragraphDrafts = ref<SelectableDraft[]>([]);
const hasResult = computed(() => Boolean(outlineDraft.value || paragraphDrafts.value.length));

const disciplineSelectOptions = computed<SelectOption[]>(() => {
  const list = props.taxonomy?.discipline_codes?.length
    ? [...props.taxonomy.discipline_codes, ...(props.taxonomy.sub_discipline_codes || [])]
    : ALL_DISCIPLINE_OPTIONS;
  return list.map(item => ({ label: item.label, value: item.value }));
});

const levelSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.academic_levels?.length ? props.taxonomy.academic_levels : ACADEMIC_LEVEL_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const docTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.doc_types?.length ? props.taxonomy.doc_types : DOC_TYPE_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const researchTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.research_types?.length ? props.taxonomy.research_types : RESEARCH_TYPE_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const evidenceRegimeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.evidence_regimes?.length ? props.taxonomy.evidence_regimes : EVIDENCE_REGIME_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const sectionRoleGroupedOptions = computed<Array<SelectOption | SelectGroupOption>>(() =>
  SECTION_ROLE_GROUPS.map(group => ({
    type: 'group',
    label: group.label,
    key: group.key,
    children: group.roles.map(role => ({
      label: `${role.label} (${role.value})`,
      value: role.value
    }))
  }))
);

const selectedCount = computed(() => {
  let count = outlineDraft.value?.checked ? 1 : 0;
  count += paragraphDrafts.value.filter(d => d.checked).length;
  return count;
});

watch(
  () => props.show,
  isOpen => {
    if (!isOpen) return;
    decomposing.value = false;
    submitting.value = false;
  }
);

function handleUploadChange(options: { fileList: UploadFileInfo[] }) {
  const latest = options.fileList.slice(-1);
  uploadFileList.value = latest;
  selectedFile.value = latest[0]?.file ?? null;
  if (selectedFile.value && !meta.title.trim()) {
    meta.title = selectedFile.value.name.replace(/\.(docx|pdf|md|txt)$/i, '');
  }
}

function resetDecomposeResult() {
  outlineDraft.value = null;
  paragraphDrafts.value = [];
  parentGroupId.value = '';
}

function toSelectableDraft(raw: DecomposedMaterialDraft, index: number, isOutline = false): SelectableDraft {
  const roles =
    Array.isArray(raw.section_roles) && raw.section_roles.length
      ? [...raw.section_roles]
      : isOutline
        ? []
        : ['literature_review.thematic_synthesis'];
  const tier: WritingMaterialQualityTier = raw.quality_tier || (isOutline ? 'S' : 'A');
  const aigcScore = typeof raw.aigc_risk_score === 'number' ? raw.aigc_risk_score : undefined;
  const recommended = raw.recommended !== undefined ? raw.recommended : aigcScore === undefined || aigcScore <= 35;

  return {
    ...raw,
    uid: raw.temp_id || `${isOutline ? 'outline' : 'para'}-${index}-${Date.now()}`,
    asset_type: isOutline ? 'outline_archetype' : raw.asset_type || 'prose_exemplar',
    title: raw.title || (isOutline ? `${meta.title || '标杆论文'} · 提纲原型` : `候选优质段落 #${index + 1}`),
    raw_text: raw.raw_text || '',
    applies_when: raw.applies_when || '',
    section_roles: roles,
    primary_role: roles[0] || 'literature_review.thematic_synthesis',
    discipline_codes: raw.discipline_codes?.length ? raw.discipline_codes : [meta.discipline_code],
    academic_levels: raw.academic_levels?.length ? raw.academic_levels : [meta.academic_level],
    doc_types: raw.doc_types?.length ? raw.doc_types : [meta.doc_type],
    research_types: raw.research_types?.length ? raw.research_types : [meta.research_type],
    evidence_regimes: raw.evidence_regimes?.length ? raw.evidence_regimes : ['with_fulltext'],
    quality_tier: tier,
    checked: isOutline ? true : recommended,
    expanded: false
  };
}

function normalizeDecomposeResponse(res: BenchmarkPaperDecomposeResponse) {
  parentGroupId.value = res.parent_group_id || '';
  if (res.paper_title && !meta.title.trim()) {
    meta.title = res.paper_title;
  }

  const allItems = Array.isArray(res.items) ? res.items : [];
  const rawOutline = res.outline_archetype || allItems.find(item => item.asset_type === 'outline_archetype') || null;

  const rawParagraphs =
    res.paragraph_drafts || res.candidates || allItems.filter(item => item.asset_type !== 'outline_archetype');

  outlineDraft.value = rawOutline ? toSelectableDraft(rawOutline, 0, true) : null;
  paragraphDrafts.value = (Array.isArray(rawParagraphs) ? rawParagraphs : []).map((item, idx) =>
    toSelectableDraft(item, idx, false)
  );
}

async function handleDecompose() {
  if (inputTab.value === 'upload') {
    if (!selectedFile.value) {
      window.$message?.warning('请先选择或拖拽上传 .docx / .pdf / .md / .txt 标杆论文文件');
      return;
    }
  } else if (meta.pasted_text.trim().length < 80) {
    window.$message?.warning('请粘贴至少 80 字以上的标杆论文内容以供章节与佳段拆解');
    return;
  }

  decomposing.value = true;
  try {
    let payload:
      | FormData
      | {
          title?: string;
          text: string;
          discipline_code: string;
          academic_level: string;
          doc_type?: string;
          research_type?: string;
          source_ref?: string;
        };

    if (inputTab.value === 'upload' && selectedFile.value) {
      const fd = new FormData();
      fd.append('file', selectedFile.value);
      if (meta.title.trim()) fd.append('title', meta.title.trim());
      fd.append('discipline_code', meta.discipline_code);
      fd.append('academic_level', meta.academic_level);
      fd.append('doc_type', meta.doc_type);
      fd.append('research_type', meta.research_type);
      if (meta.source_ref.trim()) fd.append('source_ref', meta.source_ref.trim());
      payload = fd;
    } else {
      payload = {
        title: meta.title.trim() || undefined,
        text: meta.pasted_text.trim(),
        discipline_code: meta.discipline_code,
        academic_level: meta.academic_level,
        doc_type: meta.doc_type,
        research_type: meta.research_type,
        source_ref: meta.source_ref.trim() || undefined
      };
    }

    const { data, error } = await decomposeBenchmarkPaper(payload);
    if (!error && data) {
      normalizeDecomposeResponse(data);
      const count = (outlineDraft.value ? 1 : 0) + paragraphDrafts.value.length;
      if (count === 0) {
        window.$message?.warning('未从文档中识别出可入库的章节或高价值段落，请检查文档内容');
      } else {
        window.$message?.success(
          `拆解完成：识别出 ${outlineDraft.value ? '1 条提纲原型 + ' : ''}${paragraphDrafts.value.length} 条候选段落`
        );
      }
    }
  } finally {
    decomposing.value = false;
  }
}

function selectBatchMode(mode: 'all' | 'high' | 'none') {
  if (outlineDraft.value) {
    outlineDraft.value.checked = mode !== 'none';
  }
  paragraphDrafts.value.forEach(item => {
    if (mode === 'all') item.checked = true;
    else if (mode === 'none') item.checked = false;
    else item.checked = item.quality_tier === 'S' || item.quality_tier === 'A';
  });
}

function draftToUpsertPayload(draft: SelectableDraft): WritingMaterialUpsertPayload {
  const tierMeta = QUALITY_TIER_OPTIONS.find(opt => opt.value === draft.quality_tier);
  const roles =
    draft.asset_type === 'outline_archetype'
      ? draft.section_roles
      : [draft.primary_role, ...draft.section_roles.filter(r => r !== draft.primary_role)].filter(Boolean);

  return {
    slug: draft.slug || undefined,
    asset_type: draft.asset_type,
    title: draft.title.trim() || '标杆论文拆解素材',
    doc_types: draft.doc_types.length ? draft.doc_types : [meta.doc_type],
    discipline_codes: draft.discipline_codes.length ? draft.discipline_codes : [meta.discipline_code],
    academic_levels: draft.academic_levels.length ? draft.academic_levels : [meta.academic_level],
    research_types: draft.research_types.length ? draft.research_types : [meta.research_type],
    section_roles: roles,
    evidence_regimes: draft.evidence_regimes.length ? draft.evidence_regimes : ['with_fulltext'],
    keywords: draft.keywords || [],
    applies_when: draft.applies_when || '',
    raw_text: draft.raw_text,
    structural_skeleton: draft.structural_skeleton,
    rhetorical_rules: draft.rhetorical_rules,
    contrast: draft.contrast,
    forbidden_entities: draft.forbidden_entities,
    inject_mode: 'skeleton_only',
    quality_tier: draft.quality_tier,
    quality_score: draft.quality_score ?? tierMeta?.defaultScore ?? 85,
    source_origin: 'benchmark-paper',
    source_ref: meta.source_ref.trim() || meta.title.trim(),
    parent_group_id: parentGroupId.value || undefined,
    status: targetStatus.value,
    auto_compile: true
  };
}

async function handleBatchImport() {
  if (!props.canManage) return;
  const chosen: SelectableDraft[] = [];
  if (outlineDraft.value?.checked) chosen.push(outlineDraft.value);
  for (const draft of paragraphDrafts.value) {
    if (draft.checked) chosen.push(draft);
  }
  if (!chosen.length) {
    window.$message?.warning('请至少勾选 1 条提纲原型或候选段落后再批量入库');
    return;
  }

  submitting.value = true;
  try {
    const { data, error } = await batchCreateWritingMaterials({
      items: chosen.map(draftToUpsertPayload),
      parent_group_id: parentGroupId.value || undefined,
      source_ref: meta.source_ref.trim() || meta.title.trim() || undefined,
      auto_compile: true
    });
    if (!error) {
      const created = data?.created_count ?? chosen.length;
      window.$message?.success(`已成功批量入库 ${created} 条素材并投递离线 Wiki 编译队列`);
      resetDecomposeResult();
      visible.value = false;
      emit('imported');
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <NModal
    v-model:show="visible"
    preset="card"
    title="整篇高分标杆论文一键拆解入库"
    style="width: min(1140px, 96vw)"
    :mask-closable="!decomposing && !submitting"
  >
    <div class="decompose-body">
      <NAlert type="info" :bordered="false">
        上传高分硕博论文或核心期刊全文（支持
        <code>.docx</code>
        /
        <code>.pdf</code>
        /
        <code>.md</code>
        /
        <code>.txt</code>
        ）或直接粘贴全文，系统将按章节结构自动拆出
        <strong>1 条 L1 提纲原型 + N 条 L3 候选优质段落草案</strong>
        ，勾选后一键批量入库并异步编译去实体化 Wiki 骨架。
      </NAlert>

      <!-- Step 1: Metadata & File/Text Source -->
      <div class="source-config-card">
        <div class="meta-grid">
          <NFormItem label="目标学科门类" size="small" :show-feedback="false">
            <NSelect v-model:value="meta.discipline_code" filterable :options="disciplineSelectOptions" />
          </NFormItem>
          <NFormItem label="目标学历 / 期刊层次" size="small" :show-feedback="false">
            <NSelect v-model:value="meta.academic_level" :options="levelSelectOptions" />
          </NFormItem>
          <NFormItem label="适用文档类型" size="small" :show-feedback="false">
            <NSelect v-model:value="meta.doc_type" :options="docTypeSelectOptions" />
          </NFormItem>
          <NFormItem label="研究范式" size="small" :show-feedback="false">
            <NSelect v-model:value="meta.research_type" filterable :options="researchTypeSelectOptions" />
          </NFormItem>
        </div>

        <div class="meta-grid-2 mt-3">
          <NFormItem label="论文标题（可选，上传后自动提取）" size="small" :show-feedback="false">
            <NInput v-model:value="meta.title" placeholder="如：数字金融对制造业企业韧性的影响机制研究" />
          </NFormItem>
          <NFormItem label="来源期刊 / 学位备注 (source_ref)" size="small" :show-feedback="false">
            <NInput v-model:value="meta.source_ref" placeholder="如：2025 优秀硕士学位论文 / 《管理世界》范文" />
          </NFormItem>
        </div>

        <NTabs v-model:value="inputTab" type="segment" size="small" class="mt-3">
          <NTabPane name="upload" tab="拖拽上传文档 (.docx / .pdf / .md / .txt)">
            <NUpload
              accept=".docx,.pdf,.md,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain"
              :default-upload="false"
              :max="1"
              :file-list="uploadFileList"
              @change="handleUploadChange"
            >
              <NUploadDragger>
                <div class="dragger-inner">
                  <div class="dragger-title">
                    {{ selectedFile ? `已选文件：${selectedFile.name}` : '点击或将标杆论文文件拖拽至此处' }}
                  </div>
                  <div class="dragger-sub">
                    支持 Word (.docx)、PDF (.pdf)、Markdown (.md)、纯文本
                    (.txt)，仅提取章节骨架与高分语流，不对外公开原文
                  </div>
                </div>
              </NUploadDragger>
            </NUpload>
          </NTabPane>

          <NTabPane name="paste" tab="直接粘贴论文全文 / 多章节正文">
            <NInput
              v-model:value="meta.pasted_text"
              type="textarea"
              :autosize="{ minRows: 7, maxRows: 12 }"
              maxlength="120000"
              placeholder="在此直接粘贴含一二级标题的标杆论文全文或多章正文…"
            />
          </NTabPane>
        </NTabs>

        <div class="decompose-action-bar">
          <span class="text-xs opacity-65">
            <template v-if="inputTab === 'paste'">已粘贴 {{ meta.pasted_text.trim().length }} 字</template>
            <template v-else-if="selectedFile">文件大小 {{ (selectedFile.size / 1024).toFixed(1) }} KB</template>
            <template v-else>等待选择标杆文档</template>
          </span>
          <NSpace :size="8">
            <NButton v-if="hasResult" size="small" quaternary @click="resetDecomposeResult">清空拆解结果</NButton>
            <NButton type="primary" size="small" :loading="decomposing" :disabled="!canManage" @click="handleDecompose">
              ✦ 智能拆解章节与优质段落
            </NButton>
          </NSpace>
        </div>
      </div>

      <!-- Step 2: Decomposed Outline Archetype + Candidate Paragraph Drafts -->
      <div v-if="hasResult" class="results-zone">
        <div class="results-toolbar">
          <div class="results-summary">
            <strong>拆解候选池</strong>
            <NTag size="small" type="info">
              已勾选 {{ selectedCount }} / {{ (outlineDraft ? 1 : 0) + paragraphDrafts.length }} 条
            </NTag>
          </div>
          <NSpace :size="6">
            <NButton size="tiny" secondary @click="selectBatchMode('all')">全选</NButton>
            <NButton size="tiny" secondary type="primary" @click="selectBatchMode('high')">仅选 S/A 高优段落</NButton>
            <NButton size="tiny" secondary @click="selectBatchMode('none')">全不选</NButton>
          </NSpace>
        </div>

        <!-- 1. Outline Archetype Card -->
        <div v-if="outlineDraft" class="draft-card outline-highlight">
          <div class="draft-head">
            <NCheckbox v-model:checked="outlineDraft.checked" />
            <NTag size="small" type="warning">L1 提纲原型</NTag>
            <NInput
              v-model:value="outlineDraft.title"
              size="small"
              style="flex: 1; min-width: 200px"
              placeholder="提纲原型标题"
            />
            <NSelect
              v-model:value="outlineDraft.quality_tier"
              size="small"
              :options="QUALITY_TIER_OPTIONS"
              style="width: 120px"
            />
            <NButton size="tiny" quaternary @click="outlineDraft.expanded = !outlineDraft.expanded">
              {{ outlineDraft.expanded ? '收起目录' : '查看目录结构' }}
            </NButton>
          </div>
          <div v-if="outlineDraft.applies_when" class="draft-applies">适用说明：{{ outlineDraft.applies_when }}</div>
          <div v-if="outlineDraft.expanded" class="draft-body">
            <NInput
              v-model:value="outlineDraft.raw_text"
              type="textarea"
              :autosize="{ minRows: 4, maxRows: 10 }"
              placeholder="拆解出的章节提纲结构文本"
            />
          </div>
        </div>

        <!-- 2. N Candidate Paragraph Drafts -->
        <div class="draft-list">
          <div
            v-for="(draft, idx) in paragraphDrafts"
            :key="draft.uid"
            class="draft-card"
            :class="{ unchecked: !draft.checked }"
          >
            <div class="draft-head">
              <NCheckbox v-model:checked="draft.checked" />
              <NTag size="small" type="success">L3 佳段 #{{ idx + 1 }}</NTag>
              <span v-if="draft.section_heading" class="heading-chip">{{ draft.section_heading }}</span>
              <NInput
                v-model:value="draft.title"
                size="small"
                style="flex: 1; min-width: 180px"
                placeholder="段落素材标题"
              />
              <NTag
                v-if="typeof draft.aigc_risk_score === 'number'"
                size="small"
                :type="draft.aigc_risk_score > 35 ? 'warning' : 'success'"
              >
                AIGC {{ draft.aigc_risk_score }}
              </NTag>
              <NSelect
                v-model:value="draft.primary_role"
                size="small"
                filterable
                :options="sectionRoleGroupedOptions"
                style="width: 245px"
                placeholder="推荐章节角色"
              />
              <NSelect
                v-model:value="draft.quality_tier"
                size="small"
                :options="QUALITY_TIER_OPTIONS"
                style="width: 115px"
              />
              <NButton size="tiny" quaternary @click="draft.expanded = !draft.expanded">
                {{ draft.expanded ? '收起精修' : '展开微调' }}
              </NButton>
            </div>

            <p v-if="!draft.expanded" class="draft-excerpt">{{ draft.raw_text }}</p>

            <div v-else class="draft-body">
              <div class="grid-2-inner mb-2">
                <NFormItem label="证据形态 (evidence_regimes)" size="small" :show-feedback="false">
                  <NSelect
                    v-model:value="draft.evidence_regimes"
                    multiple
                    size="small"
                    :options="evidenceRegimeSelectOptions"
                  />
                </NFormItem>
                <NFormItem label="适用边界 (applies_when)" size="small" :show-feedback="false">
                  <NInput v-model:value="draft.applies_when" size="small" placeholder="可选，留空由编译器自动提炼" />
                </NFormItem>
              </div>
              <NInput
                v-model:value="draft.raw_text"
                type="textarea"
                :autosize="{ minRows: 3, maxRows: 7 }"
                placeholder="候选段落原文…"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="modal-footer">
        <div class="footer-left">
          <span class="text-xs opacity-70">入库初始状态：</span>
          <NSelect v-model:value="targetStatus" size="small" :options="MATERIAL_STATUS_OPTIONS" style="width: 130px" />
          <span class="text-xs opacity-60">（入库后自动触发 River 离线 Wiki 三态编译）</span>
        </div>
        <NSpace :size="10">
          <NButton size="small" :disabled="decomposing || submitting" @click="visible = false">关闭</NButton>
          <NButton
            size="small"
            type="primary"
            :loading="submitting"
            :disabled="!canManage || !selectedCount || decomposing"
            @click="handleBatchImport"
          >
            批量入库并编译（已选 {{ selectedCount }} 条）
          </NButton>
        </NSpace>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.decompose-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 76vh;
  overflow-y: auto;
  padding-right: 4px;
}

.source-config-card {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: rgba(148, 163, 184, 0.04);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.meta-grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 12px;
}

.dragger-inner {
  padding: 10px 0;
}

.dragger-title {
  font-size: 14px;
  font-weight: 600;
}

.dragger-sub {
  margin-top: 4px;
  font-size: 12px;
  opacity: 0.65;
}

.decompose-action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.results-zone {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.results-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.results-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.draft-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: var(--n-card-color, #ffffff);
  transition: opacity 0.15s ease;
}

.draft-card.outline-highlight {
  border-color: rgba(245, 158, 11, 0.6);
  background: rgba(254, 243, 199, 0.18);
}

.draft-card.unchecked {
  opacity: 0.58;
}

.draft-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.heading-chip {
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.14);
  font-size: 11px;
  font-weight: 600;
}

.draft-applies {
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.72;
}

.draft-excerpt {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  opacity: 0.82;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.draft-body {
  margin-top: 10px;
}

.grid-2-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.footer-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .meta-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
