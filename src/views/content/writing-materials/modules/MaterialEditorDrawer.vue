<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { SelectGroupOption, SelectOption } from 'naive-ui';
import {
  ACADEMIC_LEVEL_OPTIONS,
  ALL_DISCIPLINE_OPTIONS,
  ASSET_TYPE_OPTIONS,
  COMPILE_STATUS_OPTIONS,
  DOC_TYPE_OPTIONS,
  EVIDENCE_REGIME_OPTIONS,
  INJECT_MODE_OPTIONS,
  MATERIAL_STATUS_OPTIONS,
  QUALITY_TIER_OPTIONS,
  RESEARCH_TYPE_OPTIONS,
  SECTION_ROLE_GROUPS,
  SECTION_ROLE_OPTIONS,
  compileWritingMaterial,
  createWritingMaterial,
  fetchWritingMaterialDetail,
  normalizeWritingMaterial,
  previewCompileWritingMaterial,
  updateWritingMaterial,
  type StructuralMoveItem,
  type StructuralOutlineChapter,
  type WritingMaterialAssetType,
  type WritingMaterialCompileStatus,
  type WritingMaterialInjectMode,
  type WritingMaterialItem,
  type WritingMaterialQualityTier,
  type WritingMaterialSkeleton,
  type WritingMaterialStatus,
  type WritingMaterialStyleFingerprint,
  type WritingMaterialTaxonomy,
  type WritingMaterialUpsertPayload
} from '@/service/api/writing-materials';

defineOptions({ name: 'MaterialEditorDrawer' });

interface Props {
  show: boolean;
  editingItem?: WritingMaterialItem | null;
  prefillDiscipline?: string;
  prefillSectionRole?: string;
  prefillAssetType?: WritingMaterialAssetType | '';
  taxonomy?: WritingMaterialTaxonomy;
  canManage?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  editingItem: null,
  prefillDiscipline: '',
  prefillSectionRole: '',
  prefillAssetType: '',
  taxonomy: undefined,
  canManage: false
});

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
  (e: 'saved'): void;
  (e: 'viewRules'): void;
}>();

const visible = computed({
  get: () => props.show,
  set: (val: boolean) => emit('update:show', val)
});

const loadingDetail = ref(false);
const compiling = ref(false);
const saving = ref(false);
const skeletonMode = ref<'visual' | 'json'>('visual');
const skeletonJsonText = ref('{}');
const skeletonJsonError = ref('');
const wikiPreviewTab = ref<'edit' | 'render'>('edit');

interface EditableOutlineSubsection {
  title: string;
  desc: string;
  extra?: Record<string, unknown>;
}

interface EditableOutlineChapter {
  title: string;
  role: string;
  desc: string;
  children: EditableOutlineSubsection[];
  extra?: Record<string, unknown>;
}

interface EditableRecommendedVisual {
  semanticType: string;
  renderMode: string;
  sectionRole: string;
  scenario: string;
  extra?: Record<string, unknown>;
}

const VISUAL_SEMANTIC_TYPE_OPTIONS: SelectOption[] = [
  { label: '物理组成/机理示意图 (generated)', value: 'generated' },
  { label: '流程图 (flowchart)', value: 'flowchart' },
  { label: '泳道图 (swimlane)', value: 'swimlane' },
  { label: '结构分解树 (tree)', value: 'tree' },
  { label: '时间轴 (timeline)', value: 'timeline' },
  { label: '拓扑/关系网络图 (network)', value: 'network' },
  { label: '折线趋势图 (line)', value: 'line' },
  { label: '柱状对比图 (bar)', value: 'bar' },
  { label: '散点图 (scatter)', value: 'scatter' },
  { label: '面积图 (area)', value: 'area' },
  { label: '占比图 (pie)', value: 'pie' }
];

const VISUAL_RENDER_MODE_OPTIONS: SelectOption[] = [
  { label: '免费高精矢量 (deterministic_svg)', value: 'deterministic_svg' },
  { label: '免费统计图 (deterministic_chart)', value: 'deterministic_chart' },
  { label: 'AI整图机理示意图 [计费] (ai_image)', value: 'ai_image' },
  { label: 'AI美学重绘 [计费] (ai_redraw)', value: 'ai_redraw' }
];

const SVG_SEMANTIC_TYPES = new Set(['flowchart', 'swimlane', 'tree', 'timeline', 'network']);
const CHART_SEMANTIC_TYPES = new Set(['line', 'bar', 'scatter', 'area', 'pie']);

function getDefaultRenderModeForSemanticType(semanticType: string): string {
  const normalized = semanticType.trim().toLowerCase();
  if (normalized === 'generated') return 'ai_image';
  if (SVG_SEMANTIC_TYPES.has(normalized)) return 'deterministic_svg';
  if (CHART_SEMANTIC_TYPES.has(normalized)) return 'deterministic_chart';
  return 'deterministic_svg';
}

const FORBIDDEN_AI_ILLUSTRATION_DISCIPLINES = new Set(['02', '0201', '0202', '1202', '0301', '01', '05', '06']);

function isForbiddenAiIllustrationDiscipline(code: string): boolean {
  const c = code.trim();
  if (FORBIDDEN_AI_ILLUSTRATION_DISCIPLINES.has(c)) return true;
  return /^(?:01|02|05|06)\d{2}$/.test(c);
}

const DEFAULT_SAMPLE_MOVE_TEMPLATE = '围绕[核心研究议题]，既有文献大体沿着[机制/视角A]与[机制/视角B]两条线索展开探讨。';

interface EditorFormState {
  id: string;
  slug: string;
  asset_type: WritingMaterialAssetType;
  title: string;
  doc_types: string[];
  discipline_codes: string[];
  academic_levels: string[];
  research_types: string[];
  section_roles: string[];
  rhetorical_moves: string[];
  evidence_regimes: string[];
  keywords: string[];
  applies_when: string;
  raw_text: string;
  wiki_markdown: string;
  moves: StructuralMoveItem[];
  outline_chapters: EditableOutlineChapter[];
  recommended_visuals: EditableRecommendedVisual[];
  extra_skeleton: WritingMaterialSkeleton;
  rhetorical_rules: string[];
  contrast_bad: string;
  contrast_good: string;
  style_fingerprint: WritingMaterialStyleFingerprint;
  forbidden_entities: string[];
  linked_slugs: string[];
  inject_mode: WritingMaterialInjectMode;
  quality_tier: WritingMaterialQualityTier;
  quality_score: number;
  source_origin: string;
  source_ref: string;
  status: WritingMaterialStatus;
  compile_status: WritingMaterialCompileStatus;
  compile_error: string;
  compile_model: string;
}

function createEmptyState(): EditorFormState {
  const initialAssetType: WritingMaterialAssetType = props.prefillAssetType || 'prose_exemplar';
  const isInitialOutline = initialAssetType === 'outline_archetype';
  return {
    id: '',
    slug: '',
    asset_type: initialAssetType,
    title: '',
    doc_types: ['thesis', 'journal'],
    discipline_codes: props.prefillDiscipline ? [props.prefillDiscipline] : ['00'],
    academic_levels: ['bachelor', 'master'],
    research_types: ['generic'],
    section_roles: props.prefillSectionRole
      ? [props.prefillSectionRole]
      : isInitialOutline
        ? []
        : ['literature_review.thematic_synthesis'],
    rhetorical_moves: [],
    evidence_regimes: ['with_fulltext', 'abstract_only'],
    keywords: [],
    applies_when: '',
    raw_text: '',
    wiki_markdown: '',
    moves: isInitialOutline
      ? []
      : [
          {
            move: 'establish_axis',
            template: DEFAULT_SAMPLE_MOVE_TEMPLATE
          }
        ],
    outline_chapters: isInitialOutline
      ? [
          {
            title: '',
            role: props.prefillSectionRole || '',
            desc: '',
            children: []
          }
        ]
      : [],
    recommended_visuals: [],
    extra_skeleton: {},
    rhetorical_rules: ['以完整主谓句自然推进论证，严禁使用“短词+句号/冒号”标签起段。'],
    contrast_bad: '',
    contrast_good: '',
    style_fingerprint: {},
    forbidden_entities: [],
    linked_slugs: [],
    inject_mode: 'skeleton_only',
    quality_tier: 'A',
    quality_score: 85,
    source_origin: 'editorial-curated',
    source_ref: '',
    status: 'draft',
    compile_status: 'queued',
    compile_error: '',
    compile_model: ''
  };
}

const form = reactive<EditorFormState>(createEmptyState());
const isOutline = computed(() => form.asset_type === 'outline_archetype');
const skeletonPlaceholder = computed(() =>
  JSON.stringify(
    isOutline.value
      ? {
          chapters: [{ title: '研究设计', role: 'methods.research_design', desc: '说明变量构建与识别策略' }],
          recommended_visuals: [
            {
              semanticType: 'flowchart',
              renderMode: 'deterministic_svg',
              sectionRole: 'methods.research_design',
              scenario: '技术路线与研究框架流程图'
            }
          ]
        }
      : { moves: [{ move: 'establish_axis', template: '...' }] },
    null,
    2
  )
);

const isZeroAiIllustrationDiscipline = computed(() =>
  form.discipline_codes.some(code => isForbiddenAiIllustrationDiscipline(code))
);

function isAiIllustrationVisualItem(vis: Pick<EditableRecommendedVisual, 'semanticType' | 'renderMode'>): boolean {
  return vis.semanticType === 'generated' || vis.renderMode === 'ai_image';
}

const showZeroAiIllustrationAlert = computed(
  () =>
    isOutline.value && isZeroAiIllustrationDiscipline.value && form.recommended_visuals.some(isAiIllustrationVisualItem)
);

/** Controlled vocabulary options with built-in fallback dictionaries */
const assetTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.asset_types?.length ? props.taxonomy.asset_types : ASSET_TYPE_OPTIONS).map(item => ({
    label: item.label,
    value: item.value
  }))
);

const disciplineSelectOptions = computed<SelectOption[]>(() => {
  const top = props.taxonomy?.discipline_codes?.length ? props.taxonomy.discipline_codes : [];
  const sub = props.taxonomy?.sub_discipline_codes?.length ? props.taxonomy.sub_discipline_codes : [];
  const combined = top.length ? [...top, ...sub] : ALL_DISCIPLINE_OPTIONS;
  const seen = new Set<string>();
  return combined
    .filter(opt => {
      if (seen.has(opt.value)) return false;
      seen.add(opt.value);
      return true;
    })
    .map(opt => ({ label: opt.label, value: opt.value }));
});

const sectionRoleGroupedOptions = computed<Array<SelectOption | SelectGroupOption>>(() => {
  return SECTION_ROLE_GROUPS.map(group => ({
    type: 'group',
    label: group.label,
    key: group.key,
    children: group.roles.map(role => ({
      label: `${role.label} (${role.value})`,
      value: role.value
    }))
  }));
});

const standardSectionRoleSet = new Set(SECTION_ROLE_OPTIONS.map(r => r.value));

function getRoleDisplayLabel(roleVal: string): string {
  const matched = SECTION_ROLE_OPTIONS.find(r => r.value === roleVal);
  return matched ? `${matched.label} (${matched.value})` : roleVal;
}

function getChapterRoleOptions(currentRole?: string): Array<SelectOption | SelectGroupOption> {
  const trimmed = (currentRole || '').trim();
  const customOption: SelectOption[] =
    trimmed && !standardSectionRoleSet.has(trimmed) ? [{ label: `${trimmed} (保留自定义角色)`, value: trimmed }] : [];
  return [...customOption, ...sectionRoleGroupedOptions.value];
}

function getVisualSectionRoleOptions(currentRole?: string): Array<SelectOption | SelectGroupOption> {
  const chapterRoleMap = new Map<string, string[]>();
  form.outline_chapters.forEach((ch, idx) => {
    const r = ch.role.trim();
    if (!r) return;
    const hint = ch.title.trim() ? `第${idx + 1}章 ${ch.title.trim()}` : `第${idx + 1}章`;
    const list = chapterRoleMap.get(r) || [];
    list.push(hint);
    chapterRoleMap.set(r, list);
  });

  const configuredSet = new Set(chapterRoleMap.keys());
  const options: Array<SelectOption | SelectGroupOption> = [];

  if (chapterRoleMap.size > 0) {
    options.push({
      type: 'group',
      key: 'current_archetype_chapters',
      label: '★ 当前原型已配置章节角色（优先推荐）',
      children: [...chapterRoleMap.entries()].map(([roleVal, chapterHints]) => ({
        label: `${getRoleDisplayLabel(roleVal)} · [${chapterHints.join('、')}]`,
        value: roleVal
      }))
    });
  }

  const trimmedCurrent = (currentRole || '').trim();
  if (trimmedCurrent && !configuredSet.has(trimmedCurrent) && !standardSectionRoleSet.has(trimmedCurrent)) {
    options.push({
      label: `${trimmedCurrent} (自定义章节角色)`,
      value: trimmedCurrent
    });
  }

  for (const group of SECTION_ROLE_GROUPS) {
    const remaining = group.roles.filter(role => !configuredSet.has(role.value));
    if (!remaining.length) continue;
    options.push({
      type: 'group',
      key: group.key,
      label: group.label,
      children: remaining.map(role => ({
        label: `${role.label} (${role.value})`,
        value: role.value
      }))
    });
  }

  return options;
}

const evidenceRegimeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.evidence_regimes?.length ? props.taxonomy.evidence_regimes : EVIDENCE_REGIME_OPTIONS).map(opt => ({
    label: opt.label,
    value: opt.value
  }))
);

const docTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.doc_types?.length ? props.taxonomy.doc_types : DOC_TYPE_OPTIONS).map(opt => ({
    label: opt.label,
    value: opt.value
  }))
);

const academicLevelSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.academic_levels?.length ? props.taxonomy.academic_levels : ACADEMIC_LEVEL_OPTIONS).map(opt => ({
    label: opt.label,
    value: opt.value
  }))
);

const researchTypeSelectOptions = computed<SelectOption[]>(() =>
  (props.taxonomy?.research_types?.length ? props.taxonomy.research_types : RESEARCH_TYPE_OPTIONS).map(opt => ({
    label: opt.label,
    value: opt.value
  }))
);

const sourceOriginOptions: SelectOption[] = [
  { label: '运营精编选段 (editorial-curated)', value: 'editorial-curated' },
  { label: '高分标杆论文拆解 (benchmark-paper)', value: 'benchmark-paper' },
  { label: '核心期刊典范段落 (core-journal)', value: 'core-journal' },
  { label: '存量资产迁移 (legacy-migrated)', value: 'legacy-migrated' }
];

/** Local heuristic AIGC score fallback when not yet compiled */
const estimatedAigcScore = computed<number | null>(() => {
  if (typeof form.style_fingerprint?.aigc_risk_score === 'number') {
    return Math.round(form.style_fingerprint.aigc_risk_score);
  }
  const text = form.raw_text.trim();
  if (text.length < 30) return null;
  let score = 6;
  const connectorMatches = text.match(
    /此外|与此同时|值得注意的是|总而言之|综上所述|不仅如此|显而易见|尽管如此|必须认识到|不可否认|不容忽视|存在一定(?:的)?(?:局限|不足)/g
  );
  if (connectorMatches) score += Math.min(connectorMatches.length * 10, 40);
  if (/^(?:\*\*|__)?[\u4e00-\u9fff]{2,6}(?:\*\*|__)?\s*[。：:]/m.test(text)) score += 18;
  if (/首先[\s\S]*其次|第一[\s\S]*第二|一方面[\s\S]*另一方面/.test(text)) score += 18;
  return Math.min(95, score);
});

const compiledAigcFlags = computed<string[]>(() => {
  const raw = (form.style_fingerprint as Record<string, unknown> | undefined)?.aigc_flags;
  return Array.isArray(raw) ? raw.map(v => String(v)).filter(Boolean) : [];
});

const compiledLengthCv = computed<number | null>(() => {
  const cv = form.style_fingerprint?.length_cv;
  return typeof cv === 'number' && Number.isFinite(cv) && cv > 0 ? Number(cv.toFixed(2)) : null;
});

const hasCompiledAigcScore = computed(() => typeof form.style_fingerprint?.aigc_risk_score === 'number');

const isAigcWarning = computed(() => (estimatedAigcScore.value ?? 0) >= 25 || compiledAigcFlags.value.length > 0);

const compileStatusMeta = computed(() => {
  return COMPILE_STATUS_OPTIONS.find(item => item.value === form.compile_status) || COMPILE_STATUS_OPTIONS[0];
});

function omitKeys(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const excluded = new Set(keys);
  for (const [k, v] of Object.entries(obj)) {
    if (!excluded.has(k)) out[k] = v;
  }
  return out;
}

function extractSkeletonParts(skeleton: WritingMaterialSkeleton): {
  moves: StructuralMoveItem[];
  chapters: EditableOutlineChapter[];
  recommendedVisuals: EditableRecommendedVisual[];
  extra: Record<string, unknown>;
} {
  const copy: Record<string, unknown> = { ...skeleton };
  const rawMoves = Array.isArray(copy.moves) ? copy.moves : [];
  const rawChapters = Array.isArray(copy.chapters) ? copy.chapters : [];
  const rawVisuals = Array.isArray(copy.recommended_visuals) ? copy.recommended_visuals : [];

  delete copy.moves;
  delete copy.chapters;
  delete copy.recommended_visuals;

  const moves: StructuralMoveItem[] = rawMoves.map((m, idx) => {
    const record = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
    return {
      move: String(record.move || record.move_id || record.tag || `move_${idx + 1}`),
      label: record.label ? String(record.label) : undefined,
      template: String(record.template || record.pattern || record.desc || ''),
      note: record.note ? String(record.note) : undefined
    };
  });

  const chapters: EditableOutlineChapter[] = rawChapters
    .filter(ch => ch && typeof ch === 'object')
    .map(ch => {
      const record = ch as Record<string, unknown>;
      const rawChildren = Array.isArray(record.children) ? record.children : [];
      const children: EditableOutlineSubsection[] = rawChildren
        .filter(sub => sub && typeof sub === 'object')
        .map(sub => {
          const subRec = sub as Record<string, unknown>;
          return {
            title: String(subRec.title ?? ''),
            desc: String(subRec.desc ?? ''),
            extra: omitKeys(subRec, ['title', 'desc'])
          };
        });
      return {
        title: String(record.title ?? ''),
        role: String(record.role ?? ''),
        desc: String(record.desc ?? ''),
        children,
        extra: omitKeys(record, ['title', 'role', 'desc', 'children'])
      };
    });

  const recommendedVisuals: EditableRecommendedVisual[] = rawVisuals
    .filter(v => v && typeof v === 'object')
    .map(v => {
      const record = v as Record<string, unknown>;
      const semanticType =
        typeof record.semanticType === 'string' && record.semanticType.trim()
          ? record.semanticType.trim().toLowerCase()
          : 'flowchart';
      const renderMode =
        typeof record.renderMode === 'string' && record.renderMode.trim()
          ? record.renderMode.trim()
          : getDefaultRenderModeForSemanticType(semanticType);
      return {
        semanticType,
        renderMode,
        sectionRole: typeof record.sectionRole === 'string' ? record.sectionRole.trim() : '',
        scenario: typeof record.scenario === 'string' ? record.scenario : '',
        extra: omitKeys(record, ['semanticType', 'renderMode', 'sectionRole', 'scenario'])
      };
    });

  return { moves, chapters, recommendedVisuals, extra: copy };
}

function serializeVisualSkeleton(): WritingMaterialSkeleton {
  const cleanMoves = form.moves
    .filter(m => m.move.trim() || m.template.trim())
    .map((m, idx) => ({
      move: m.move.trim() || `move_${idx + 1}`,
      ...(m.label?.trim() ? { label: m.label.trim() } : {}),
      template: m.template.trim(),
      ...(m.note?.trim() ? { note: m.note.trim() } : {})
    }));

  const cleanChapters: StructuralOutlineChapter[] = form.outline_chapters
    .filter(
      ch =>
        ch.title.trim() ||
        ch.role.trim() ||
        ch.desc.trim() ||
        ch.children.some(sub => sub.title.trim() || sub.desc.trim())
    )
    .map(ch => {
      const cleanChildren = ch.children
        .filter(sub => sub.title.trim() || sub.desc.trim())
        .map(sub => ({
          ...sub.extra,
          title: sub.title.trim(),
          ...(sub.desc.trim() ? { desc: sub.desc.trim() } : {})
        }));
      return {
        ...ch.extra,
        title: ch.title.trim(),
        ...(ch.role.trim() ? { role: ch.role.trim() } : {}),
        ...(ch.desc.trim() ? { desc: ch.desc.trim() } : {}),
        ...(cleanChildren.length ? { children: cleanChildren } : {})
      };
    });

  const cleanVisuals = form.recommended_visuals
    .filter(v => v.semanticType.trim() || v.scenario.trim() || v.sectionRole.trim())
    .map(v => {
      const semanticType = v.semanticType.trim().toLowerCase() || 'flowchart';
      const renderMode = v.renderMode.trim() || getDefaultRenderModeForSemanticType(semanticType);
      return {
        ...v.extra,
        semanticType,
        renderMode,
        sectionRole: v.sectionRole.trim(),
        scenario: v.scenario.trim()
      };
    });

  if (isOutline.value) {
    return {
      ...form.extra_skeleton,
      chapters: cleanChapters,
      recommended_visuals: cleanVisuals,
      ...(cleanMoves.length ? { moves: cleanMoves } : {})
    };
  }

  return {
    ...form.extra_skeleton,
    ...(cleanChapters.length ? { chapters: cleanChapters } : {}),
    ...(cleanVisuals.length ? { recommended_visuals: cleanVisuals } : {}),
    ...(cleanMoves.length ? { moves: cleanMoves } : {})
  };
}

function buildSkeletonObject(): WritingMaterialSkeleton {
  if (skeletonMode.value === 'json') {
    try {
      const parsed = JSON.parse(skeletonJsonText.value || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as WritingMaterialSkeleton;
      }
    } catch {
      // fall back to visual state
    }
  }
  return serializeVisualSkeleton();
}

function syncVisualToJson() {
  skeletonJsonText.value = JSON.stringify(serializeVisualSkeleton(), null, 2);
  skeletonJsonError.value = '';
}

function handleSwitchSkeletonMode(nextMode: 'visual' | 'json') {
  if (nextMode === skeletonMode.value) return;
  if (nextMode === 'json') {
    syncVisualToJson();
    skeletonMode.value = 'json';
  } else {
    try {
      const parsed = JSON.parse(skeletonJsonText.value || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        skeletonJsonError.value = '骨架 JSON 顶层必须是对象结构 {}';
        return;
      }
      const { moves, chapters, recommendedVisuals, extra } = extractSkeletonParts(parsed as WritingMaterialSkeleton);
      form.moves = moves;
      form.outline_chapters = chapters;
      form.recommended_visuals = recommendedVisuals;
      form.extra_skeleton = extra;
      skeletonJsonError.value = '';
      skeletonMode.value = 'visual';
    } catch (err) {
      skeletonJsonError.value = `JSON 解析错误：${(err as Error).message}`;
    }
  }
}

function populateFromMaterial(rawItem: Partial<WritingMaterialItem>) {
  const item = normalizeWritingMaterial(rawItem);
  const { moves, chapters, recommendedVisuals, extra } = extractSkeletonParts(item.structural_skeleton);

  Object.assign(form, {
    id: item.id,
    slug: item.slug,
    asset_type: item.asset_type,
    title: item.title,
    doc_types: item.doc_types.length ? [...item.doc_types] : ['thesis'],
    discipline_codes: item.discipline_codes.length ? [...item.discipline_codes] : ['00'],
    academic_levels: [...item.academic_levels],
    research_types: [...item.research_types],
    section_roles: [...item.section_roles],
    rhetorical_moves: [...item.rhetorical_moves],
    evidence_regimes: [...item.evidence_regimes],
    keywords: [...item.keywords],
    applies_when: item.applies_when,
    raw_text: item.raw_text,
    wiki_markdown: item.wiki_markdown,
    moves: moves.length ? moves : item.asset_type === 'outline_archetype' ? [] : [{ move: 'move_1', template: '' }],
    outline_chapters: chapters,
    recommended_visuals: recommendedVisuals,
    extra_skeleton: extra,
    rhetorical_rules: item.rhetorical_rules.length ? [...item.rhetorical_rules] : [''],
    contrast_bad: item.contrast.bad,
    contrast_good: item.contrast.good,
    style_fingerprint: { ...item.style_fingerprint },
    forbidden_entities: [...item.forbidden_entities],
    linked_slugs: [...item.linked_slugs],
    inject_mode: item.inject_mode,
    quality_tier: item.quality_tier,
    quality_score: item.quality_score,
    source_origin: item.source_origin || 'editorial-curated',
    source_ref: item.source_ref,
    status: item.status,
    compile_status: item.compile_status,
    compile_error: item.compile_error,
    compile_model: item.compile_model
  });

  syncVisualToJson();
  skeletonMode.value = 'visual';
}

watch(
  () => props.show,
  async isOpen => {
    if (!isOpen) return;
    skeletonJsonError.value = '';
    wikiPreviewTab.value = 'edit';

    if (props.editingItem?.id) {
      populateFromMaterial(props.editingItem);
      loadingDetail.value = true;
      try {
        const { data, error } = await fetchWritingMaterialDetail(props.editingItem.id);
        if (!error && data) {
          populateFromMaterial(data);
        }
      } finally {
        loadingDetail.value = false;
      }
    } else {
      Object.assign(form, createEmptyState());
      syncVisualToJson();
      skeletonMode.value = 'visual';
    }
  }
);

function handleAssetTypeChange(nextType: WritingMaterialAssetType) {
  if (skeletonMode.value === 'json') {
    try {
      const parsed = JSON.parse(skeletonJsonText.value || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const { moves, chapters, recommendedVisuals, extra } = extractSkeletonParts(parsed as WritingMaterialSkeleton);
        form.moves = moves;
        form.outline_chapters = chapters;
        form.recommended_visuals = recommendedVisuals;
        form.extra_skeleton = extra;
      }
    } catch {
      // keep existing visual arrays
    }
  }

  form.asset_type = nextType;

  if (nextType === 'outline_archetype') {
    if (
      !form.id &&
      form.moves.length === 1 &&
      form.moves[0].move === 'establish_axis' &&
      form.moves[0].template === DEFAULT_SAMPLE_MOVE_TEMPLATE
    ) {
      form.moves = [];
    }
    if (!form.outline_chapters.length) {
      form.outline_chapters.push({
        title: '',
        role: form.section_roles[0] || '',
        desc: '',
        children: []
      });
    }
  } else if (!form.moves.length) {
    form.moves.push({
      move: 'move_1',
      template: ''
    });
  }

  if (skeletonMode.value === 'visual') {
    syncVisualToJson();
  }
}

function handleTierChange(tier: WritingMaterialQualityTier) {
  form.quality_tier = tier;
  const preset = QUALITY_TIER_OPTIONS.find(opt => opt.value === tier);
  if (preset) {
    form.quality_score = preset.defaultScore;
  }
}

/** Block A: L1 Outline Chapters CRUD */
function addOutlineChapter() {
  form.outline_chapters.push({
    title: '',
    role: '',
    desc: '',
    children: []
  });
}

function moveOutlineChapter(idx: number, delta: number) {
  const target = idx + delta;
  if (target < 0 || target >= form.outline_chapters.length) return;
  const [item] = form.outline_chapters.splice(idx, 1);
  form.outline_chapters.splice(target, 0, item);
}

function removeOutlineChapter(idx: number) {
  form.outline_chapters.splice(idx, 1);
}

function addOutlineSubsection(chapterIdx: number) {
  const chapter = form.outline_chapters[chapterIdx];
  if (!chapter) return;
  chapter.children.push({
    title: '',
    desc: ''
  });
}

function moveOutlineSubsection(chapterIdx: number, subIdx: number, delta: number) {
  const chapter = form.outline_chapters[chapterIdx];
  if (!chapter) return;
  const target = subIdx + delta;
  if (target < 0 || target >= chapter.children.length) return;
  const [sub] = chapter.children.splice(subIdx, 1);
  chapter.children.splice(target, 0, sub);
}

function removeOutlineSubsection(chapterIdx: number, subIdx: number) {
  const chapter = form.outline_chapters[chapterIdx];
  if (!chapter) return;
  chapter.children.splice(subIdx, 1);
}

/** Block B: L1 Recommended Visuals CRUD & 3-Axis Linkage */
function addRecommendedVisual() {
  const firstChapterRole = form.outline_chapters.map(c => c.role.trim()).find(Boolean) || '';
  const defaultSemantic = 'flowchart';
  form.recommended_visuals.push({
    semanticType: defaultSemantic,
    renderMode: getDefaultRenderModeForSemanticType(defaultSemantic),
    sectionRole: firstChapterRole,
    scenario: ''
  });
}

function moveRecommendedVisual(idx: number, delta: number) {
  const target = idx + delta;
  if (target < 0 || target >= form.recommended_visuals.length) return;
  const [item] = form.recommended_visuals.splice(idx, 1);
  form.recommended_visuals.splice(target, 0, item);
}

function removeRecommendedVisual(idx: number) {
  form.recommended_visuals.splice(idx, 1);
}

function handleVisualSemanticTypeChange(vis: EditableRecommendedVisual, nextSemanticType: string) {
  vis.semanticType = nextSemanticType;
  vis.renderMode = getDefaultRenderModeForSemanticType(nextSemanticType);
}

function addMove() {
  form.moves.push({
    move: `move_${form.moves.length + 1}`,
    template: ''
  });
}

function moveStep(idx: number, delta: number) {
  const target = idx + delta;
  if (target < 0 || target >= form.moves.length) return;
  const [item] = form.moves.splice(idx, 1);
  form.moves.splice(target, 0, item);
}

function removeMove(idx: number) {
  form.moves.splice(idx, 1);
}

function addRule(afterIdx?: number) {
  if (form.rhetorical_rules.length >= 12) return;
  const pos = afterIdx === undefined ? form.rhetorical_rules.length : afterIdx + 1;
  form.rhetorical_rules.splice(pos, 0, '');
}

function removeRule(idx: number) {
  if (form.rhetorical_rules.length <= 1) {
    form.rhetorical_rules[0] = '';
    return;
  }
  form.rhetorical_rules.splice(idx, 1);
}

function fillSampleRawText() {
  if (isOutline.value) {
    form.title = form.title || '双向固定效应实证识别与异质性机制检验提纲原型';
    form.applies_when =
      form.applies_when ||
      '适用于具备平衡/非平衡面板统计数据的经管实证学位论文或期刊论文，包含理论机制推导、基准回归、内生性稳健性与分组异质性检验。';
    form.raw_text =
      '第1章 绪论\n1.1 研究背景与问题提出\n1.2 研究意义与技术路线\n第2章 文献综述与理论假设\n2.1 国内外研究现状梳理\n2.2 理论机制与研究假设提出\n第3章 研究设计与变量模型\n3.1 样本选取与数据来源\n3.2 核心变量定义与双向固定效应模型构建\n第4章 实证结果与机制检验\n4.1 描述性统计与基准回归分析\n4.2 内生性处理、稳健性与异质性检验\n第5章 研究结论与政策启示';
    if (!form.outline_chapters.some(ch => ch.title.trim())) {
      form.outline_chapters = [
        {
          title: '绪论',
          role: 'introduction.method_roadmap',
          desc: '凝练现实痛点与研究问题，交代全文逻辑主线与技术路线。',
          children: [
            { title: '研究背景与问题提出', desc: '聚焦制度背景与经验事实矛盾' },
            { title: '研究思路与技术路线', desc: '说明章节递进结构与方法组合' }
          ]
        },
        {
          title: '文献综述与理论假设',
          role: 'theory.framework_mechanism',
          desc: '按机制线索评述文献缺口，推导核心作用机理与待检验假设。',
          children: [
            { title: '国内外文献评述', desc: '归并共识分歧并导出本文边际贡献' },
            { title: '理论分析与研究假设', desc: '拆解直接效应与调节/中介传导路径' }
          ]
        },
        {
          title: '研究设计与变量模型',
          role: 'methods.research_design',
          desc: '界定样本筛选口径、核心变量测度指标与计量识别方程。',
          children: []
        },
        {
          title: '实证结果与稳健性检验',
          role: 'results.empirical_baseline',
          desc: '报告基准回归、内生性工具变量检验与多维异质性分组结果。',
          children: []
        },
        {
          title: '研究结论与对策建议',
          role: 'conclusion.summary',
          desc: '总结核心实证发现，提出紧扣识别机制的针对性政策启示与研究局限。',
          children: []
        }
      ];
    }
    if (!form.recommended_visuals.length) {
      form.recommended_visuals = [
        {
          semanticType: 'flowchart',
          renderMode: 'deterministic_svg',
          sectionRole: 'introduction.method_roadmap',
          scenario: '全文研究思路与技术路线总体框架图'
        },
        {
          semanticType: 'tree',
          renderMode: 'deterministic_svg',
          sectionRole: 'theory.framework_mechanism',
          scenario: '理论传导机制与研究假设逻辑结构图'
        }
      ];
    }
    syncVisualToJson();
    return;
  }

  form.title = form.title || '双线索聚类与情境缺口型文献评述';
  form.raw_text =
    '围绕数字化转型与制造企业全要素生产率的关系，既有讨论大体沿着要素配置优化与组织治理重塑两条线索展开。一类研究侧重技术渗透效应，利用沪深A股上市公司面板数据证实工业互联网平台接入能够缓解信息不对称并提升库存周转率，但一旦企业面临高度路径依赖的科层惯性，单纯的硬件投资往往难以转化为持续创新产出；另一类工作将视线转向组织互补资产，指出高管数字认知与跨部门协同机制会显著改变技术吸收效率。两类线索虽然各自验证了数字技术赋能的均值效应，却大多停留在大型成熟制造企业情境，对资源受限型专精特新中小企业在供应链波动下的边界条件讨论仍然偏少。';
}

function generateStandardWikiMarkdown(): string {
  const moves = form.moves.filter(m => m.move.trim() || m.template.trim());
  const moveTags = moves.map(m => m.move.trim()).filter(Boolean);
  const aigcVal = estimatedAigcScore.value ?? 0;
  const rules = form.rhetorical_rules.map(r => r.trim()).filter(Boolean);
  const links = form.linked_slugs.map(s => s.trim()).filter(Boolean);

  const lines: string[] = [
    '---',
    `slug: ${form.slug.trim() || 'pending-slug'}`,
    `asset_type: ${form.asset_type}`,
    `disciplines: [${form.discipline_codes.join(', ')}]`,
    `levels: [${form.academic_levels.join(', ')}]`,
    `section_roles: [${form.section_roles.join(', ')}]`,
    `evidence_regimes: [${form.evidence_regimes.join(', ')}]`,
    `rhetorical_moves: [${(moveTags.length ? moveTags : form.rhetorical_moves).join(', ')}]`,
    `quality_tier: ${form.quality_tier}`,
    `aigc_risk_score: ${aigcVal}`,
    '---',
    '',
    `# ${form.title.trim() || '未命名写作语义素材'}`,
    '',
    '## 适用边界',
    form.applies_when.trim() || '（待补充适用场景与证据前提说明）',
    '',
    '## 去实体化语步骨架'
  ];

  if (moves.length) {
    moves.forEach((m, idx) => {
      lines.push(`${idx + 1}. **[${m.move.trim()}]** ${m.template.trim()}`);
    });
  } else {
    lines.push('```json', JSON.stringify(buildSkeletonObject(), null, 2), '```');
  }

  lines.push('', '## 执行铁律');
  if (rules.length) {
    rules.forEach(rule => lines.push(`- ${rule}`));
  } else {
    lines.push('- 保持自然连贯学术语流，禁止标签式起段。');
  }

  lines.push(
    '',
    '## 节奏对照（已脱敏）',
    `- **避免**：${form.contrast_bad.trim() || '学者A研究了X。学者B分析了Y。鲜有文献涉及本文，留下空白。'}`,
    `- **推荐**：${form.contrast_good.trim() || '围绕核心议题按机制线索归并共识与分歧，并将研究缺口收敛到具体样本或情境边界。'}`
  );

  if (links.length) {
    lines.push('', '## 相关页面');
    links.forEach(slug => lines.push(`- [[${slug}]]`));
  }

  return lines.join('\n');
}

function handleRegenerateWikiMarkdown() {
  form.wiki_markdown = generateStandardWikiMarkdown();
  window.$message?.success('已按当前三态结构同步生成标准 Wiki Markdown');
}

async function copyWikiMarkdown() {
  const md = form.wiki_markdown.trim() || generateStandardWikiMarkdown();
  try {
    await navigator.clipboard.writeText(md);
    window.$message?.success('已复制 Wiki Markdown 到剪贴板');
  } catch {
    window.$message?.warning('复制失败，请手动选中文本复制');
  }
}

/** AI Compile Wiki Skeleton (previewCompile for unsaved or draft edits; compile endpoint option for saved) */
async function handleCompileWiki(useSavedEndpoint = false) {
  if (!form.raw_text.trim()) {
    window.$message?.warning('请先粘贴或输入原素材文本 (raw_text) 再触发 AI 编译');
    return;
  }
  compiling.value = true;
  try {
    const { data, error } =
      useSavedEndpoint && form.id
        ? await compileWritingMaterial(form.id)
        : await previewCompileWritingMaterial({
            id: form.id || undefined,
            slug: form.slug.trim() || undefined,
            title: form.title.trim() || undefined,
            asset_type: form.asset_type,
            discipline_codes: form.discipline_codes,
            section_roles: form.section_roles,
            evidence_regimes: form.evidence_regimes,
            doc_types: form.doc_types,
            academic_levels: form.academic_levels,
            research_types: form.research_types,
            raw_text: form.raw_text.trim(),
            inject_mode: form.inject_mode,
            quality_tier: form.quality_tier
          });

    if (error || !data) return;

    const merged = data.asset ? { ...data.asset, ...data } : data;

    if (merged.slug && !form.slug.trim()) form.slug = merged.slug;
    if (merged.title && !form.title.trim()) form.title = merged.title;
    if (merged.applies_when) form.applies_when = merged.applies_when;

    if (merged.structural_skeleton && typeof merged.structural_skeleton === 'object') {
      const { moves, chapters, recommendedVisuals, extra } = extractSkeletonParts(merged.structural_skeleton);
      form.moves = moves;
      form.outline_chapters = chapters;
      form.recommended_visuals = recommendedVisuals;
      form.extra_skeleton = extra;
      syncVisualToJson();
    }

    if (Array.isArray(merged.rhetorical_moves) && merged.rhetorical_moves.length) {
      form.rhetorical_moves = [...merged.rhetorical_moves];
    }

    if (Array.isArray(merged.rhetorical_rules) && merged.rhetorical_rules.length) {
      form.rhetorical_rules = merged.rhetorical_rules.map(r => String(r));
    }

    if (merged.contrast && typeof merged.contrast === 'object') {
      if (merged.contrast.bad !== undefined) form.contrast_bad = String(merged.contrast.bad);
      if (merged.contrast.good !== undefined) form.contrast_good = String(merged.contrast.good);
    }

    if (merged.style_fingerprint && typeof merged.style_fingerprint === 'object') {
      form.style_fingerprint = { ...form.style_fingerprint, ...merged.style_fingerprint };
    }
    if (typeof data.aigc_risk_score === 'number') {
      form.style_fingerprint = { ...form.style_fingerprint, aigc_risk_score: data.aigc_risk_score };
    }

    if (Array.isArray(merged.forbidden_entities)) {
      form.forbidden_entities = [...merged.forbidden_entities];
    }

    if (Array.isArray(merged.linked_slugs)) {
      form.linked_slugs = [...merged.linked_slugs];
    }

    if (merged.compile_status) form.compile_status = merged.compile_status;
    else form.compile_status = 'ready';

    if (merged.compile_model) form.compile_model = merged.compile_model;
    form.compile_error = merged.compile_error || '';

    form.wiki_markdown = merged.wiki_markdown || generateStandardWikiMarkdown();

    window.$message?.success(
      useSavedEndpoint ? '服务端已完成重编译并更新 Wiki 结构' : 'AI 编译成功！请在右侧核对并精修三态结构'
    );
    if (useSavedEndpoint) {
      emit('saved');
    }
  } finally {
    compiling.value = false;
  }
}

function buildUpsertPayload(targetStatus?: WritingMaterialStatus): WritingMaterialUpsertPayload {
  const skeleton = buildSkeletonObject();
  const moveTags = Array.isArray(skeleton.moves)
    ? skeleton.moves.map(m => m.move.trim()).filter(Boolean)
    : form.rhetorical_moves;
  const cleanRules = form.rhetorical_rules.map(r => r.trim()).filter(Boolean);
  const finalStatus = targetStatus || form.status;

  const derivedChapterRoles = Array.isArray(skeleton.chapters)
    ? [...new Set(skeleton.chapters.map(ch => (ch.role || '').trim()).filter(Boolean))]
    : [];
  const effectiveSectionRoles = form.section_roles.length ? form.section_roles : derivedChapterRoles;

  return {
    slug: form.slug.trim() || undefined,
    asset_type: form.asset_type,
    title: form.title.trim(),
    doc_types: form.doc_types,
    discipline_codes: form.discipline_codes,
    academic_levels: form.academic_levels,
    research_types: form.research_types,
    section_roles: effectiveSectionRoles,
    rhetorical_moves: moveTags,
    evidence_regimes: form.evidence_regimes,
    keywords: form.keywords,
    applies_when: form.applies_when.trim(),
    raw_text: form.raw_text.trim(),
    wiki_markdown: form.wiki_markdown.trim() || generateStandardWikiMarkdown(),
    structural_skeleton: skeleton,
    rhetorical_rules: cleanRules,
    contrast: {
      bad: form.contrast_bad.trim(),
      good: form.contrast_good.trim()
    },
    style_fingerprint:
      estimatedAigcScore.value !== null && form.style_fingerprint.aigc_risk_score === undefined
        ? { ...form.style_fingerprint, aigc_risk_score: estimatedAigcScore.value }
        : form.style_fingerprint,
    forbidden_entities: form.forbidden_entities,
    linked_slugs: form.linked_slugs,
    inject_mode: form.inject_mode,
    quality_tier: form.quality_tier,
    quality_score: form.quality_score,
    source_origin: form.source_origin,
    source_ref: form.source_ref.trim(),
    status: finalStatus,
    auto_compile: !cleanRules.length && Boolean(form.raw_text.trim())
  };
}

async function handleSave(targetStatus?: WritingMaterialStatus) {
  if (!props.canManage) return;
  if (!form.title.trim()) {
    window.$message?.warning('请填写素材标题');
    return;
  }
  if (!form.discipline_codes.length) {
    window.$message?.warning('请至少选择 1 个学科门类');
    return;
  }
  if (!form.section_roles.length && form.asset_type !== 'outline_archetype') {
    window.$message?.warning('请至少选择 1 个适用章节功能角色 (section_role)');
    return;
  }

  if (skeletonMode.value === 'json') {
    try {
      const parsed = JSON.parse(skeletonJsonText.value || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        window.$message?.error('去实体化骨架 JSON 必须是合法的对象 {}');
        return;
      }
    } catch (err) {
      window.$message?.error(`去实体化骨架 JSON 格式错误：${(err as Error).message}`);
      return;
    }
  } else {
    syncVisualToJson();
  }

  const payload = buildUpsertPayload(targetStatus);
  const finalStatus = payload.status;

  saving.value = true;
  try {
    const { error } = form.id ? await updateWritingMaterial(form.id, payload) : await createWritingMaterial(payload);

    if (!error) {
      window.$message?.success(finalStatus === 'published' ? '素材已保存并发布至线上 Wiki 索引' : '写作语义素材已保存');
      visible.value = false;
      emit('saved');
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <NDrawer v-model:show="visible" width="min(1340px, 98vw)" placement="right" :mask-closable="!saving && !compiling">
    <NDrawerContent
      :title="form.id ? `编辑写作语义素材 · ${form.slug || form.title}` : '新增写作语义素材（单条精录 + AI 编译 Wiki）'"
      closable
      :native-scrollbar="false"
      :body-content-style="{ padding: '18px 20px', background: 'var(--semantic-drawer-canvas, #f4f6fa)' }"
    >
      <NSpin :show="loadingDetail">
        <div class="editor-split">
          <!-- Left Column: 6D Controlled Taxonomy + Raw Exemplar Input -->
          <section class="editor-col left-col">
            <div class="col-header">
              <div>
                <h3 class="col-title">① 6 维受控分类与原素材录入</h3>
                <p class="col-desc">原素材仅用于运营审计与 10-gram 防抄袭指纹提取，生成期物理隔离</p>
              </div>
              <NButton size="tiny" quaternary type="primary" :disabled="!canManage" @click="fillSampleRawText">
                填入示范样本
              </NButton>
            </div>

            <NForm label-placement="top" size="small" :show-feedback="false" class="compact-form">
              <div class="grid-2">
                <NFormItem label="素材标题" required>
                  <NInput
                    v-model:value="form.title"
                    :disabled="!canManage"
                    maxlength="200"
                    placeholder="如：双线索聚类与情境缺口型文献评述"
                  />
                </NFormItem>
                <NFormItem label="稳定 Wiki Slug（留空自动生成）">
                  <NInput
                    v-model:value="form.slug"
                    :disabled="!canManage"
                    maxlength="100"
                    placeholder="如：lit-synth-econ-001"
                  />
                </NFormItem>
              </div>

              <div class="grid-3">
                <NFormItem label="四级资产粒度 (asset_type)" required>
                  <NSelect
                    :value="form.asset_type"
                    :disabled="!canManage"
                    :options="assetTypeSelectOptions"
                    @update:value="handleAssetTypeChange"
                  />
                </NFormItem>
                <NFormItem label="质量分级 (quality_tier)">
                  <NSelect
                    :value="form.quality_tier"
                    :disabled="!canManage"
                    :options="QUALITY_TIER_OPTIONS"
                    @update:value="handleTierChange"
                  />
                </NFormItem>
                <NFormItem label="质量评分 (0-100)">
                  <NInputNumber
                    v-model:value="form.quality_score"
                    :disabled="!canManage"
                    :min="0"
                    :max="100"
                    :precision="0"
                    style="width: 100%"
                  />
                </NFormItem>
              </div>

              <div class="taxonomy-box">
                <div class="box-subtitle">
                  <span class="subtitle-dot" />
                  <span>受控 6 维分类词表</span>
                  <span class="subtitle-hint">运行时阶梯降级与硬过滤依据 · 已选标签全量展开</span>
                </div>
                <div class="grid-2 taxonomy-grid">
                  <NFormItem label="1. 国标学科树 (discipline_codes)" required>
                    <NSelect
                      v-model:value="form.discipline_codes"
                      class="tax-select tax-select--discipline"
                      :disabled="!canManage"
                      multiple
                      filterable
                      clearable
                      :options="disciplineSelectOptions"
                      placeholder="选择门类或一级学科（00 为通用兜底）"
                    />
                  </NFormItem>
                  <NFormItem label="2. 章节功能角色 (section_roles 20项)" :required="!isOutline">
                    <NSelect
                      v-model:value="form.section_roles"
                      class="tax-select tax-select--role"
                      :disabled="!canManage"
                      multiple
                      filterable
                      clearable
                      :options="sectionRoleGroupedOptions"
                      placeholder="选择适用章节语步角色"
                    />
                  </NFormItem>
                </div>

                <div class="grid-2 taxonomy-grid">
                  <NFormItem label="3. 证据形态硬过滤 (evidence_regimes)">
                    <NSelect
                      v-model:value="form.evidence_regimes"
                      class="tax-select tax-select--regime"
                      :disabled="!canManage"
                      multiple
                      clearable
                      :options="evidenceRegimeSelectOptions"
                      placeholder="严禁跨证据形态错配"
                    />
                  </NFormItem>
                  <NFormItem :label="`4. 适用文档类型 (doc_types ${docTypeSelectOptions.length}类)`">
                    <NSelect
                      v-model:value="form.doc_types"
                      class="tax-select tax-select--doc"
                      :disabled="!canManage"
                      multiple
                      filterable
                      clearable
                      :options="docTypeSelectOptions"
                      placeholder="选择适用文档类型"
                    />
                  </NFormItem>
                </div>

                <div class="grid-2 taxonomy-grid">
                  <NFormItem label="5. 学历 / 期刊层次 (academic_levels)">
                    <NSelect
                      v-model:value="form.academic_levels"
                      class="tax-select tax-select--level"
                      :disabled="!canManage"
                      multiple
                      clearable
                      :options="academicLevelSelectOptions"
                      placeholder="留空表示不限层次"
                    />
                  </NFormItem>
                  <NFormItem :label="`6. 研究类型 (research_types ${researchTypeSelectOptions.length}类)`">
                    <NSelect
                      v-model:value="form.research_types"
                      class="tax-select tax-select--research"
                      :disabled="!canManage"
                      multiple
                      filterable
                      clearable
                      :options="researchTypeSelectOptions"
                      placeholder="选择适用研究范式"
                    />
                  </NFormItem>
                </div>

                <div class="grid-2 taxonomy-grid taxonomy-extra-row">
                  <NFormItem label="检索关键词标签 (keywords)">
                    <div class="tag-field tag-field--keywords">
                      <NDynamicTags v-model:value="form.keywords" :disabled="!canManage" size="small" />
                    </div>
                  </NFormItem>
                  <NFormItem label="生成期注入模式 (inject_mode)">
                    <NSelect v-model:value="form.inject_mode" :disabled="!canManage" :options="INJECT_MODE_OPTIONS" />
                  </NFormItem>
                </div>
              </div>

              <NFormItem label="原素材高分文本 (raw_text) · 粘贴真实人类学术佳段或提纲目录">
                <div class="w-full">
                  <NInput
                    v-model:value="form.raw_text"
                    class="raw-prose-textarea"
                    :disabled="!canManage"
                    type="textarea"
                    :autosize="{ minRows: 8, maxRows: 16 }"
                    maxlength="12000"
                    placeholder="在此粘贴 150–600 字的高分人类学术段落（优先 2022 年及以前或无“首先/其次”枚举腔的顶刊原笔）。点击下方「AI 编译 Wiki 骨架」将自动完成去实体化槽位抽象、禁用实体黑名单提取与 AIGC 体检…"
                  />
                  <div class="raw-toolbar">
                    <span class="text-xs opacity-65">当前 {{ form.raw_text.trim().length }} 字</span>
                    <NSpace :size="8">
                      <NButton
                        v-if="form.id"
                        size="small"
                        secondary
                        type="info"
                        :loading="compiling"
                        :disabled="!canManage || !form.raw_text.trim()"
                        @click="handleCompileWiki(true)"
                      >
                        服务端落库重编译 (compile)
                      </NButton>
                      <NButton
                        size="small"
                        type="primary"
                        :loading="compiling"
                        :disabled="!canManage || !form.raw_text.trim()"
                        @click="handleCompileWiki(false)"
                      >
                        ✦ AI 编译 Wiki 骨架
                      </NButton>
                    </NSpace>
                  </div>
                </div>
              </NFormItem>

              <div class="grid-2">
                <NFormItem label="素材来源类型">
                  <NSelect v-model:value="form.source_origin" :disabled="!canManage" :options="sourceOriginOptions" />
                </NFormItem>
                <NFormItem label="来源出处 / 备注 (source_ref)">
                  <NInput
                    v-model:value="form.source_ref"
                    :disabled="!canManage"
                    maxlength="300"
                    placeholder="如：《经济研究》2024年第3期 / 优秀硕博论文节选"
                  />
                </NFormItem>
              </div>
            </NForm>
          </section>

          <!-- Right Column: Three-State Wiki Representation & Human Refinement -->
          <section class="editor-col right-col">
            <div class="col-header">
              <div>
                <h3 class="col-title">② LLM Wiki 三态结构与防火墙精修</h3>
                <p class="col-desc">编译产出可人工微调，确认无原范文专有实体残留后即可发布</p>
              </div>
              <NSpace :size="6" align="center" wrap>
                <NTag size="small" :bordered="false" :type="compileStatusMeta.tagType">
                  编译：{{ compileStatusMeta.label }}
                </NTag>
                <NTag
                  v-if="estimatedAigcScore !== null"
                  size="small"
                  :bordered="false"
                  :type="isAigcWarning ? 'warning' : 'success'"
                >
                  AIGC {{ hasCompiledAigcScore ? '体检分' : '预估分' }}：{{ estimatedAigcScore }}
                  {{ isAigcWarning ? ' (风险预警)' : ' (纯净)' }}
                </NTag>
                <NTag v-if="compiledLengthCv !== null" size="small" :bordered="false" type="info">
                  句长变异 CV {{ compiledLengthCv }}
                </NTag>
                <NTag v-if="form.style_fingerprint?.avg_sentence_len" size="small" :bordered="false">
                  均句长 {{ Math.round(Number(form.style_fingerprint.avg_sentence_len)) }} 字
                </NTag>
              </NSpace>
            </div>

            <NAlert v-if="form.compile_error" type="error" :bordered="false" class="mb-3">
              最近一次编译异常：{{ form.compile_error }}
            </NAlert>
            <NAlert v-if="isAigcWarning" type="warning" :bordered="false" class="mb-3">
              当前素材存在 AIGC 风格风险（风险分 {{ estimatedAigcScore }}
              <template v-if="compiledAigcFlags.length">：{{ compiledAigcFlags.join('；') }}</template>
              ），可能触发外部 AI 检测器高分，建议更换为 2022
              年及以前的纯人类顶刊原段或去除“首先/其次/尽管如此”枚举转折后再发布。
            </NAlert>

            <NForm label-placement="top" size="small" :show-feedback="false" class="compact-form">
              <NFormItem label="1. 精准适用边界 (applies_when · 直接进入 10~20 行紧凑 Wiki 索引行)">
                <NInput
                  v-model:value="form.applies_when"
                  :disabled="!canManage"
                  type="textarea"
                  :autosize="{ minRows: 2, maxRows: 3 }"
                  maxlength="500"
                  placeholder="1~2 句话精准描述何时点选该素材，如：适用于拥有 4 篇以上带摘要文献的国内外研究现状，需按双机制聚类并导出细分情境缺口。"
                />
              </NFormItem>

              <!-- De-entitized Move Skeleton: Visual List <-> JSON Switch -->
              <div class="skeleton-panel">
                <div class="panel-bar">
                  <span class="panel-title">
                    {{ isOutline ? '2. 章节骨架与图表推荐' : '2. 去实体化语步骨架 (structural_skeleton)' }}
                  </span>
                  <NSpace :size="6">
                    <NButton
                      size="tiny"
                      :type="skeletonMode === 'visual' ? 'primary' : 'default'"
                      :secondary="skeletonMode !== 'visual'"
                      @click="handleSwitchSkeletonMode('visual')"
                    >
                      {{ isOutline ? '章节与图表' : '可视化语步列表' }}
                    </NButton>
                    <NButton
                      size="tiny"
                      :type="skeletonMode === 'json' ? 'primary' : 'default'"
                      :secondary="skeletonMode !== 'json'"
                      @click="handleSwitchSkeletonMode('json')"
                    >
                      JSON 源码编辑
                    </NButton>
                  </NSpace>
                </div>

                <!-- L1 Outline Archetype Visual Dual-Block Editor: Block A (chapters) + Block B (recommended_visuals) -->
                <div v-if="skeletonMode === 'visual' && isOutline" class="outline-visual-editor">
                  <!-- Block A: Chapters Progression Skeleton -->
                  <div class="outline-block">
                    <div class="outline-block-head">
                      <div>
                        <span class="outline-block-badge">区块 A</span>
                        <strong class="outline-block-title">
                          章节推进骨架 (`chapters` · {{ form.outline_chapters.length }} 章)
                        </strong>
                      </div>
                      <NButton size="tiny" type="primary" secondary :disabled="!canManage" @click="addOutlineChapter">
                        + 新增章节
                      </NButton>
                    </div>

                    <div v-if="!form.outline_chapters.length" class="empty-moves">
                      暂未配置提纲章节，点击右上角「+ 新增章节」搭建章节推进骨架（或粘贴目录后触发 AI 编译）。
                    </div>

                    <div class="chapters-stack">
                      <div v-for="(chapter, chIdx) in form.outline_chapters" :key="chIdx" class="chapter-card">
                        <div class="chapter-card-top">
                          <span class="move-index">第 {{ chIdx + 1 }} 章</span>
                          <span v-if="chapter.title.trim()" class="chapter-card-name">{{ chapter.title.trim() }}</span>
                          <div class="move-actions">
                            <NButton
                              size="tiny"
                              quaternary
                              :disabled="!canManage || chIdx === 0"
                              @click="moveOutlineChapter(chIdx, -1)"
                            >
                              ↑ 上移
                            </NButton>
                            <NButton
                              size="tiny"
                              quaternary
                              :disabled="!canManage || chIdx === form.outline_chapters.length - 1"
                              @click="moveOutlineChapter(chIdx, 1)"
                            >
                              ↓ 下移
                            </NButton>
                            <NButton
                              size="tiny"
                              quaternary
                              type="error"
                              :disabled="!canManage"
                              @click="removeOutlineChapter(chIdx)"
                            >
                              删除
                            </NButton>
                          </div>
                        </div>

                        <div class="grid-2 mt-2">
                          <NFormItem label="章标题 (title)">
                            <NInput
                              v-model:value="chapter.title"
                              :disabled="!canManage"
                              placeholder="如：绪论 / 研究设计与模型构建"
                            />
                          </NFormItem>
                          <NFormItem label="章节功能角色 (role · 支持选标准角色或自定义)">
                            <NSelect
                              v-model:value="chapter.role"
                              :disabled="!canManage"
                              filterable
                              tag
                              clearable
                              :options="getChapterRoleOptions(chapter.role)"
                              placeholder="选择 20 项标准角色或输入自定义角色"
                            />
                          </NFormItem>
                        </div>

                        <NFormItem label="本章核心论证职责 (desc)">
                          <NInput
                            v-model:value="chapter.desc"
                            :disabled="!canManage"
                            type="textarea"
                            :autosize="{ minRows: 2, maxRows: 3 }"
                            placeholder="说明本章核心论证职责、证据边界与承上启下要求…"
                          />
                        </NFormItem>

                        <!-- Optional Level-2 Subsections (children) -->
                        <div class="subsection-box">
                          <div class="subsection-head">
                            <span class="text-xs opacity-70">
                              二级小节列表 (`children` · {{ chapter.children.length }} 节，可选)
                            </span>
                            <NButton
                              size="tiny"
                              quaternary
                              type="primary"
                              :disabled="!canManage"
                              @click="addOutlineSubsection(chIdx)"
                            >
                              + 添加小节
                            </NButton>
                          </div>

                          <div v-if="chapter.children.length" class="subsection-list">
                            <div v-for="(sub, subIdx) in chapter.children" :key="subIdx" class="subsection-row">
                              <span class="sub-num">{{ chIdx + 1 }}.{{ subIdx + 1 }}</span>
                              <NInput
                                v-model:value="sub.title"
                                size="small"
                                :disabled="!canManage"
                                placeholder="小节标题（如：研究背景）"
                              />
                              <NInput
                                v-model:value="sub.desc"
                                size="small"
                                :disabled="!canManage"
                                placeholder="小节要点与论证边界（可选）"
                              />
                              <div class="sub-actions">
                                <NButton
                                  size="tiny"
                                  quaternary
                                  :disabled="!canManage || subIdx === 0"
                                  @click="moveOutlineSubsection(chIdx, subIdx, -1)"
                                >
                                  ↑
                                </NButton>
                                <NButton
                                  size="tiny"
                                  quaternary
                                  :disabled="!canManage || subIdx === chapter.children.length - 1"
                                  @click="moveOutlineSubsection(chIdx, subIdx, 1)"
                                >
                                  ↓
                                </NButton>
                                <NButton
                                  size="tiny"
                                  quaternary
                                  type="error"
                                  :disabled="!canManage"
                                  @click="removeOutlineSubsection(chIdx, subIdx)"
                                >
                                  ×
                                </NButton>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Block B: Recommended Visuals 3-Axis Allocation -->
                  <div class="outline-block">
                    <div class="outline-block-head">
                      <div>
                        <span class="outline-block-badge visual">区块 B</span>
                        <strong class="outline-block-title">
                          推荐配图与图表三轴分配 (`recommended_visuals` · {{ form.recommended_visuals.length }} 项)
                        </strong>
                      </div>
                      <NSpace :size="6" align="center">
                        <NButton text size="tiny" type="primary" @click="emit('viewRules')">
                          <template #icon><SvgIcon icon="mdi:table-eye" /></template>
                          学科图表规则
                        </NButton>
                        <NButton
                          size="tiny"
                          type="primary"
                          secondary
                          :disabled="!canManage"
                          @click="addRecommendedVisual"
                        >
                          + 新增推荐图表
                        </NButton>
                      </NSpace>
                    </div>

                    <!-- Real-time 0% Commercial AI Illustration Redline Guard -->
                    <NAlert v-if="showZeroAiIllustrationAlert" type="warning" show-icon class="mb-2">
                      当前学科受 0% 商业插画红线保护，生成期会自动将 AI
                      整图降级为免费矢量结构图，建议直接选用结构树/流程图/时间轴
                    </NAlert>

                    <div v-if="!form.recommended_visuals.length" class="empty-moves">
                      未单独配置图表推荐，生成期默认沿用所选学科图表规则；点击「+
                      新增推荐图表」可为章节预设图型、计费模式与场景。
                    </div>

                    <div v-else class="visuals-stack">
                      <div
                        v-for="(vis, vIdx) in form.recommended_visuals"
                        :key="vIdx"
                        class="visual-item-card"
                        :class="{
                          'redline-warn': isZeroAiIllustrationDiscipline && isAiIllustrationVisualItem(vis)
                        }"
                      >
                        <div class="chapter-card-top">
                          <span class="move-index">图表 #{{ vIdx + 1 }}</span>
                          <NTag
                            size="tiny"
                            :bordered="false"
                            :type="
                              vis.renderMode === 'ai_image' || vis.renderMode === 'ai_redraw' ? 'warning' : 'success'
                            "
                          >
                            {{
                              vis.renderMode === 'ai_image' || vis.renderMode === 'ai_redraw'
                                ? '生图计费模式'
                                : '免费确定性渲染'
                            }}
                          </NTag>
                          <NTag
                            v-if="isZeroAiIllustrationDiscipline && isAiIllustrationVisualItem(vis)"
                            size="tiny"
                            type="error"
                          >
                            触发学科 0% 插画红线
                          </NTag>
                          <div class="move-actions">
                            <NButton
                              size="tiny"
                              quaternary
                              :disabled="!canManage || vIdx === 0"
                              @click="moveRecommendedVisual(vIdx, -1)"
                            >
                              ↑ 上移
                            </NButton>
                            <NButton
                              size="tiny"
                              quaternary
                              :disabled="!canManage || vIdx === form.recommended_visuals.length - 1"
                              @click="moveRecommendedVisual(vIdx, 1)"
                            >
                              ↓ 下移
                            </NButton>
                            <NButton
                              size="tiny"
                              quaternary
                              type="error"
                              :disabled="!canManage"
                              @click="removeRecommendedVisual(vIdx)"
                            >
                              删除
                            </NButton>
                          </div>
                        </div>

                        <div class="grid-2 mt-2">
                          <NFormItem label="1. 图型 (semanticType)">
                            <NSelect
                              :value="vis.semanticType"
                              :disabled="!canManage"
                              :options="VISUAL_SEMANTIC_TYPE_OPTIONS"
                              @update:value="val => handleVisualSemanticTypeChange(vis, String(val))"
                            />
                          </NFormItem>
                          <NFormItem label="2. 渲染与计费模式 (renderMode)">
                            <NSelect
                              v-model:value="vis.renderMode"
                              :disabled="!canManage"
                              :options="VISUAL_RENDER_MODE_OPTIONS"
                            />
                          </NFormItem>
                        </div>

                        <div class="grid-2">
                          <NFormItem label="3. 适用章节角色 (sectionRole)">
                            <NSelect
                              v-model:value="vis.sectionRole"
                              :disabled="!canManage"
                              filterable
                              clearable
                              tag
                              :options="getVisualSectionRoleOptions(vis.sectionRole)"
                              placeholder="优先选择当前原型章节角色（留空不限章节）"
                            />
                          </NFormItem>
                          <NFormItem label="4. 适用场景与典型图题说明 (scenario)">
                            <NInput
                              v-model:value="vis.scenario"
                              :disabled="!canManage"
                              placeholder="如：发动机冷却系统组成结构与大小循环工作原理示意图"
                            />
                          </NFormItem>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- L2 / L3 / L4 De-entitized Rhetorical Moves Visual Editor -->
                <div v-if="skeletonMode === 'visual' && !isOutline" class="moves-list">
                  <div v-if="!form.moves.length" class="empty-moves">
                    暂无语步条目，可点击下方「+ 添加语步」或切换至 JSON 模式编辑提纲章节结构。
                  </div>
                  <div v-for="(mv, idx) in form.moves" :key="idx" class="move-card">
                    <div class="move-card-top">
                      <span class="move-index">Move {{ idx + 1 }}</span>
                      <NInput
                        v-model:value="mv.move"
                        :disabled="!canManage"
                        size="tiny"
                        style="width: 190px"
                        placeholder="语步标签 如 establish_axis"
                      />
                      <NInput
                        v-model:value="mv.label"
                        :disabled="!canManage"
                        size="tiny"
                        style="width: 150px"
                        placeholder="中文简称（可选）"
                      />
                      <div class="move-actions">
                        <NButton size="tiny" quaternary :disabled="!canManage || idx === 0" @click="moveStep(idx, -1)">
                          ↑
                        </NButton>
                        <NButton
                          size="tiny"
                          quaternary
                          :disabled="!canManage || idx === form.moves.length - 1"
                          @click="moveStep(idx, 1)"
                        >
                          ↓
                        </NButton>
                        <NButton size="tiny" quaternary type="error" :disabled="!canManage" @click="removeMove(idx)">
                          删除
                        </NButton>
                      </div>
                    </div>
                    <NInput
                      v-model:value="mv.template"
                      :disabled="!canManage"
                      type="textarea"
                      :autosize="{ minRows: 2, maxRows: 4 }"
                      placeholder="去实体化槽位骨架，使用 [变量/机制槽位] 替代原文专有名词…"
                    />
                  </div>
                  <NButton size="tiny" dashed :disabled="!canManage" @click="addMove">+ 添加语步 (Move)</NButton>
                </div>

                <div v-if="skeletonMode === 'json'" class="json-editor-box">
                  <NInput
                    v-model:value="skeletonJsonText"
                    :disabled="!canManage"
                    type="textarea"
                    :autosize="{ minRows: 8, maxRows: 16 }"
                    class="mono-textarea"
                    :placeholder="skeletonPlaceholder"
                  />
                  <div v-if="skeletonJsonError" class="json-err">{{ skeletonJsonError }}</div>
                </div>
              </div>

              <!-- Rhetorical Rules List -->
              <div class="rules-panel">
                <div class="panel-bar">
                  <span class="panel-title">3. 执行铁律列表 (rhetorical_rules · 推荐 3~5 条)</span>
                  <NButton size="tiny" quaternary type="primary" :disabled="!canManage" @click="addRule()">
                    + 新增铁律
                  </NButton>
                </div>
                <div class="rules-list">
                  <div v-for="(_, idx) in form.rhetorical_rules" :key="idx" class="rule-row">
                    <span class="rule-num">{{ idx + 1 }}</span>
                    <NInput
                      v-model:value="form.rhetorical_rules[idx]"
                      :disabled="!canManage"
                      placeholder="如：同一句内呈现正向作用与条件边界，严禁逐篇张三说李四说罗列…"
                      @keydown.enter.prevent="addRule(idx)"
                    />
                    <NButton size="tiny" quaternary type="error" :disabled="!canManage" @click="removeRule(idx)">
                      ×
                    </NButton>
                  </div>
                </div>
              </div>

              <!-- Bad vs Good Contrast -->
              <div class="contrast-panel">
                <div class="panel-title mb-2">4. 避免 vs 推荐节奏对照 (contrast · 已脱敏)</div>
                <div class="contrast-cols">
                  <div class="contrast-box bad">
                    <div class="contrast-tag bad">禁止这样写 (避免)</div>
                    <NInput
                      v-model:value="form.contrast_bad"
                      :disabled="!canManage"
                      type="textarea"
                      :autosize="{ minRows: 3, maxRows: 5 }"
                      placeholder="典型 AI 流水账或短标签起段反例…"
                    />
                  </div>
                  <div class="contrast-box good">
                    <div class="contrast-tag good">应当这样写 (推荐)</div>
                    <NInput
                      v-model:value="form.contrast_good"
                      :disabled="!canManage"
                      type="textarea"
                      :autosize="{ minRows: 3, maxRows: 5 }"
                      placeholder="脱敏后的紧凑连贯学术推进正例…"
                    />
                  </div>
                </div>
              </div>

              <!-- Forbidden Entities & Linked Slugs -->
              <div class="grid-2 mt-3">
                <NFormItem label="5. 禁用原范文实体词黑名单 (forbidden_entities · 防串味门禁)">
                  <div class="tag-field tag-field--forbidden">
                    <NDynamicTags v-model:value="form.forbidden_entities" :disabled="!canManage" size="small" />
                  </div>
                </NFormItem>
                <NFormItem label="关联互链素材 [[slug]] (linked_slugs)">
                  <div class="tag-field tag-field--links">
                    <NDynamicTags v-model:value="form.linked_slugs" :disabled="!canManage" size="small" />
                  </div>
                </NFormItem>
              </div>

              <!-- Compiled Standard Wiki Markdown Preview -->
              <div class="wiki-md-panel">
                <div class="panel-bar">
                  <span class="panel-title">6. 标准 Wiki Markdown 页 (`wiki_markdown`)</span>
                  <NSpace :size="6">
                    <NButton size="tiny" quaternary :disabled="!canManage" @click="handleRegenerateWikiMarkdown">
                      按三态字段同步生成
                    </NButton>
                    <NButton size="tiny" quaternary @click="copyWikiMarkdown">复制 Markdown</NButton>
                    <NButton
                      size="tiny"
                      :type="wikiPreviewTab === 'render' ? 'primary' : 'default'"
                      secondary
                      @click="wikiPreviewTab = wikiPreviewTab === 'edit' ? 'render' : 'edit'"
                    >
                      {{ wikiPreviewTab === 'edit' ? '只读预览' : '编辑源码' }}
                    </NButton>
                  </NSpace>
                </div>
                <NInput
                  v-if="wikiPreviewTab === 'edit'"
                  v-model:value="form.wiki_markdown"
                  :disabled="!canManage"
                  type="textarea"
                  :autosize="{ minRows: 7, maxRows: 14 }"
                  class="mono-textarea"
                  placeholder="点击「AI 编译 Wiki 骨架」或「按三态字段同步生成」产出标准 Markdown Wiki 页…"
                />
                <pre v-else class="wiki-pre">{{ form.wiki_markdown || generateStandardWikiMarkdown() }}</pre>
              </div>
            </NForm>
          </section>
        </div>
      </NSpin>

      <template #footer>
        <div class="drawer-footer">
          <div class="status-picker">
            <span class="text-xs opacity-70">当前状态：</span>
            <NSelect
              v-model:value="form.status"
              :disabled="!canManage"
              size="small"
              :options="MATERIAL_STATUS_OPTIONS"
              style="width: 130px"
            />
          </div>
          <NSpace :size="10">
            <NButton size="small" :disabled="saving || compiling" @click="visible = false">取消</NButton>
            <NButton size="small" secondary :loading="saving" :disabled="!canManage || compiling" @click="handleSave()">
              保存素材
            </NButton>
            <NButton
              size="small"
              type="primary"
              :loading="saving"
              :disabled="!canManage || compiling"
              @click="handleSave('published')"
            >
              保存并立即发布
            </NButton>
          </NSpace>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.outline-visual-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.outline-block {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--n-card-color, #ffffff);
  border: 1px solid var(--n-border-color, #e5e7eb);
}

.outline-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px dashed var(--n-border-color, #e5e7eb);
  flex-wrap: wrap;
}

.outline-block-badge {
  display: inline-block;
  padding: 1px 7px;
  margin-right: 6px;
  border-radius: 4px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--n-primary-color, #4f46e5);
  font-size: 11px;
  font-weight: 700;
}

.outline-block-badge.visual {
  background: rgba(14, 165, 233, 0.14);
  color: #0284c7;
}

.outline-block-title {
  font-size: 12.5px;
  font-weight: 700;
}

.chapters-stack,
.visuals-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chapter-card,
.visual-item-card {
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.045);
  border: 1px solid var(--n-border-color, #e5e7eb);
}

.visual-item-card.redline-warn {
  border-color: rgba(245, 158, 11, 0.7);
  background: rgba(254, 243, 199, 0.25);
}

.chapter-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.chapter-card-name {
  font-size: 12.5px;
  font-weight: 600;
}

.subsection-box {
  margin-top: 4px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--n-card-color, #ffffff);
  border: 1px dashed var(--n-border-color, #e5e7eb);
}

.subsection-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.subsection-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.subsection-row {
  display: grid;
  grid-template-columns: 32px minmax(0, 0.85fr) minmax(0, 1.15fr) auto;
  align-items: center;
  gap: 6px;
}

.sub-num {
  font-size: 11px;
  font-weight: 600;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.sub-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

@media (max-width: 720px) {
  .subsection-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.editor-split {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  gap: 20px;
  align-items: start;
}

.editor-col {
  padding: 16px 18px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: var(--n-card-color, #ffffff);
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.045);
}

.col-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1px solid #edf2f7;
  flex-wrap: wrap;
}

.col-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #0f172a;
  letter-spacing: -0.01em;
}

.col-desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: #64748b;
}

.compact-form :deep(.n-form-item) {
  margin-bottom: 12px;
}

.compact-form :deep(.n-form-item-label) {
  padding-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
  color: #334155;
}

.grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0 14px;
}

.grid-3 {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 110px;
  gap: 0 14px;
}

.taxonomy-box {
  padding: 14px 14px 6px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #dce4f0;
}

.taxonomy-grid {
  gap: 2px 14px;
}

.taxonomy-extra-row {
  padding-top: 8px;
  margin-top: 4px;
  border-top: 1px dashed #dce4f0;
}

.box-subtitle {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid #e6edf6;
  font-size: 12.5px;
  font-weight: 700;
  color: #312e81;
  flex-wrap: wrap;
}

.subtitle-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #4f46e5;
  flex-shrink: 0;
}

.subtitle-hint {
  font-size: 11.5px;
  font-weight: 400;
  color: #64748b;
}

/* Crisp contrast between multi-select input container and inner semantic tag pills */
.tax-select :deep(.n-base-selection) {
  border-radius: 8px;
  background-color: #ffffff;
  --n-border: 1px solid #cbd5e1;
  --n-border-hover: 1px solid #818cf8;
  --n-border-active: 1px solid #4f46e5;
  --n-border-focus: 1px solid #4f46e5;
}

.tax-select :deep(.n-base-selection-tags) {
  padding: 4px 26px 4px 7px;
  gap: 5px 6px;
  min-height: 34px;
}

.tax-select :deep(.n-base-selection-tag-wrapper) {
  padding: 0;
}

.tax-select :deep(.n-base-selection-tag-wrapper .n-tag) {
  height: auto;
  min-height: 22px;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  border-width: 1px;
  border-style: solid;
}

.tax-select :deep(.n-base-selection-tag-wrapper .n-tag .n-tag__border) {
  display: none;
}

.tax-select--discipline :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #eef2ff;
  border-color: #c7d2fe;
  color: #3730a3;
}

.tax-select--role :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #eff6ff;
  border-color: #bfdbfe;
  color: #1d4ed8;
}

.tax-select--regime :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #047857;
}

.tax-select--doc :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #fffbeb;
  border-color: #fde68a;
  color: #b45309;
}

.tax-select--level :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #f5f3ff;
  border-color: #ddd6fe;
  color: #6d28d9;
}

.tax-select--research :deep(.n-base-selection-tag-wrapper .n-tag) {
  background: #ecfeff;
  border-color: #a5f3fc;
  color: #0e7490;
}

/* Styled dynamic tag containers (distinct outer box vs colored inner chips) */
.tag-field {
  width: 100%;
  min-height: 38px;
  padding: 7px 9px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
}

.tag-field :deep(.n-tag) {
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  border-width: 1px;
  border-style: solid;
}

.tag-field :deep(.n-tag .n-tag__border) {
  display: none;
}

.tag-field--keywords :deep(.n-tag) {
  background: #f1f5f9;
  border-color: #cbd5e1;
  color: #334155;
}

.tag-field--forbidden {
  background: #fffafa;
  border-color: #fecaca;
}

.tag-field--forbidden :deep(.n-tag) {
  background: #fef2f2;
  border-color: #fca5a5;
  color: #b91c1c;
}

.tag-field--links {
  background: #fafaff;
  border-color: #ddd6fe;
}

.tag-field--links :deep(.n-tag) {
  background: #eef2ff;
  border-color: #c7d2fe;
  color: #4338ca;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
}

.raw-prose-textarea :deep(textarea) {
  font-size: 13.5px;
  line-height: 1.78;
  color: #1e293b;
  background: #fcfcfd;
}

.raw-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
}

.skeleton-panel,
.rules-panel,
.wiki-md-panel {
  padding: 12px 14px;
  margin-bottom: 14px;
  border-radius: 10px;
  border: 1px solid #dce4f0;
  background: #f8fafc;
}

.panel-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.panel-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #1e293b;
}

.moves-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty-moves {
  padding: 14px;
  font-size: 12px;
  color: #64748b;
  text-align: center;
}

.move-card {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--n-card-color, #ffffff);
  border: 1px solid #e2e8f0;
  border-left: 3px solid #6366f1;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.move-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.move-index {
  padding: 2px 8px;
  border-radius: 5px;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
}

.move-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 2px;
}

.rules-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rule-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 26px;
  align-items: center;
  gap: 8px;
}

.rule-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
}

.contrast-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.contrast-box {
  padding: 8px 10px;
  border-radius: 8px;
}

.contrast-box.bad {
  background: rgba(254, 226, 226, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.45);
}

.contrast-box.good {
  background: rgba(209, 250, 229, 0.35);
  border: 1px solid rgba(52, 211, 153, 0.45);
}

.contrast-tag {
  margin-bottom: 5px;
  font-size: 11px;
  font-weight: 700;
}

.contrast-tag.bad {
  color: #dc2626;
}

.contrast-tag.good {
  color: #059669;
}

.mono-textarea :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.json-err {
  margin-top: 4px;
  color: #dc2626;
  font-size: 12px;
}

.wiki-pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 290px;
  overflow: auto;
  border-radius: 6px;
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
}

.drawer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.status-picker {
  display: flex;
  align-items: center;
  gap: 8px;
}

@media (max-width: 1080px) {
  .editor-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
