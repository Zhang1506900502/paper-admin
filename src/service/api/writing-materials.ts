import { sanitizeDownloadBlob } from '@/utils/safe-url';
import { request } from '../request';

export type WritingMaterialAssetType =
  | 'outline_archetype'
  | 'section_blueprint'
  | 'prose_exemplar'
  | 'rhetorical_pattern';

export type WritingMaterialStatus = 'draft' | 'reviewing' | 'published' | 'disabled';

export type WritingMaterialCompileStatus = 'queued' | 'processing' | 'ready' | 'failed';

export type WritingMaterialQualityTier = 'S' | 'A' | 'B';

export type WritingMaterialInjectMode = 'skeleton_only' | 'skeleton_plus_micro_sample';

export type WritingMaterialEvidenceRegime =
  | 'with_fulltext'
  | 'abstract_only'
  | 'metadata_only'
  | 'empirical_data'
  | 'simulated_data'
  | 'pure_theoretical';

export interface TaxonomyOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  parent?: string;
}

export interface SectionRoleGroup {
  key: string;
  label: string;
  shortLabel: string;
  roles: TaxonomyOption[];
}

export interface WritingMaterialTaxonomy {
  asset_types: TaxonomyOption[];
  discipline_codes: TaxonomyOption[];
  sub_discipline_codes: TaxonomyOption[];
  section_roles: TaxonomyOption[];
  evidence_regimes: TaxonomyOption[];
  doc_types: TaxonomyOption[];
  academic_levels: TaxonomyOption[];
  research_types: TaxonomyOption[];
}

/** Built-in complete fallback dictionary for 4-tier ontology & 6-dimensional controlled vocabulary */
export const ASSET_TYPE_OPTIONS: TaxonomyOption[] = [
  {
    value: 'outline_archetype',
    label: 'L1 提纲原型',
    description: '章节职责序列、论证推进链、字数权重与方法匹配'
  },
  {
    value: 'section_blueprint',
    label: 'L2 章节语步蓝图',
    description: '单章多段推进规划（Move 1 → Move 2 → Move 3 → Move 4）'
  },
  {
    value: 'prose_exemplar',
    label: 'L3 段落优质片段',
    description: '150–600 字高分段落的三态抽象主力素材'
  },
  {
    value: 'rhetorical_pattern',
    label: 'L4 修辞微组件',
    description: '高频 AI 味重灾区的低模板化句法变体与转折收束'
  }
];

export const TOP_DISCIPLINE_OPTIONS: TaxonomyOption[] = [
  { value: '00', label: '00 通用学术' },
  { value: '01', label: '01 哲学' },
  { value: '02', label: '02 经济学' },
  { value: '03', label: '03 法学' },
  { value: '04', label: '04 教育学' },
  { value: '05', label: '05 文学' },
  { value: '06', label: '06 历史学' },
  { value: '07', label: '07 理学' },
  { value: '08', label: '08 工学' },
  { value: '09', label: '09 农学' },
  { value: '10', label: '10 医学' },
  { value: '12', label: '12 管理学' },
  { value: '13', label: '13 艺术学' }
];

export const SUB_DISCIPLINE_OPTIONS: TaxonomyOption[] = [
  { value: '0101', label: '0101 哲学', parent: '01' },
  { value: '0201', label: '0201 理论经济学', parent: '02' },
  { value: '0202', label: '0202 应用经济学', parent: '02' },
  { value: '0301', label: '0301 法学', parent: '03' },
  { value: '0302', label: '0302 政治学', parent: '03' },
  { value: '0303', label: '0303 社会学', parent: '03' },
  { value: '0305', label: '0305 马克思主义理论', parent: '03' },
  { value: '0401', label: '0401 教育学', parent: '04' },
  { value: '0402', label: '0402 心理学', parent: '04' },
  { value: '0403', label: '0403 体育学', parent: '04' },
  { value: '0501', label: '0501 中国语言文学', parent: '05' },
  { value: '0502', label: '0502 外国语言文学', parent: '05' },
  { value: '0503', label: '0503 新闻传播学', parent: '05' },
  { value: '0602', label: '0602 中国史', parent: '06' },
  { value: '0603', label: '0603 世界史', parent: '06' },
  { value: '0701', label: '0701 数学', parent: '07' },
  { value: '0702', label: '0702 物理学', parent: '07' },
  { value: '0703', label: '0703 化学', parent: '07' },
  { value: '0710', label: '0710 生物学', parent: '07' },
  { value: '0714', label: '0714 统计学', parent: '07' },
  { value: '0802', label: '0802 机械工程', parent: '08' },
  { value: '0808', label: '0808 电气工程', parent: '08' },
  { value: '0810', label: '0810 信息与通信工程', parent: '08' },
  { value: '0811', label: '0811 控制科学与工程', parent: '08' },
  { value: '0812', label: '0812 计算机科学与技术', parent: '08' },
  { value: '0814', label: '0814 土木工程', parent: '08' },
  { value: '0830', label: '0830 环境科学与工程', parent: '08' },
  { value: '0835', label: '0835 软件工程', parent: '08' },
  { value: '0901', label: '0901 作物学', parent: '09' },
  { value: '0902', label: '0902 园艺学', parent: '09' },
  { value: '1001', label: '1001 基础医学', parent: '10' },
  { value: '1002', label: '1002 临床医学', parent: '10' },
  { value: '1004', label: '1004 公共卫生与预防医学', parent: '10' },
  { value: '1007', label: '1007 药学', parent: '10' },
  { value: '1011', label: '1011 护理学', parent: '10' },
  { value: '1201', label: '1201 管理科学与工程', parent: '12' },
  { value: '1202', label: '1202 工商管理', parent: '12' },
  { value: '1204', label: '1204 公共管理', parent: '12' },
  { value: '1205', label: '1205 图书情报与档案管理', parent: '12' },
  { value: '1305', label: '1305 设计学', parent: '13' }
];

export const ALL_DISCIPLINE_OPTIONS: TaxonomyOption[] = [...TOP_DISCIPLINE_OPTIONS, ...SUB_DISCIPLINE_OPTIONS];

export const SECTION_ROLE_GROUPS: SectionRoleGroup[] = [
  {
    key: 'introduction',
    label: '绪论导引',
    shortLabel: '绪论',
    roles: [
      {
        value: 'introduction.background',
        label: '研究背景与问题提出',
        description: '现实背景、痛点切入与问题聚焦',
        group: 'introduction'
      },
      {
        value: 'introduction.significance',
        label: '研究意义与价值',
        description: '理论边际贡献与实践应用价值',
        group: 'introduction'
      },
      {
        value: 'introduction.method_roadmap',
        label: '研究思路与技术路线',
        description: '章节安排、方法组合与逻辑主线',
        group: 'introduction'
      }
    ]
  },
  {
    key: 'literature_review',
    label: '文献综述',
    shortLabel: '综述',
    roles: [
      {
        value: 'literature_review.domestic_foreign',
        label: '国内外研究现状梳理',
        description: '境内外演进脉络与阶段性共识',
        group: 'literature_review'
      },
      {
        value: 'literature_review.thematic_synthesis',
        label: '主题聚类与机制评述',
        description: '按机制/视角双线归纳与交叉对话',
        group: 'literature_review'
      },
      {
        value: 'literature_review.gap_critique',
        label: '研究缺口与批判述评',
        description: '方法/情境局限批判并导出本文切口',
        group: 'literature_review'
      },
      {
        value: 'literature_review.metadata_cautious',
        label: '弱证据/题录审慎综述',
        description: '仅凭标题期刊年份时的保守学术表述',
        group: 'literature_review'
      }
    ]
  },
  {
    key: 'theory',
    label: '理论机理',
    shortLabel: '理论',
    roles: [
      { value: 'theory.concept', label: '核心概念界定', description: '内涵外延辨析与本文操作化定义', group: 'theory' },
      {
        value: 'theory.framework_mechanism',
        label: '理论基础与作用机理',
        description: '理论适配推导、传导路径与研究假设',
        group: 'theory'
      }
    ]
  },
  {
    key: 'methods',
    label: '研究方法',
    shortLabel: '方法',
    roles: [
      {
        value: 'methods.research_design',
        label: '研究设计与变量模型',
        description: '样本选取、变量测度与计量/实验设定',
        group: 'methods'
      },
      {
        value: 'methods.system_architecture',
        label: '系统架构与工程实现',
        description: '模块分层、算法流程、接口与关键实现',
        group: 'methods'
      }
    ]
  },
  {
    key: 'results',
    label: '结果分析',
    shortLabel: '结果',
    roles: [
      {
        value: 'results.empirical_baseline',
        label: '基准实证与统计结果',
        description: '描述统计、主回归/实验对比与显著性解读',
        group: 'results'
      },
      {
        value: 'results.robustness_heterogeneity',
        label: '稳健性与异质性检验',
        description: '内生性处理、替换测度与分组差异机制',
        group: 'results'
      },
      {
        value: 'results.case_problem_cause',
        label: '案例现状、问题与成因',
        description: '案例事实刻画、症结提炼与深层成因剖析',
        group: 'results'
      }
    ]
  },
  {
    key: 'discussion',
    label: '讨论局限',
    shortLabel: '讨论',
    roles: [
      {
        value: 'discussion.interpret_compare',
        label: '结果阐释与文献对话',
        description: '核心发现机制解释及与既有文献异同对比',
        group: 'discussion'
      },
      {
        value: 'discussion.limitation',
        label: '研究局限与未来展望',
        description: '样本/方法边界坦诚交代与后续深化方向',
        group: 'discussion'
      }
    ]
  },
  {
    key: 'closing',
    label: '对策结论',
    shortLabel: '结对',
    roles: [
      {
        value: 'recommendations.countermeasure',
        label: '针对性对策与优化建议',
        description: '紧扣前文成因的主体、工具与落地条件建议',
        group: 'closing'
      },
      {
        value: 'conclusion.summary',
        label: '全文核心结论凝练',
        description: '回应核心研究问题的精炼闭环总结',
        group: 'closing'
      }
    ]
  },
  {
    key: 'report',
    label: '报告文书',
    shortLabel: '报告',
    roles: [
      {
        value: 'report.practical_reflection',
        label: '实践复盘与心得体会',
        description: '岗位经历、具体收获、不足反思与改进闭环',
        group: 'report'
      },
      {
        value: 'report.formal_taskbook',
        label: '任务书与规范文书体裁',
        description: '任务要求、进度节点与正式公文契约语体',
        group: 'report'
      }
    ]
  }
];

export const SECTION_ROLE_OPTIONS: TaxonomyOption[] = SECTION_ROLE_GROUPS.flatMap(group => group.roles);

export const EVIDENCE_REGIME_OPTIONS: TaxonomyOption[] = [
  { value: 'with_fulltext', label: '有全文摘录 (with_fulltext)', description: '具备文献全文或深度摘录证据' },
  { value: 'abstract_only', label: '有完整摘要 (abstract_only)', description: '具备完整研究摘要，可归纳方法与结论' },
  {
    value: 'metadata_only',
    label: '仅有题录 (metadata_only)',
    description: '仅有题目/作者/来源，严禁编造具体数值发现'
  },
  { value: 'empirical_data', label: '真实统计数据 (empirical_data)', description: '具备经校验的真实样本或实验统计表' },
  {
    value: 'simulated_data',
    label: '模拟数据演示 (simulated_data)',
    description: '明确标注用于方法验证的模拟/算例数据'
  },
  {
    value: 'pure_theoretical',
    label: '纯理论/定性 (pure_theoretical)',
    description: '无实测数值，聚焦法理、文本、机理或定性剖析'
  }
];

export const DOC_TYPE_OPTIONS: TaxonomyOption[] = [
  { value: 'thesis', label: '毕业论文' },
  { value: 'journal', label: '期刊论文' },
  { value: 'professional-title-paper', label: '职称论文' },
  { value: 'proposal', label: '开题报告' },
  { value: 'midterm-report', label: '中期检查报告' },
  { value: 'research-proposal', label: '课题申报书' },
  { value: 'closing-report', label: '结题报告' },
  { value: 'feasibility-report', label: '可行性研究报告' },
  { value: 'literature-review', label: '文献综述' },
  { value: 'course-paper', label: '课程论文' },
  { value: 'lab-report', label: '实验报告' },
  { value: 'survey-report', label: '调研报告' },
  { value: 'practice-report', label: '实践报告' },
  { value: 'internship-report', label: '实习报告' },
  { value: 'book-report', label: '读书报告' },
  { value: 'task-book', label: '任务书' },
  { value: 'business-plan', label: '商业计划书' },
  { value: 'career-plan', label: '职业规划书' },
  { value: 'lesson-plan', label: '教学设计' },
  { value: 'work-summary', label: '工作总结' },
  { value: 'reflection', label: '心得体会' },
  { value: 'party-application', label: '入党文书' },
  { value: 'thought-report', label: '思想汇报' },
  { value: 'acknowledgement', label: '论文致谢' },
  { value: 'speech', label: '演讲稿' },
  { value: 'smart-document', label: '智能文档' },
  { value: 'chat-edit', label: '对话改写/仿写' }
];

export const ACADEMIC_LEVEL_OPTIONS: TaxonomyOption[] = [
  { value: 'junior', label: '专科' },
  { value: 'bachelor', label: '本科' },
  { value: 'bachelor-elite', label: '本科拔尖' },
  { value: 'master', label: '硕士' },
  { value: 'phd', label: '博士' },
  { value: 'journal-core', label: '核心期刊' },
  { value: 'journal-sci', label: 'SCI / SSCI' }
];

export const RESEARCH_TYPE_OPTIONS: TaxonomyOption[] = [
  { value: 'cross-sectional', label: '横断面调查' },
  { value: 'observational-longitudinal', label: '纵向观察' },
  { value: 'intervention', label: '干预与实验' },
  { value: 'qualitative', label: '质性研究' },
  { value: 'case-study', label: '案例研究' },
  { value: 'problem-solution', label: '问题与对策' },
  { value: 'narrative-review', label: '叙述性综述' },
  { value: 'systematic-review', label: '系统综述' },
  { value: 'system-development', label: '系统开发' },
  { value: 'algorithm-model', label: '算法与模型' },
  { value: 'theoretical-textual', label: '理论与文本分析' },
  { value: 'legal-normative', label: '法律规范研究' },
  { value: 'design-practice', label: '设计实践' },
  { value: 'mixed-methods', label: '混合方法' },
  { value: 'generic', label: '未明确 / 通用' }
];

export const MATERIAL_STATUS_OPTIONS: Array<{
  value: WritingMaterialStatus;
  label: string;
  tagType: 'default' | 'info' | 'success' | 'warning';
}> = [
  { value: 'draft', label: '草稿', tagType: 'default' },
  { value: 'reviewing', label: '待审', tagType: 'warning' },
  { value: 'published', label: '已发布', tagType: 'success' },
  { value: 'disabled', label: '已停用', tagType: 'info' }
];

export const COMPILE_STATUS_OPTIONS: Array<{
  value: WritingMaterialCompileStatus;
  label: string;
  tagType: 'default' | 'info' | 'success' | 'warning' | 'error';
}> = [
  { value: 'queued', label: '待编译', tagType: 'default' },
  { value: 'processing', label: '编译中', tagType: 'info' },
  { value: 'ready', label: '已就绪', tagType: 'success' },
  { value: 'failed', label: '编译失败', tagType: 'error' }
];

export const QUALITY_TIER_OPTIONS: Array<{
  value: WritingMaterialQualityTier;
  label: string;
  defaultScore: number;
  tagType: 'success' | 'info' | 'default';
}> = [
  { value: 'S', label: 'S 典范级', defaultScore: 95, tagType: 'success' },
  { value: 'A', label: 'A 优质级', defaultScore: 85, tagType: 'info' },
  { value: 'B', label: 'B 可用级', defaultScore: 75, tagType: 'default' }
];

export const INJECT_MODE_OPTIONS: Array<{ value: WritingMaterialInjectMode; label: string; desc: string }> = [
  {
    value: 'skeleton_only',
    label: '仅注入去实体化骨架 + 正反节奏对照（默认安全）',
    desc: '提纲、文献综述、实证与讨论默认模式，彻底阻断原范文连续查重与事实串味'
  },
  {
    value: 'skeleton_plus_micro_sample',
    label: '骨架 + ≤200 字异领域微样本（仅感性/散文语域）',
    desc: '仅适用于心得体会、实践感悟等非实证散文体裁，生成后仍受 10-gram 防火墙约束'
  }
];

export const DEFAULT_TAXONOMY: WritingMaterialTaxonomy = {
  asset_types: ASSET_TYPE_OPTIONS,
  discipline_codes: TOP_DISCIPLINE_OPTIONS,
  sub_discipline_codes: SUB_DISCIPLINE_OPTIONS,
  section_roles: SECTION_ROLE_OPTIONS,
  evidence_regimes: EVIDENCE_REGIME_OPTIONS,
  doc_types: DOC_TYPE_OPTIONS,
  academic_levels: ACADEMIC_LEVEL_OPTIONS,
  research_types: RESEARCH_TYPE_OPTIONS
};

/** Three-state Wiki Representation interfaces */
export interface StructuralMoveItem {
  move: string;
  label?: string;
  template: string;
  slots?: string[];
  note?: string;
}

export interface StructuralOutlineChapter {
  title: string;
  role?: string;
  desc?: string;
  weight?: number;
  children?: Array<{
    title: string;
    desc?: string;
    section_role?: string;
  }>;
}

export interface WritingMaterialSkeleton {
  moves?: StructuralMoveItem[];
  chapters?: StructuralOutlineChapter[];
  recommended_visuals?: unknown[];
  summary?: string;
  micro_sample?: string;
  [key: string]: unknown;
}

export interface DisciplineVisualRule {
  cluster: string;
  clusterLabel: string;
  aiImagePolicy: string;
  maxAiImages: number;
  exception?: { title: string; maxAiImages: number };
  structuralExamples: { type: string; scenario: string }[];
  primaryDataChartTypes: string[];
  recommendedTables: string[];
  forbiddenRules: string[];
}

export interface WritingMaterialContrast {
  bad: string;
  good: string;
}

export interface WritingMaterialStyleFingerprint {
  avg_sentence_len?: number;
  length_cv?: number;
  aigc_risk_score?: number;
  issues?: string[];
  [key: string]: unknown;
}

export interface WritingMaterialItem {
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
  structural_skeleton: WritingMaterialSkeleton;
  rhetorical_rules: string[];
  contrast: WritingMaterialContrast;
  style_fingerprint: WritingMaterialStyleFingerprint;
  forbidden_entities: string[];
  shingle_hashes?: string[];
  linked_slugs: string[];
  inject_mode: WritingMaterialInjectMode;
  quality_tier: WritingMaterialQualityTier;
  quality_score: number;
  source_origin: string;
  source_ref: string;
  parent_group_id?: string | null;
  status: WritingMaterialStatus;
  compile_status: WritingMaterialCompileStatus;
  compile_error: string;
  compile_model: string;
  hit_count: number;
  gate_pass_count: number;
  gate_block_count: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface WritingMaterialListParams {
  page?: number;
  page_size?: number;
  asset_type?: string;
  discipline_code?: string;
  section_role?: string;
  evidence_regime?: string;
  status?: string;
  quality_tier?: string;
  compile_status?: string;
  keyword?: string;
}

export interface WritingMaterialListResponse {
  items: WritingMaterialItem[];
  total: number;
  page?: number;
  page_size?: number;
}

export interface WritingMaterialCoverageCell {
  discipline_code: string;
  section_role: string;
  count: number;
  published_count?: number;
}

export interface WritingMaterialCoverageSummary {
  published_archetypes: number;
  archetypes_with_visuals: number;
  total_count: number;
  published_count: number;
  pending_or_failed_compile_count: number;
  blind_spot_count: number;
  high_block_alert_count: number;
}

export interface WritingMaterialCoverageResponse {
  summary?: Partial<WritingMaterialCoverageSummary> & Record<string, number | undefined>;
  total_count?: number;
  published_count?: number;
  pending_compile_count?: number;
  failed_compile_count?: number;
  pending_or_failed_compile_count?: number;
  blind_spot_count?: number;
  high_block_alert_count?: number;
  matrix?: Record<string, Record<string, number>>;
  cells?: WritingMaterialCoverageCell[];
  rows?: Array<{
    discipline_code: string;
    discipline_name?: string;
    counts?: Record<string, number>;
    roles?: Record<string, number>;
  }>;
}

export interface WritingMaterialUpsertPayload {
  slug?: string;
  asset_type: WritingMaterialAssetType;
  title: string;
  doc_types: string[];
  discipline_codes: string[];
  academic_levels: string[];
  research_types: string[];
  section_roles: string[];
  rhetorical_moves?: string[];
  evidence_regimes: string[];
  keywords: string[];
  applies_when: string;
  raw_text: string;
  wiki_markdown?: string;
  structural_skeleton?: WritingMaterialSkeleton;
  rhetorical_rules?: string[];
  contrast?: WritingMaterialContrast;
  style_fingerprint?: WritingMaterialStyleFingerprint;
  forbidden_entities?: string[];
  linked_slugs?: string[];
  inject_mode: WritingMaterialInjectMode;
  quality_tier: WritingMaterialQualityTier;
  quality_score: number;
  source_origin?: string;
  source_ref?: string;
  parent_group_id?: string | null;
  status: WritingMaterialStatus;
  auto_compile?: boolean;
}

export interface WritingMaterialBatchCreatePayload {
  items: WritingMaterialUpsertPayload[];
  parent_group_id?: string;
  source_ref?: string;
  auto_compile?: boolean;
}

export interface WritingMaterialBatchCreateResponse {
  created_count?: number;
  ids?: string[];
  items?: WritingMaterialItem[];
  queued_compile_count?: number;
}

export interface WritingMaterialCompilePreviewPayload {
  id?: string;
  slug?: string;
  title?: string;
  asset_type: WritingMaterialAssetType;
  discipline_codes?: string[];
  section_roles?: string[];
  evidence_regimes?: string[];
  doc_types?: string[];
  academic_levels?: string[];
  research_types?: string[];
  raw_text: string;
  inject_mode?: WritingMaterialInjectMode;
  quality_tier?: WritingMaterialQualityTier;
}

export interface WritingMaterialCompileResult {
  slug?: string;
  title?: string;
  applies_when?: string;
  wiki_markdown?: string;
  structural_skeleton?: WritingMaterialSkeleton;
  rhetorical_moves?: string[];
  rhetorical_rules?: string[];
  contrast?: WritingMaterialContrast;
  style_fingerprint?: WritingMaterialStyleFingerprint;
  forbidden_entities?: string[];
  linked_slugs?: string[];
  aigc_risk_score?: number;
  compile_status?: WritingMaterialCompileStatus;
  compile_model?: string;
  compile_error?: string;
  asset?: Partial<WritingMaterialItem>;
}

export interface WritingMaterialBatchStatusPayload {
  ids: string[];
  status?: WritingMaterialStatus;
  action?: 'publish' | 'disable' | 'draft' | 'reviewing' | 'recompile';
  recompile?: boolean;
}

export interface BenchmarkPaperDecomposeJsonPayload {
  title?: string;
  text: string;
  discipline_code: string;
  academic_level: string;
  doc_type?: string;
  research_type?: string;
  source_ref?: string;
}

export interface DecomposedMaterialDraft {
  temp_id?: string;
  slug?: string;
  asset_type: WritingMaterialAssetType;
  title: string;
  section_heading?: string;
  raw_text: string;
  applies_when?: string;
  section_roles: string[];
  discipline_codes: string[];
  academic_levels: string[];
  doc_types: string[];
  research_types: string[];
  evidence_regimes: string[];
  quality_tier: WritingMaterialQualityTier;
  quality_score?: number;
  aigc_risk_score?: number;
  structural_skeleton?: WritingMaterialSkeleton;
  rhetorical_rules?: string[];
  contrast?: WritingMaterialContrast;
  forbidden_entities?: string[];
  keywords?: string[];
  recommended?: boolean;
}

export interface BenchmarkPaperDecomposeResponse {
  paper_title?: string;
  parent_group_id?: string;
  outline_archetype?: DecomposedMaterialDraft | null;
  paragraph_drafts?: DecomposedMaterialDraft[];
  candidates?: DecomposedMaterialDraft[];
  items?: DecomposedMaterialDraft[];
}

export interface MigrateLegacyWritingMaterialsPayload {
  dry_run?: boolean;
  include_writing_styles?: boolean;
  include_outline_references?: boolean;
  overwrite?: boolean;
  auto_compile?: boolean;
}

export interface MigrateLegacyWritingMaterialsResponse {
  migrated_styles_count?: number;
  migrated_outlines_count?: number;
  migrated_count?: number;
  skipped_count?: number;
  queued_compile_count?: number;
  message?: string;
}

export interface ImportWritingWikiResponse {
  imported_count?: number;
  updated_count?: number;
  skipped_count?: number;
  errors?: string[];
  message?: string;
}

export interface WritingWikiPlaygroundPayload {
  title: string;
  major?: string;
  discipline_code: string;
  doc_type: string;
  academic_level: string;
  research_type?: string;
  section_title: string;
  section_role: string;
  evidence_regime: WritingMaterialEvidenceRegime;
  asset_type?: WritingMaterialAssetType;
  evidence_clues: string;
  forced_slug?: string;
}

export interface PlaygroundCandidateItem {
  slug: string;
  title: string;
  quality_tier?: WritingMaterialQualityTier;
  tier?: WritingMaterialQualityTier;
  quality_score?: number;
  asset_type?: WritingMaterialAssetType;
  discipline_codes?: string[];
  section_roles?: string[];
  rhetorical_moves?: string[];
  applies_when: string;
  matched_stage?: string;
  selected?: boolean;
  selection_reason?: string;
}

export interface PlaygroundPlagiarismGate {
  passed: boolean;
  max_contiguous_chars?: number;
  max_10gram_overlap?: number;
  jaccard_5gram?: number;
  conflict_snippets?: string[];
  issues?: string[];
}

export interface PlaygroundEntityLeakGate {
  passed: boolean;
  leaked_entities?: string[];
  effective_forbidden?: string[];
  checked_count?: number;
  issues?: string[];
}

export interface PlaygroundStyleAigcGate {
  passed: boolean;
  aigc_risk_score?: number;
  citation_preserved?: boolean;
  has_label_lead?: boolean;
  has_duplicate_citation?: boolean;
  duplicate_citations?: string[];
  issues?: string[];
}

export interface PlaygroundCitationMappingItem {
  output_index: number;
  source_index: number;
}

export interface WritingWikiPlaygroundResponse {
  candidates?: PlaygroundCandidateItem[];
  wiki_index_markdown?: string;
  selected_slug?: string;
  selected_slugs?: string[];
  selection_reason?: string;
  blueprint_prompt?: string;
  isolated_prompt?: string;
  sample_text?: string;
  generated_text?: string;
  citation_mapping?: PlaygroundCitationMappingItem[];
  citations_reordered?: boolean;
  guard_passed?: boolean;
  gates?: {
    passed?: boolean;
    plagiarism?: PlaygroundPlagiarismGate;
    ngram?: PlaygroundPlagiarismGate;
    entity_leak?: PlaygroundEntityLeakGate;
    forbidden_entities?: PlaygroundEntityLeakGate;
    aigc_style?: PlaygroundStyleAigcGate;
    evidence_aigc?: PlaygroundStyleAigcGate;
  };
  latency_ms?: number;
}

const BASE_URL = '/api/admin/v1/writing-materials';

/** Label lookup helpers */
export function getOptionLabel(options: TaxonomyOption[], value?: string): string {
  if (!value) return '-';
  return options.find(opt => opt.value === value)?.label || value;
}

export function getGateBlockRate(item: Pick<WritingMaterialItem, 'gate_pass_count' | 'gate_block_count'>): number {
  const pass = Number(item.gate_pass_count || 0);
  const block = Number(item.gate_block_count || 0);
  const total = pass + block;
  if (total <= 0) return 0;
  return block / total;
}

export function isHighBlockRate(item: Pick<WritingMaterialItem, 'gate_pass_count' | 'gate_block_count'>): boolean {
  const pass = Number(item.gate_pass_count || 0);
  const block = Number(item.gate_block_count || 0);
  return pass + block > 0 && getGateBlockRate(item) > 0.25;
}

/** Normalize material item to prevent null/undefined crashes */
export function normalizeWritingMaterial(raw: Partial<WritingMaterialItem>): WritingMaterialItem {
  const contrastRaw = raw.contrast && typeof raw.contrast === 'object' ? raw.contrast : { bad: '', good: '' };
  const rulesRaw = Array.isArray(raw.rhetorical_rules)
    ? raw.rhetorical_rules.map(rule =>
        typeof rule === 'string' ? rule : String((rule as Record<string, unknown>)?.rule ?? '')
      )
    : [];
  return {
    id: String(raw.id ?? ''),
    slug: String(raw.slug ?? ''),
    asset_type: (raw.asset_type as WritingMaterialAssetType) || 'prose_exemplar',
    title: String(raw.title ?? ''),
    doc_types: Array.isArray(raw.doc_types) ? raw.doc_types : [],
    discipline_codes:
      Array.isArray(raw.discipline_codes) && raw.discipline_codes.length ? raw.discipline_codes : ['00'],
    academic_levels: Array.isArray(raw.academic_levels) ? raw.academic_levels : [],
    research_types: Array.isArray(raw.research_types) ? raw.research_types : [],
    section_roles: Array.isArray(raw.section_roles) ? raw.section_roles : [],
    rhetorical_moves: Array.isArray(raw.rhetorical_moves) ? raw.rhetorical_moves : [],
    evidence_regimes: Array.isArray(raw.evidence_regimes) ? raw.evidence_regimes : [],
    keywords: Array.isArray(raw.keywords) ? raw.keywords : [],
    applies_when: String(raw.applies_when ?? ''),
    raw_text: String(raw.raw_text ?? ''),
    wiki_markdown: String(raw.wiki_markdown ?? ''),
    structural_skeleton:
      raw.structural_skeleton && typeof raw.structural_skeleton === 'object' ? raw.structural_skeleton : {},
    rhetorical_rules: rulesRaw.filter(Boolean),
    contrast: {
      bad: String(contrastRaw.bad ?? ''),
      good: String(contrastRaw.good ?? '')
    },
    style_fingerprint: raw.style_fingerprint && typeof raw.style_fingerprint === 'object' ? raw.style_fingerprint : {},
    forbidden_entities: Array.isArray(raw.forbidden_entities) ? raw.forbidden_entities : [],
    shingle_hashes: Array.isArray(raw.shingle_hashes) ? raw.shingle_hashes : [],
    linked_slugs: Array.isArray(raw.linked_slugs) ? raw.linked_slugs : [],
    inject_mode: (raw.inject_mode as WritingMaterialInjectMode) || 'skeleton_only',
    quality_tier: (raw.quality_tier as WritingMaterialQualityTier) || 'A',
    quality_score: Number.isFinite(Number(raw.quality_score)) ? Number(raw.quality_score) : 85,
    source_origin: String(raw.source_origin || 'editorial-curated'),
    source_ref: String(raw.source_ref ?? ''),
    parent_group_id: raw.parent_group_id ?? null,
    status: (raw.status as WritingMaterialStatus) || 'draft',
    compile_status: (raw.compile_status as WritingMaterialCompileStatus) || 'queued',
    compile_error: String(raw.compile_error ?? ''),
    compile_model: String(raw.compile_model ?? ''),
    hit_count: Number(raw.hit_count ?? 0),
    gate_pass_count: Number(raw.gate_pass_count ?? 0),
    gate_block_count: Number(raw.gate_block_count ?? 0),
    version: Number(raw.version ?? 1),
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? '')
  };
}

/** 1. Paginated multi-dimensional query */
export function fetchWritingMaterials(params: WritingMaterialListParams) {
  const query: Record<string, string | number> = {};
  if (params.page) query.page = params.page;
  if (params.page_size) query.page_size = params.page_size;
  if (params.asset_type) query.asset_type = params.asset_type;
  if (params.discipline_code) query.discipline_code = params.discipline_code;
  if (params.section_role) query.section_role = params.section_role;
  if (params.evidence_regime) query.evidence_regime = params.evidence_regime;
  if (params.status) query.status = params.status;
  if (params.quality_tier) query.quality_tier = params.quality_tier;
  if (params.compile_status) query.compile_status = params.compile_status;
  if (params.keyword?.trim()) query.keyword = params.keyword.trim();

  return request<WritingMaterialListResponse>({
    url: BASE_URL,
    params: query
  });
}

/** 2. Fetch controlled 6-dimensional taxonomy dictionary */
export function fetchWritingMaterialTaxonomy() {
  return request<Partial<WritingMaterialTaxonomy>>({
    url: `${BASE_URL}/taxonomy`
  });
}

/** 3. Fetch discipline x section_role coverage matrix & top summary */
export function fetchWritingMaterialCoverage() {
  return request<WritingMaterialCoverageResponse>({
    url: `${BASE_URL}/coverage`
  });
}

export function fetchVisualPlaybooks() {
  return request<DisciplineVisualRule[]>({ url: `${BASE_URL}/visual-playbooks` });
}

/** 4. Fetch single material full detail */
export function fetchWritingMaterialDetail(id: string) {
  return request<WritingMaterialItem>({
    url: `${BASE_URL}/${encodeURIComponent(id)}`
  });
}

/** 5. Create single material */
export function createWritingMaterial(payload: WritingMaterialUpsertPayload) {
  return request<WritingMaterialItem>({
    url: BASE_URL,
    method: 'post',
    data: payload
  });
}

/** 6. Batch create materials (e.g. from benchmark paper decomposition) */
export function batchCreateWritingMaterials(payload: WritingMaterialBatchCreatePayload) {
  return request<WritingMaterialBatchCreateResponse>({
    url: `${BASE_URL}/batch-create`,
    method: 'post',
    data: payload,
    timeout: 60000
  });
}

/** 7. Update single material */
export function updateWritingMaterial(id: string, payload: WritingMaterialUpsertPayload) {
  return request<WritingMaterialItem>({
    url: `${BASE_URL}/${encodeURIComponent(id)}`,
    method: 'put',
    data: payload
  });
}

/** 8. Delete single material */
export function deleteWritingMaterial(id: string) {
  return request<{ id?: string; deleted?: boolean } | null>({
    url: `${BASE_URL}/${encodeURIComponent(id)}`,
    method: 'delete'
  });
}

/** 9. Trigger compile for existing saved material */
export function compileWritingMaterial(id: string) {
  return request<WritingMaterialCompileResult>({
    url: `${BASE_URL}/${encodeURIComponent(id)}/compile`,
    method: 'post',
    timeout: 90000
  });
}

/** 10. Real-time compile preview before saving */
export function previewCompileWritingMaterial(payload: WritingMaterialCompilePreviewPayload) {
  return request<WritingMaterialCompileResult>({
    url: `${BASE_URL}/compile-preview`,
    method: 'post',
    data: payload,
    timeout: 90000
  });
}

/** 11. Batch update status / trigger batch recompile */
export function batchUpdateWritingMaterialStatus(payload: WritingMaterialBatchStatusPayload) {
  return request<{ updated_count?: number; queued_count?: number } | null>({
    url: `${BASE_URL}/batch-status`,
    method: 'post',
    data: payload
  });
}

/** 12. Decompose full benchmark paper (supports FormData DOCX/PDF/MD/TXT or JSON text) */
export function decomposeBenchmarkPaper(formDataOrJson: FormData | BenchmarkPaperDecomposeJsonPayload) {
  const isFormData = typeof FormData !== 'undefined' && formDataOrJson instanceof FormData;
  return request<BenchmarkPaperDecomposeResponse>({
    url: `${BASE_URL}/decompose-paper`,
    method: 'post',
    data: formDataOrJson,
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    timeout: 120000
  });
}

/** 13. Cold-start migration from legacy writing-styles & reference_outlines */
export function migrateLegacyWritingMaterials(
  payload: MigrateLegacyWritingMaterialsPayload = {
    include_writing_styles: true,
    include_outline_references: true,
    auto_compile: true
  }
) {
  return request<MigrateLegacyWritingMaterialsResponse>({
    url: `${BASE_URL}/migrate-legacy`,
    method: 'post',
    data: payload,
    timeout: 120000
  });
}

/** 14. Export Writing Wiki bundle (.zip) and trigger browser download */
export async function exportWritingWikiZip(filename = 'writing-wiki.zip', autoDownload = true) {
  const result = await request<Blob, 'blob'>({
    url: `${BASE_URL}/export-wiki`,
    responseType: 'blob',
    timeout: 120000
  });

  if (!result.error && result.data instanceof Blob) {
    if (result.data.type.includes('application/json')) {
      try {
        const errBody = JSON.parse(await result.data.text()) as { msg?: string };
        throw new Error(errBody.msg || '导出 Wiki 包失败');
      } catch (err) {
        return {
          data: null,
          error: err instanceof Error ? err : new Error('导出 Wiki 包失败'),
          response: result.response
        };
      }
    }

    if (autoDownload && typeof document !== 'undefined') {
      const safeBlob = sanitizeDownloadBlob(result.data);
      const blobUrl = URL.createObjectURL(safeBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    }
  }

  return result;
}

/** 15. Import Writing Wiki bundle (.zip) */
export function importWritingWikiZip(file: File | FormData) {
  let data: FormData;
  if (file instanceof FormData) {
    data = file;
  } else {
    data = new FormData();
    data.append('file', file);
  }
  return request<ImportWritingWikiResponse>({
    url: `${BASE_URL}/import-wiki`,
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000
  });
}

/** 16. Run Wiki Semantic Routing & Imitation Firewall Playground */
export function runWritingWikiPlayground(payload: WritingWikiPlaygroundPayload) {
  return request<WritingWikiPlaygroundResponse>({
    url: `${BASE_URL}/playground`,
    method: 'post',
    data: payload,
    timeout: 120000
  });
}
