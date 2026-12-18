<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { SelectGroupOption, SelectOption } from 'naive-ui';
import {
  ACADEMIC_LEVEL_OPTIONS,
  ALL_DISCIPLINE_OPTIONS,
  ASSET_TYPE_OPTIONS,
  DOC_TYPE_OPTIONS,
  EVIDENCE_REGIME_OPTIONS,
  RESEARCH_TYPE_OPTIONS,
  SECTION_ROLE_GROUPS,
  runWritingWikiPlayground,
  type PlaygroundCandidateItem,
  type WritingMaterialAssetType,
  type WritingMaterialEvidenceRegime,
  type WritingMaterialTaxonomy,
  type WritingWikiPlaygroundResponse
} from '@/service/api/writing-materials';

defineOptions({ name: 'WikiPlaygroundModal' });

interface Props {
  show: boolean;
  initialSlug?: string;
  taxonomy?: WritingMaterialTaxonomy;
}

const props = withDefaults(defineProps<Props>(), {
  initialSlug: '',
  taxonomy: undefined
});

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
}>();

const visible = computed({
  get: () => props.show,
  set: (val: boolean) => emit('update:show', val)
});

const running = ref(false);
const result = ref<WritingWikiPlaygroundResponse | null>(null);

const query = reactive({
  title: '供应链数字化协同对专精特新制造企业创新韧性的影响机制研究',
  major: '工商管理 / 应用经济学',
  discipline_code: '0202',
  doc_type: 'thesis',
  academic_level: 'master',
  research_type: 'cross-sectional',
  section_title: '2.2 数字化转型与企业创新韧性的国内外研究现状',
  section_role: 'literature_review.thematic_synthesis',
  evidence_regime: 'abstract_only' as WritingMaterialEvidenceRegime,
  asset_type: 'prose_exemplar' as WritingMaterialAssetType,
  forced_slug: '',
  evidence_clues:
    '[1] 李明等 (2024, 中国工业经济)：基于2015-2022年制造业上市公司数据，发现供应链数字协同显著缩短交付周期并降低外部冲击下的研发中断概率，但在客户集中度过高时存在锁定效应。\n[2] 张华与王磊 (2023, 管理世界)：从动态能力视角指出，数字平台嵌入需匹配跨部门知识整合机制才能提升突破式创新韧性。\n[3] Ivanov & Dolgui (2022, IJPR)：提出数字孪生供应链有助于提升风险早期感知，但针对资源受限型中小制造企业的实证证据仍不充分。'
});

watch(
  () => props.show,
  isOpen => {
    if (!isOpen) return;
    query.forced_slug = props.initialSlug || '';
  }
);

const disciplineSelectOptions = computed<SelectOption[]>(() => {
  const list = props.taxonomy?.discipline_codes?.length
    ? [...props.taxonomy.discipline_codes, ...(props.taxonomy.sub_discipline_codes || [])]
    : ALL_DISCIPLINE_OPTIONS;
  return list.map(item => ({ label: item.label, value: item.value }));
});

const docTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.doc_types?.length ? props.taxonomy.doc_types : DOC_TYPE_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const levelSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.academic_levels?.length ? props.taxonomy.academic_levels : ACADEMIC_LEVEL_OPTIONS).map(item => ({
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

const assetTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.asset_types?.length ? props.taxonomy.asset_types : ASSET_TYPE_OPTIONS).map(item => ({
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

function applyPreset(kind: 'econ_review' | 'cs_arch' | 'metadata_cautious') {
  if (kind === 'econ_review') {
    Object.assign(query, {
      title: '供应链数字化协同对专精特新制造企业创新韧性的影响机制研究',
      major: '应用经济学',
      discipline_code: '0202',
      doc_type: 'thesis',
      academic_level: 'master',
      research_type: 'cross-sectional',
      section_title: '2.2 国内外研究现状与述评',
      section_role: 'literature_review.thematic_synthesis',
      evidence_regime: 'abstract_only',
      asset_type: 'prose_exemplar',
      evidence_clues:
        '[1] 李明等 (2024, 中国工业经济)：利用制造业面板发现供应链数字协同能降低外部冲击下的研发中断风险，但在高客户集中度情境下受限。\n[2] 张华与王磊 (2023, 管理世界)：指出数字技术嵌入需配合组织治理重塑方可提升创新韧性。\n[3] Ivanov (2022, IJPR)：讨论数字孪生预警能力，但缺乏中小制造企业细粒度样本检验。'
    });
  } else if (kind === 'cs_arch') {
    Object.assign(query, {
      title: '面向多租户知识库的轻量级确定性语义路由系统设计与实现',
      major: '计算机科学与技术',
      discipline_code: '0812',
      doc_type: 'thesis',
      academic_level: 'bachelor',
      research_type: 'system-development',
      section_title: '3.2 分层索引与语义路由模块架构设计',
      section_role: 'methods.system_architecture',
      evidence_regime: 'pure_theoretical',
      asset_type: 'prose_exemplar',
      evidence_clues:
        '系统由 PostgreSQL GIN 受控元数据索引层、30s 内存版本缓存层、LLM 紧凑目录点选器与三道后置确定性门禁组成；避免引入向量检索冷启动与不可解释召回噪音，接口 P95 延迟控制在 15ms 以内。'
    });
  } else {
    Object.assign(query, {
      title: '新能源汽车热管理系统故障诊断研究综述',
      major: '机械工程',
      discipline_code: '0802',
      doc_type: 'literature-review',
      academic_level: 'bachelor',
      research_type: 'narrative-review',
      section_title: '1.2 国外相关研究演进（弱证据题录测试）',
      section_role: 'literature_review.metadata_cautious',
      evidence_regime: 'metadata_only',
      asset_type: 'prose_exemplar',
      evidence_clues:
        '[1] Kim et al. (2023, Applied Thermal Engineering) — 仅题录：《Fault detection of EV battery thermal management systems》，无摘要原文。\n[2] Muller & Weber (2021, SAE Technical Paper) — 仅题录：《Heat pump control strategies under cold climate》，无摘要原文。'
    });
  }
}

async function handleRunPlayground() {
  if (!query.title.trim() || !query.section_title.trim()) {
    window.$message?.warning('请填写模拟论文题目与目标章节名称');
    return;
  }
  running.value = true;
  try {
    const { data, error } = await runWritingWikiPlayground({
      title: query.title.trim(),
      major: query.major.trim() || undefined,
      discipline_code: query.discipline_code,
      doc_type: query.doc_type,
      academic_level: query.academic_level,
      research_type: query.research_type || undefined,
      section_title: query.section_title.trim(),
      section_role: query.section_role,
      evidence_regime: query.evidence_regime,
      asset_type: query.asset_type,
      evidence_clues: query.evidence_clues.trim(),
      forced_slug: query.forced_slug.trim() || undefined
    });
    if (!error && data) {
      result.value = data;
    }
  } finally {
    running.value = false;
  }
}

/** Normalized playground output computed helpers */
const selectedSlugsSet = computed<Set<string>>(() => {
  const set = new Set<string>();
  const r = result.value;
  if (!r) return set;
  if (r.selected_slug) set.add(r.selected_slug);
  if (Array.isArray(r.selected_slugs)) {
    r.selected_slugs.forEach(s => set.add(s));
  }
  if (Array.isArray(r.candidates)) {
    r.candidates.forEach(c => {
      if (c.selected) set.add(c.slug);
    });
  }
  return set;
});

const candidatesList = computed<PlaygroundCandidateItem[]>(() => result.value?.candidates || []);

const blueprintPromptText = computed(
  () =>
    result.value?.blueprint_prompt ||
    result.value?.isolated_prompt ||
    '<SEMANTIC_WRITING_BLUEPRINT>\n（服务端未返回隔离仓 Prompt 快照）\n</SEMANTIC_WRITING_BLUEPRINT>'
);

const generatedSampleText = computed(() => result.value?.sample_text || result.value?.generated_text || '');

const citationMappingList = computed(() =>
  Array.isArray(result.value?.citation_mapping) ? result.value!.citation_mapping : []
);

const citationsReordered = computed(
  () =>
    Boolean(result.value?.citations_reordered) ||
    citationMappingList.value.some(item => item.output_index !== item.source_index)
);

const plagiarismGate = computed(() => {
  const g = result.value?.gates?.plagiarism || result.value?.gates?.ngram;
  const maxOverlap = Number(g?.max_contiguous_chars ?? g?.max_10gram_overlap ?? 0);
  const jaccard = Number(g?.jaccard_5gram ?? 0);
  const passed = g?.passed !== undefined ? Boolean(g.passed) : maxOverlap < 10 && jaccard <= 0.18;
  return {
    passed,
    maxOverlap,
    jaccard,
    snippets: g?.conflict_snippets || [],
    issues: g?.issues || []
  };
});

const entityLeakGate = computed(() => {
  const g = result.value?.gates?.entity_leak || result.value?.gates?.forbidden_entities;
  const leaked = Array.isArray(g?.leaked_entities) ? g.leaked_entities : [];
  const passed = g?.passed !== undefined ? Boolean(g.passed) : leaked.length === 0;
  return {
    passed,
    leaked,
    checkedCount: g?.checked_count ?? g?.effective_forbidden?.length ?? 0,
    effectiveForbidden: g?.effective_forbidden || [],
    issues: g?.issues || []
  };
});

const styleAigcGate = computed(() => {
  const g = result.value?.gates?.aigc_style || result.value?.gates?.evidence_aigc;
  const aigcScore = Number(g?.aigc_risk_score ?? 0);
  const issues = Array.isArray(g?.issues) ? g.issues : [];
  const hasDuplicateCitation = Boolean(g?.has_duplicate_citation);
  const duplicateCitations = Array.isArray(g?.duplicate_citations) ? g.duplicate_citations : [];
  const passed =
    g?.passed !== undefined ? Boolean(g.passed) : aigcScore < 45 && !g?.has_label_lead && !hasDuplicateCitation;
  return {
    passed,
    aigcScore,
    citationPreserved: g?.citation_preserved !== false,
    hasLabelLead: Boolean(g?.has_label_lead),
    hasDuplicateCitation,
    duplicateCitations,
    issues
  };
});

const allGatesPassed = computed(() => {
  if (!result.value) return true;
  if (typeof result.value.guard_passed === 'boolean') return result.value.guard_passed;
  if (typeof result.value.gates?.passed === 'boolean') return result.value.gates.passed;
  return plagiarismGate.value.passed && entityLeakGate.value.passed && styleAigcGate.value.passed;
});

async function copyText(content: string, label: string) {
  try {
    await navigator.clipboard.writeText(content);
    window.$message?.success(`已复制${label}`);
  } catch {
    window.$message?.warning('复制失败，请手动选中复制');
  }
}
</script>

<template>
  <NDrawer v-model:show="visible" width="min(1380px, 98vw)" placement="right" :mask-closable="!running">
    <NDrawerContent
      title="Wiki 路由与仿写试写调试台 (Playground)"
      closable
      :native-scrollbar="false"
      :body-content-style="{ padding: '16px 20px' }"
    >
      <div class="playground-layout">
        <!-- Left Parameter Console -->
        <aside class="param-pane">
          <div class="pane-head">
            <strong>模拟写作请求入参</strong>
            <NSpace :size="4">
              <NButton size="tiny" secondary @click="applyPreset('econ_review')">经管综述预设</NButton>
              <NButton size="tiny" secondary @click="applyPreset('cs_arch')">工学架构预设</NButton>
              <NButton size="tiny" secondary @click="applyPreset('metadata_cautious')">仅题录弱证据</NButton>
            </NSpace>
          </div>

          <NForm label-placement="top" size="small" :show-feedback="false" class="pg-form">
            <NFormItem label="模拟论文题目" required>
              <NInput v-model:value="query.title" placeholder="输入测试论文题目" />
            </NFormItem>

            <div class="grid-2">
              <NFormItem label="国标学科编码">
                <NSelect v-model:value="query.discipline_code" filterable :options="disciplineSelectOptions" />
              </NFormItem>
              <NFormItem label="专业名称">
                <NInput v-model:value="query.major" placeholder="如：应用经济学" />
              </NFormItem>
            </div>

            <div class="grid-3">
              <NFormItem label="文档类型">
                <NSelect v-model:value="query.doc_type" :options="docTypeSelectOptions" />
              </NFormItem>
              <NFormItem label="学历层次">
                <NSelect v-model:value="query.academic_level" :options="levelSelectOptions" />
              </NFormItem>
              <NFormItem label="资产粒度">
                <NSelect v-model:value="query.asset_type" :options="assetTypeSelectOptions" />
              </NFormItem>
            </div>

            <div class="grid-2">
              <NFormItem label="研究类型">
                <NSelect v-model:value="query.research_type" filterable :options="researchTypeSelectOptions" />
              </NFormItem>
              <NFormItem label="证据形态 (硬过滤)">
                <NSelect v-model:value="query.evidence_regime" :options="evidenceRegimeSelectOptions" />
              </NFormItem>
            </div>

            <NFormItem label="目标章节标题" required>
              <NInput v-model:value="query.section_title" placeholder="如：2.2 国内外研究现状与述评" />
            </NFormItem>

            <NFormItem label="目标章节功能角色 (section_role)" required>
              <NSelect v-model:value="query.section_role" filterable :options="sectionRoleGroupedOptions" />
            </NFormItem>

            <NFormItem label="指定锁定 Slug（可选，留空走真实路由点选）">
              <NInput v-model:value="query.forced_slug" clearable placeholder="留空由模型在 PG 候选索引中自动点选" />
            </NFormItem>

            <NFormItem label="测试文献摘要 / 实证数据线索 (Grounded Evidence)">
              <NInput
                v-model:value="query.evidence_clues"
                type="textarea"
                :autosize="{ minRows: 5, maxRows: 10 }"
                placeholder="输入 2~4 条真实文献摘要、题录或章节事实数据线索，验证试写样段只使用此证据而不串味范文事实…"
              />
            </NFormItem>

            <NButton type="primary" block :loading="running" @click="handleRunPlayground">
              ▶ 运行语义路由与门禁试写
            </NButton>
          </NForm>
        </aside>

        <!-- Right 4-Stage Pipeline Visualization -->
        <main class="pipeline-pane">
          <NSpin :show="running">
            <div v-if="!result" class="empty-stage">
              <NEmpty
                description="在左侧配置模拟题目、章节角色与文献线索，点击「运行语义路由与门禁试写」查看完整四步链路"
              >
                <template #extra>
                  <NButton size="small" type="primary" secondary @click="handleRunPlayground">
                    使用默认经管预设立即试跑
                  </NButton>
                </template>
              </NEmpty>
            </div>

            <div v-else class="stages-stack">
              <!-- Step 1: PG Hard-Filtered 10-20 Compact Wiki Index Candidates -->
              <section class="stage-card">
                <div class="stage-head">
                  <div class="stage-title-row">
                    <span class="step-badge">STEP 1</span>
                    <h4>PG 硬筛紧凑 Wiki 索引候选表（{{ candidatesList.length }} 条）</h4>
                  </div>
                  <NTag v-if="result.latency_ms" size="small" :bordered="false" type="info">
                    端到端耗时 {{ result.latency_ms }} ms
                  </NTag>
                </div>

                <div v-if="result.selection_reason || selectedSlugsSet.size" class="selection-callout">
                  <div class="callout-top">
                    <NTag size="small" type="success">
                      ✓ 命中素材：{{ [...selectedSlugsSet].join(', ') || '自动匹配' }}
                    </NTag>
                  </div>
                  <div v-if="result.selection_reason" class="callout-reason">
                    <strong>点选理由：</strong>
                    {{ result.selection_reason }}
                  </div>
                </div>

                <div v-if="candidatesList.length" class="candidate-table-wrap">
                  <table class="candidate-table">
                    <thead>
                      <tr>
                        <th style="width: 78px">路由状态</th>
                        <th style="width: 170px">Slug / 等级</th>
                        <th style="width: 190px">标题</th>
                        <th>适用边界 (`applies_when`) &amp; 语步链</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="cand in candidatesList"
                        :key="cand.slug"
                        :class="{ 'hit-row': selectedSlugsSet.has(cand.slug) || cand.selected }"
                      >
                        <td>
                          <NTag v-if="selectedSlugsSet.has(cand.slug) || cand.selected" size="small" type="success">
                            ★ 命中
                          </NTag>
                          <span v-else class="text-xs opacity-50">候选</span>
                        </td>
                        <td>
                          <code class="slug-code">{{ cand.slug }}</code>
                          <NTag
                            size="tiny"
                            class="ml-1"
                            :type="(cand.quality_tier || cand.tier) === 'S' ? 'success' : 'info'"
                          >
                            {{ cand.quality_tier || cand.tier || 'A' }}
                          </NTag>
                        </td>
                        <td class="font-medium">{{ cand.title }}</td>
                        <td>
                          <div class="text-xs leading-relaxed">{{ cand.applies_when || '-' }}</div>
                          <div v-if="cand.rhetorical_moves?.length" class="moves-inline">
                            <span v-for="mv in cand.rhetorical_moves" :key="mv" class="move-chip">{{ mv }}</span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <pre v-else-if="result.wiki_index_markdown" class="code-block">{{ result.wiki_index_markdown }}</pre>
                <NAlert v-else type="warning" :bordered="false">
                  当前筛选条件下 PG 未召回已发布候选素材，请先发布对应学科或 `00 通用学术` 的语义素材。
                </NAlert>
              </section>

              <!-- Step 2: Physical Isolation Prompt <SEMANTIC_WRITING_BLUEPRINT> -->
              <section class="stage-card">
                <div class="stage-head">
                  <div class="stage-title-row">
                    <span class="step-badge">STEP 2</span>
                    <h4>物理隔离仓 `&lt;SEMANTIC_WRITING_BLUEPRINT&gt;` 注入 Prompt</h4>
                  </div>
                  <NButton size="tiny" quaternary @click="copyText(blueprintPromptText, '隔离仓 Prompt')">
                    复制 Prompt
                  </NButton>
                </div>
                <pre class="code-block">{{ blueprintPromptText }}</pre>
              </section>

              <!-- Step 3: Trial Generated Sample Output -->
              <section class="stage-card">
                <div class="stage-head">
                  <div class="stage-title-row">
                    <span class="step-badge">STEP 3</span>
                    <h4>仿写试写产出样段（{{ generatedSampleText.trim().length }} 字）</h4>
                  </div>
                  <NButton
                    v-if="generatedSampleText"
                    size="tiny"
                    quaternary
                    @click="copyText(generatedSampleText, '试写样段')"
                  >
                    复制样段
                  </NButton>
                </div>
                <div class="sample-paper-box">
                  {{ generatedSampleText || '（未返回试写正文）' }}
                </div>
                <div
                  v-if="citationMappingList.length >= 2 || citationsReordered"
                  class="citation-map-bar"
                  :class="citationsReordered ? 'reordered' : 'ordered'"
                >
                  <span class="citation-map-label">
                    {{ citationsReordered ? '已按 GB/T 7714 顺序编码重排：' : 'GB/T 7714 顺序编码校验通过：' }}
                  </span>
                  <span v-for="item in citationMappingList" :key="item.output_index" class="citation-map-pill">
                    [{{ item.output_index }}]
                    <template v-if="citationsReordered">← 原[{{ item.source_index }}]</template>
                  </span>
                </div>
              </section>

              <!-- Step 4: Three Deterministic Imitation Firewall Gates -->
              <section class="stage-card">
                <div class="stage-head">
                  <div class="stage-title-row">
                    <span class="step-badge">STEP 4</span>
                    <h4>三道确定性防火墙门禁跑分看板 (`imitation-guard`)</h4>
                  </div>
                  <NTag :type="allGatesPassed ? 'success' : 'error'" size="medium">
                    {{ allGatesPassed ? '✓ 三道门禁全绿通过 (PASS)' : '✕ 触发红牌门禁告警 (BLOCKED)' }}
                  </NTag>
                </div>

                <div class="gates-grid">
                  <!-- Gate 1: 10-gram Plagiarism -->
                  <div class="gate-box" :class="plagiarismGate.passed ? 'pass' : 'fail'">
                    <div class="gate-top">
                      <strong>防火墙 1 · 10-gram 防抄袭</strong>
                      <NTag size="tiny" :type="plagiarismGate.passed ? 'success' : 'error'">
                        {{ plagiarismGate.passed ? '通过' : '红牌拦截' }}
                      </NTag>
                    </div>
                    <div class="gate-metrics">
                      <div>
                        <span class="m-label">最长连续重合字数</span>
                        <span class="m-val" :class="{ 'text-rose-600': plagiarismGate.maxOverlap >= 10 }">
                          {{ plagiarismGate.maxOverlap }} 字
                        </span>
                        <small class="m-rule">红线 &lt; 10 字</small>
                      </div>
                      <div>
                        <span class="m-label">5-gram Jaccard</span>
                        <span class="m-val" :class="{ 'text-rose-600': plagiarismGate.jaccard > 0.18 }">
                          {{ plagiarismGate.jaccard.toFixed(3) }}
                        </span>
                        <small class="m-rule">红线 ≤ 0.180</small>
                      </div>
                    </div>
                    <div v-if="plagiarismGate.snippets.length" class="gate-issues">
                      重合片段：{{ plagiarismGate.snippets.join(' / ') }}
                    </div>
                  </div>

                  <!-- Gate 2: Forbidden Entity Leakage -->
                  <div class="gate-box" :class="entityLeakGate.passed ? 'pass' : 'fail'">
                    <div class="gate-top">
                      <strong>防火墙 2 · 范文实体防泄漏</strong>
                      <NTag size="tiny" :type="entityLeakGate.passed ? 'success' : 'error'">
                        {{ entityLeakGate.passed ? '零串味' : '实体泄漏' }}
                      </NTag>
                    </div>
                    <div class="gate-metrics">
                      <div>
                        <span class="m-label">泄漏禁用词数</span>
                        <span class="m-val" :class="{ 'text-rose-600': entityLeakGate.leaked.length > 0 }">
                          {{ entityLeakGate.leaked.length }} 个
                        </span>
                        <small class="m-rule">已校验 {{ entityLeakGate.checkedCount }} 个黑名单词</small>
                      </div>
                    </div>
                    <div v-if="entityLeakGate.leaked.length" class="gate-issues">
                      命中范文禁用词：{{ entityLeakGate.leaked.join('、') }}
                    </div>
                    <div v-else class="gate-ok-note">未检测到任何原范文专有变量、机构或地名污染</div>
                  </div>

                  <!-- Gate 3: Evidence Fidelity & AIGC Risk -->
                  <div class="gate-box" :class="styleAigcGate.passed ? 'pass' : 'fail'">
                    <div class="gate-top">
                      <strong>防火墙 3 · 证据保真与去 AI 味</strong>
                      <NTag size="tiny" :type="styleAigcGate.passed ? 'success' : 'error'">
                        {{ styleAigcGate.passed ? '通过' : '需自修' }}
                      </NTag>
                    </div>
                    <div class="gate-metrics">
                      <div>
                        <span class="m-label">AIGC 风险分</span>
                        <span class="m-val" :class="{ 'text-rose-600': styleAigcGate.aigcScore >= 45 }">
                          {{ styleAigcGate.aigcScore }}
                        </span>
                        <small class="m-rule">红线 &lt; 45</small>
                      </div>
                      <div>
                        <span class="m-label">引文节奏与段首检查</span>
                        <span class="m-val text-sm">
                          {{ styleAigcGate.citationPreserved ? '引文完好' : '引文异常' }} ·
                          {{ styleAigcGate.hasDuplicateCitation ? '同段重复单引' : '无同段冗余引' }} ·
                          {{ styleAigcGate.hasLabelLead ? '含标签起段' : '自然主谓起段' }}
                        </span>
                      </div>
                    </div>
                    <ul v-if="styleAigcGate.issues.length" class="issue-ul">
                      <li v-for="(iss, idx) in styleAigcGate.issues" :key="idx">{{ iss }}</li>
                    </ul>
                    <div v-else class="gate-ok-note">引文编号闭合且句法节奏自然</div>
                  </div>
                </div>
              </section>
            </div>
          </NSpin>
        </main>
      </div>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.playground-layout {
  display: grid;
  grid-template-columns: 420px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.param-pane {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: var(--n-card-color, #ffffff);
  position: sticky;
  top: 0;
}

.pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--n-border-color, #e5e7eb);
  flex-wrap: wrap;
  font-size: 13px;
}

.pg-form :deep(.n-form-item) {
  margin-bottom: 10px;
}

.pg-form :deep(.n-form-item-label) {
  padding-bottom: 3px;
  font-size: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0 10px;
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0 8px;
}

.empty-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 440px;
  border-radius: 10px;
  border: 1px dashed var(--n-border-color, #cbd5e1);
}

.stages-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.stage-card {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: var(--n-card-color, #ffffff);
}

.stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.stage-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stage-title-row h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.step-badge {
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--n-primary-color, #4f46e5);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.03em;
}

.selection-callout {
  padding: 10px 12px;
  margin-bottom: 10px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.08);
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.callout-reason {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.55;
}

.candidate-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--n-border-color, #e5e7eb);
  border-radius: 8px;
}

.candidate-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.candidate-table th,
.candidate-table td {
  padding: 8px 10px;
  text-align: left;
  border-bottom: 1px solid var(--n-border-color, #e5e7eb);
  vertical-align: top;
}

.candidate-table thead th {
  background: rgba(148, 163, 184, 0.08);
  font-weight: 600;
}

.candidate-table tr.hit-row {
  background: rgba(16, 185, 129, 0.1);
}

.slug-code {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.15);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
}

.moves-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.move-chip {
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(79, 70, 229, 0.08);
  color: var(--n-primary-color, #4f46e5);
  font-size: 11px;
}

.code-block {
  margin: 0;
  padding: 12px 14px;
  max-height: 260px;
  overflow: auto;
  border-radius: 8px;
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
}

.sample-paper-box {
  padding: 14px 16px;
  border-radius: 8px;
  background: rgba(248, 250, 252, 0.9);
  border: 1px solid var(--n-border-color, #e2e8f0);
  font-size: 13.5px;
  line-height: 1.8;
  white-space: pre-wrap;
}

.citation-map-bar {
  margin-top: 8px;
  padding: 6px 10px;
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
}

.citation-map-bar.reordered {
  background: rgba(59, 130, 246, 0.08);
  border: 1px solid rgba(59, 130, 246, 0.28);
  color: #1d4ed8;
}

.citation-map-bar.ordered {
  background: rgba(16, 185, 129, 0.08);
  border: 1px solid rgba(16, 185, 129, 0.28);
  color: #047857;
}

.citation-map-label {
  font-weight: 600;
}

.citation-map-pill {
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px solid currentColor;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
}

.gates-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.gate-box {
  padding: 12px 14px;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gate-box.pass {
  background: rgba(209, 250, 229, 0.32);
  border: 1px solid rgba(16, 185, 129, 0.45);
}

.gate-box.fail {
  background: rgba(254, 226, 226, 0.42);
  border: 1px solid rgba(244, 63, 94, 0.55);
}

.gate-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12.5px;
}

.gate-metrics {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.m-label {
  display: block;
  font-size: 11px;
  opacity: 0.65;
}

.m-val {
  display: block;
  margin-top: 2px;
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.m-rule {
  display: block;
  font-size: 11px;
  opacity: 0.55;
}

.gate-issues {
  padding: 6px 8px;
  border-radius: 5px;
  background: rgba(244, 63, 94, 0.12);
  color: #be123c;
  font-size: 11.5px;
  line-height: 1.45;
}

.gate-ok-note {
  font-size: 11.5px;
  color: #047857;
  opacity: 0.85;
}

.issue-ul {
  margin: 0;
  padding-left: 16px;
  font-size: 11.5px;
  color: #be123c;
  line-height: 1.45;
}

@media (max-width: 1100px) {
  .playground-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .param-pane {
    position: static;
  }
  .gates-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
