<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  SECTION_ROLE_GROUPS,
  SECTION_ROLE_OPTIONS,
  TOP_DISCIPLINE_OPTIONS,
  type TaxonomyOption,
  type WritingMaterialCoverageResponse
} from '@/service/api/writing-materials';

defineOptions({ name: 'CoverageHeatmap' });

interface Props {
  coverage: WritingMaterialCoverageResponse | null;
  loading?: boolean;
  canManage?: boolean;
  selectedDiscipline?: string;
  selectedRole?: string;
  disciplineOptions?: TaxonomyOption[];
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  canManage: false,
  selectedDiscipline: '',
  selectedRole: '',
  disciplineOptions: () => TOP_DISCIPLINE_OPTIONS
});

const emit = defineEmits<{
  (e: 'selectCell', payload: { disciplineCode: string; sectionRole: string }): void;
  (e: 'clearCell'): void;
  (e: 'quickCreate', payload: { disciplineCode: string; sectionRole: string }): void;
  (e: 'quickFilter', payload: { status?: string; compile_status?: string }): void;
}>();

const expanded = ref(true);

const disciplines = computed<TaxonomyOption[]>(() => {
  const base = props.disciplineOptions?.length ? props.disciplineOptions : TOP_DISCIPLINE_OPTIONS;
  const topOnly = base.filter(item => item.value.length === 2);
  return topOnly.length ? topOnly : TOP_DISCIPLINE_OPTIONS;
});

/** Build normalized matrix[disciplineCode][sectionRole] = count from flexible backend formats */
const matrixMap = computed<Record<string, Record<string, number>>>(() => {
  const result: Record<string, Record<string, number>> = {};
  for (const disc of disciplines.value) {
    result[disc.value] = {};
    for (const role of SECTION_ROLE_OPTIONS) {
      result[disc.value][role.value] = 0;
    }
  }

  const cov = props.coverage;
  if (!cov) return result;

  if (cov.matrix && typeof cov.matrix === 'object') {
    for (const [discCode, roleMap] of Object.entries(cov.matrix)) {
      if (!result[discCode]) result[discCode] = {};
      if (roleMap && typeof roleMap === 'object') {
        for (const [roleKey, count] of Object.entries(roleMap)) {
          result[discCode][roleKey] = Number(count || 0);
        }
      }
    }
  }

  if (Array.isArray(cov.cells)) {
    for (const cell of cov.cells) {
      if (!cell?.discipline_code || !cell?.section_role) continue;
      if (!result[cell.discipline_code]) result[cell.discipline_code] = {};
      result[cell.discipline_code][cell.section_role] = Number(cell.count ?? cell.published_count ?? 0);
    }
  }

  if (Array.isArray(cov.rows)) {
    for (const row of cov.rows) {
      if (!row?.discipline_code) continue;
      if (!result[row.discipline_code]) result[row.discipline_code] = {};
      const counts = row.counts || row.roles || {};
      for (const [roleKey, count] of Object.entries(counts)) {
        result[row.discipline_code][roleKey] = Number(count || 0);
      }
    }
  }

  return result;
});

const computedBlindSpots = computed(() => {
  let zeros = 0;
  for (const disc of disciplines.value) {
    const row = matrixMap.value[disc.value] || {};
    for (const role of SECTION_ROLE_OPTIONS) {
      if ((row[role.value] ?? 0) <= 0) zeros += 1;
    }
  }
  return zeros;
});

const summaryStats = computed(() => {
  const cov = props.coverage;
  const s = cov?.summary || {};

  const total = Number(s.total_count ?? s.total ?? cov?.total_count ?? 0);
  const published = Number(s.published_count ?? s.published ?? cov?.published_count ?? 0);

  const pendingOrFailed = Number(
    s.pending_or_failed_compile_count ??
      cov?.pending_or_failed_compile_count ??
      Number(s.pending_compile_count ?? cov?.pending_compile_count ?? 0) +
        Number(s.failed_compile_count ?? cov?.failed_compile_count ?? 0)
  );

  const blindSpots =
    s.blind_spot_count !== undefined
      ? Number(s.blind_spot_count)
      : cov?.blind_spot_count !== undefined
        ? Number(cov.blind_spot_count)
        : computedBlindSpots.value;

  const highBlockAlerts = Number(s.high_block_alert_count ?? s.high_block_count ?? cov?.high_block_alert_count ?? 0);

  return {
    total,
    published,
    pendingOrFailed,
    blindSpots,
    highBlockAlerts
  };
});

const totalCells = computed(() => disciplines.value.length * SECTION_ROLE_OPTIONS.length);

const coveredRateText = computed(() => {
  if (!totalCells.value) return '0%';
  const covered = Math.max(0, totalCells.value - computedBlindSpots.value);
  return `${Math.round((covered / totalCells.value) * 100)}%`;
});

function getCellCount(discCode: string, roleKey: string): number {
  return matrixMap.value[discCode]?.[roleKey] ?? 0;
}

function getRowTotal(discCode: string): number {
  const row = matrixMap.value[discCode] || {};
  return SECTION_ROLE_OPTIONS.reduce((acc, role) => acc + Number(row[role.value] || 0), 0);
}

function getCellLevelClass(count: number): string {
  if (count <= 0) return 'cell-blind';
  if (count <= 2) return 'cell-thin';
  if (count <= 5) return 'cell-good';
  return 'cell-rich';
}

function isCellSelected(discCode: string, roleKey: string): boolean {
  return props.selectedDiscipline === discCode && props.selectedRole === roleKey;
}

function shortRoleLabel(role: TaxonomyOption): string {
  const clean = role.label.replace(/（.*?）|\(.*?\)/g, '').trim();
  return clean.length > 6 ? clean.slice(0, 6) : clean;
}

function handleCellClick(discCode: string, roleKey: string, count: number) {
  if (isCellSelected(discCode, roleKey)) {
    emit('clearCell');
    return;
  }
  if (count <= 0 && props.canManage) {
    emit('quickCreate', { disciplineCode: discCode, sectionRole: roleKey });
    return;
  }
  emit('selectCell', { disciplineCode: discCode, sectionRole: roleKey });
}

function handleQuickAdd(event: MouseEvent, discCode: string, roleKey: string) {
  event.stopPropagation();
  if (!props.canManage) return;
  emit('quickCreate', { disciplineCode: discCode, sectionRole: roleKey });
}
</script>

<template>
  <div class="coverage-panel">
    <!-- Top 5 KPI Summary Cards -->
    <div class="kpi-grid">
      <div class="kpi-card" @click="emit('quickFilter', { status: '', compile_status: '' })">
        <div class="kpi-head">
          <span class="kpi-label">语义资产总数</span>
          <span class="kpi-pill neutral">L1 ~ L4</span>
        </div>
        <div class="kpi-value">{{ summaryStats.total }}</div>
        <div class="kpi-sub">点击重置状态筛选查看全库</div>
      </div>

      <div class="kpi-card clickable" @click="emit('quickFilter', { status: 'published' })">
        <div class="kpi-head">
          <span class="kpi-label">线上已发布资产</span>
          <span class="kpi-pill success">检索生效</span>
        </div>
        <div class="kpi-value text-emerald-600">{{ summaryStats.published }}</div>
        <div class="kpi-sub">已写入分层紧凑 Wiki 索引</div>
      </div>

      <div class="kpi-card clickable" @click="emit('quickFilter', { compile_status: 'failed' })">
        <div class="kpi-head">
          <span class="kpi-label">待编译 / 编译失败</span>
          <span class="kpi-pill" :class="summaryStats.pendingOrFailed > 0 ? 'warning' : 'neutral'">River 队列</span>
        </div>
        <div class="kpi-value" :class="summaryStats.pendingOrFailed > 0 ? 'text-amber-600' : ''">
          {{ summaryStats.pendingOrFailed }}
        </div>
        <div class="kpi-sub">点击快速排查编译失败条目</div>
      </div>

      <div class="kpi-card" @click="expanded = true">
        <div class="kpi-head">
          <span class="kpi-label">学科 × 角色覆盖盲区</span>
          <span class="kpi-pill" :class="summaryStats.blindSpots > 0 ? 'danger' : 'success'">
            覆盖率 {{ coveredRateText }}
          </span>
        </div>
        <div class="kpi-value" :class="summaryStats.blindSpots > 0 ? 'text-rose-600' : 'text-emerald-600'">
          {{ summaryStats.blindSpots }}
        </div>
        <div class="kpi-sub">共 {{ totalCells }} 个交叉槽位（点击盲区直补）</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">高门禁拦截预警</span>
          <span class="kpi-pill" :class="summaryStats.highBlockAlerts > 0 ? 'danger' : 'success'">拦截率 &gt; 25%</span>
        </div>
        <div class="kpi-value" :class="summaryStats.highBlockAlerts > 0 ? 'text-rose-600' : ''">
          {{ summaryStats.highBlockAlerts }}
        </div>
        <div class="kpi-sub">需精修去实体化骨架或禁用词表</div>
      </div>
    </div>

    <!-- Collapsible Heatmap Matrix Card -->
    <NCard size="small" class="heatmap-card" :bordered="true">
      <template #header>
        <div class="heatmap-header">
          <div class="heatmap-title-wrap">
            <span class="heatmap-title">学科 × 章节角色覆盖热力图矩阵</span>
            <NTag size="small" :bordered="false" type="info">
              {{ disciplines.length }} 门类 × {{ SECTION_ROLE_OPTIONS.length }} 章节角色
            </NTag>
            <NTag
              v-if="selectedDiscipline || selectedRole"
              size="small"
              closable
              type="primary"
              @close="emit('clearCell')"
            >
              当前联动：{{ selectedDiscipline || '全部学科' }} / {{ selectedRole || '全部角色' }}
            </NTag>
          </div>

          <div class="heatmap-legend">
            <span class="legend-item">
              <i class="legend-swatch swatch-blind" />
              0 条盲区（点击预填新建）
            </span>
            <span class="legend-item">
              <i class="legend-swatch swatch-thin" />
              1~2 条单薄（点击筛选）
            </span>
            <span class="legend-item">
              <i class="legend-swatch swatch-good" />
              ≥3 条轮换充足（点击筛选）
            </span>
            <NButton size="tiny" secondary @click="expanded = !expanded">
              {{ expanded ? '收起矩阵' : '展开矩阵' }}
            </NButton>
          </div>
        </div>
      </template>

      <NSpin :show="loading">
        <div v-show="expanded" class="matrix-scroll-wrap">
          <table class="matrix-table">
            <thead>
              <tr>
                <th rowspan="2" class="sticky-col disc-col">国标学科门类</th>
                <th rowspan="2" class="sum-col">合计</th>
                <th
                  v-for="group in SECTION_ROLE_GROUPS"
                  :key="group.key"
                  :colspan="group.roles.length"
                  class="group-th"
                >
                  {{ group.label }}
                </th>
              </tr>
              <tr>
                <th v-for="role in SECTION_ROLE_OPTIONS" :key="role.value" class="role-th">
                  <NTooltip trigger="hover">
                    <template #trigger>
                      <span class="role-th-text">{{ shortRoleLabel(role) }}</span>
                    </template>
                    <div>
                      <div class="font-semibold">{{ role.label }}</div>
                      <div class="text-xs opacity-80">{{ role.value }}</div>
                      <div v-if="role.description" class="mt-1 text-xs opacity-75">{{ role.description }}</div>
                    </div>
                  </NTooltip>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="disc in disciplines" :key="disc.value">
                <td class="sticky-col disc-cell">
                  <span class="disc-name">{{ disc.label }}</span>
                </td>
                <td class="sum-cell">{{ getRowTotal(disc.value) }}</td>
                <td v-for="role in SECTION_ROLE_OPTIONS" :key="`${disc.value}-${role.value}`" class="matrix-td">
                  <NTooltip trigger="hover" :delay="200">
                    <template #trigger>
                      <div
                        class="matrix-cell"
                        :class="[
                          getCellLevelClass(getCellCount(disc.value, role.value)),
                          { selected: isCellSelected(disc.value, role.value) }
                        ]"
                        role="button"
                        tabindex="0"
                        @click="handleCellClick(disc.value, role.value, getCellCount(disc.value, role.value))"
                        @keydown.enter.prevent="
                          handleCellClick(disc.value, role.value, getCellCount(disc.value, role.value))
                        "
                      >
                        <span class="cell-num">{{ getCellCount(disc.value, role.value) }}</span>
                        <button
                          v-if="canManage && getCellCount(disc.value, role.value) > 0"
                          type="button"
                          class="cell-plus-btn"
                          title="在此分类下新增素材"
                          @click="handleQuickAdd($event, disc.value, role.value)"
                        >
                          +
                        </button>
                      </div>
                    </template>
                    <div>
                      <div class="font-semibold">{{ disc.label }} × {{ role.label }}</div>
                      <div class="text-xs opacity-80">
                        {{ role.value }} · 当前 {{ getCellCount(disc.value, role.value) }} 条
                      </div>
                      <div class="mt-1 text-xs">
                        <template v-if="getCellCount(disc.value, role.value) <= 0">
                          {{ canManage ? '覆盖盲区：点击直接新建并预填该学科与角色' : '覆盖盲区：点击筛选查看' }}
                        </template>
                        <template v-else>点击联动筛选列表{{ canManage ? '（点击右上角 + 可补录）' : '' }}</template>
                      </div>
                    </div>
                  </NTooltip>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </NSpin>
    </NCard>
  </div>
</template>

<style scoped>
.coverage-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--n-card-color, #ffffff);
  border: 1px solid var(--n-border-color, #e5e7eb);
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}

.kpi-card:hover {
  border-color: var(--n-primary-color, #4f46e5);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
  transform: translateY(-1px);
}

.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  opacity: 0.72;
}

.kpi-pill {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.kpi-pill.neutral {
  background: rgba(100, 116, 139, 0.12);
  color: #475569;
}

.kpi-pill.success {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.kpi-pill.warning {
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.kpi-pill.danger {
  background: rgba(244, 63, 94, 0.14);
  color: #e11d48;
}

.kpi-value {
  margin: 8px 0 4px;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.kpi-sub {
  font-size: 11px;
  opacity: 0.58;
}

.heatmap-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.heatmap-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.heatmap-title {
  font-size: 14px;
  font-weight: 600;
}

.heatmap-legend {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  opacity: 0.82;
}

.legend-swatch {
  display: inline-block;
  width: 13px;
  height: 13px;
  border-radius: 3px;
}

.swatch-blind {
  background: rgba(254, 226, 226, 0.72);
  border: 1px dashed #f87171;
}

.swatch-thin {
  background: rgba(254, 243, 199, 0.9);
  border: 1px solid #fbbf24;
}

.swatch-good {
  background: rgba(167, 243, 208, 0.85);
  border: 1px solid #34d399;
}

.matrix-scroll-wrap {
  overflow-x: auto;
  border: 1px solid var(--n-border-color, #e5e7eb);
  border-radius: 8px;
}

.matrix-table {
  width: 100%;
  min-width: 1320px;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12px;
}

.matrix-table th,
.matrix-table td {
  border-bottom: 1px solid var(--n-border-color, #e5e7eb);
  border-right: 1px solid var(--n-border-color, #e5e7eb);
}

.matrix-table thead th {
  background: rgba(148, 163, 184, 0.08);
  font-weight: 600;
  text-align: center;
}

.sticky-col {
  position: sticky;
  left: 0;
  z-index: 2;
  background: var(--n-card-color, #ffffff);
}

.matrix-table thead .sticky-col {
  z-index: 3;
  background: #f8fafc;
}

.disc-col {
  min-width: 118px;
  padding: 6px 10px;
  text-align: left !important;
}

.sum-col {
  min-width: 48px;
  padding: 4px 6px;
}

.group-th {
  padding: 5px 6px;
  font-size: 12px;
}

.role-th {
  min-width: 56px;
  max-width: 72px;
  padding: 4px 3px;
}

.role-th-text {
  display: block;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: help;
}

.disc-cell {
  padding: 4px 10px;
  font-weight: 600;
  white-space: nowrap;
}

.sum-cell {
  padding: 4px 6px;
  text-align: center;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: rgba(148, 163, 184, 0.05);
}

.matrix-td {
  padding: 3px;
}

.matrix-cell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  border-radius: 5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  user-select: none;
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease;
}

.matrix-cell:hover {
  transform: scale(1.05);
  z-index: 1;
}

.matrix-cell.cell-blind {
  background: rgba(254, 226, 226, 0.55);
  border: 1px dashed rgba(248, 113, 113, 0.85);
  color: #dc2626;
}

.matrix-cell.cell-thin {
  background: rgba(254, 243, 199, 0.82);
  border: 1px solid rgba(251, 191, 36, 0.7);
  color: #b45309;
}

.matrix-cell.cell-good {
  background: rgba(209, 250, 229, 0.88);
  border: 1px solid rgba(52, 211, 153, 0.75);
  color: #047857;
}

.matrix-cell.cell-rich {
  background: rgba(110, 231, 183, 0.65);
  border: 1px solid #10b981;
  color: #065f46;
}

.matrix-cell.selected {
  outline: 2px solid var(--n-primary-color, #4f46e5);
  outline-offset: 1px;
  box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.18);
}

.cell-plus-btn {
  position: absolute;
  top: 1px;
  right: 2px;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: rgba(15, 23, 42, 0.68);
  color: #ffffff;
  font-size: 11px;
  line-height: 14px;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.12s ease;
}

.matrix-cell:hover .cell-plus-btn {
  opacity: 1;
}

@media (max-width: 1100px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
