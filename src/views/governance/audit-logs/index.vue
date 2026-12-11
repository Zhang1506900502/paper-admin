<script setup lang="ts">
// Route domain: governance.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns } from 'naive-ui';
import { NButton, NTag } from 'naive-ui';
import { fetchAuditLogDetail, fetchAuditLogs, fetchAuditRetention, fetchRunAuditRetention } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'AuditLogs' });

const loading = ref(false);
const detailLoading = ref(false);
const retentionLoading = ref(false);
const retentionRunning = ref(false);
const items = ref<Api.Admin.AuditLogItem[]>([]);
const total = ref(0);
const detailVisible = ref(false);
const detail = ref<Api.Admin.AuditLogItem | null>(null);
const retention = ref<Api.Admin.AuditRetentionStatus | null>(null);
const authStore = useAuthStore();
const filters = reactive({
  page: 1,
  page_size: 20,
  keyword: '',
  action: '',
  resource_type: '',
  start_time: null as number | null,
  end_time: null as number | null
});

const actionOptions = [
  { label: '创建用户', value: 'user.create' },
  { label: '用户状态变更', value: 'user.status.update' },
  { label: '字符额度调整', value: 'user_quota.adjust' },
  { label: '新增管理员', value: 'admin.create' },
  { label: '管理员变更', value: 'admin.update' },
  { label: '强制管理员下线', value: 'admin.sessions.revoke' }
];

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-';
}
function formatAction(value: string) {
  return actionOptions.find(item => item.value === value)?.label || value;
}
function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0);
}
function formatBytes(value: number) {
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
function formatDetails(value: string) {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value || '{}';
  }
}

async function loadRetention() {
  retentionLoading.value = true;
  const { data } = await fetchAuditRetention();
  if (data) retention.value = data;
  retentionLoading.value = false;
}

async function executeRetention(dryRun: boolean) {
  retentionRunning.value = true;
  const { data, error } = await fetchRunAuditRetention(dryRun);
  retentionRunning.value = false;
  if (error || !data) return;
  if (data.status === 'failed') {
    window.$message?.error(data.error_message || '归档执行失败，原始日志分区已保留');
  } else if (dryRun) {
    window.$message?.info(`预演完成：${data.candidate_partitions} 个分区符合归档条件，不会修改数据`);
  } else {
    window.$message?.success(`已归档 ${data.archived_partitions} 个分区、${formatNumber(data.archived_rows)} 条日志`);
  }
  await Promise.all([loadRetention(), loadData()]);
}

function runRetention(dryRun: boolean) {
  if (dryRun) {
    executeRetention(true);
    return;
  }
  window.$dialog?.warning({
    title: '执行审计日志归档',
    content: `将把超过 ${retention.value?.hot_retention_days || 0} 天的完整月份日志压缩上传到对象存储，校验成功后移除对应数据库分区。归档文件不会在后台提供删除入口。`,
    positiveText: '执行归档',
    negativeText: '取消',
    onPositiveClick: () => executeRetention(false)
  });
}

async function loadData() {
  loading.value = true;
  const { data } = await fetchAuditLogs({
    page: filters.page,
    page_size: filters.page_size,
    keyword: filters.keyword.trim() || undefined,
    action: filters.action || undefined,
    resource_type: filters.resource_type || undefined,
    start_time: filters.start_time ? new Date(filters.start_time).toISOString() : undefined,
    end_time: filters.end_time ? new Date(filters.end_time).toISOString() : undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}

async function openDetail(row: Api.Admin.AuditLogItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAuditLogDetail(row.id);
  if (data) detail.value = data;
  detailLoading.value = false;
}

function search() {
  filters.page = 1;
  loadData();
}
function reset() {
  Object.assign(filters, { page: 1, keyword: '', action: '', resource_type: '', start_time: null, end_time: null });
  loadData();
}

const columns: DataTableColumns<Api.Admin.AuditLogItem> = [
  { title: '时间', key: 'created_at', width: 170, render: row => formatDate(row.created_at) },
  {
    title: '管理员',
    key: 'username',
    width: 150,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', row.nickname || row.username),
        h('span', `${row.username} · ${row.role_code}`)
      ])
  },
  {
    title: '操作',
    key: 'action',
    width: 170,
    render: row => h(NTag, { size: 'small', bordered: false }, { default: () => formatAction(row.action) })
  },
  {
    title: '对象',
    key: 'resource',
    width: 180,
    render: row => `${row.resource_type}${row.resource_id ? ` · ${row.resource_id}` : ''}`
  },
  { title: 'IP', key: 'ip_address', width: 130 },
  { title: '客户端', key: 'user_agent', ellipsis: { tooltip: true } },
  {
    title: '详情',
    key: 'actions',
    width: 90,
    fixed: 'right',
    render: row => h(NButton, { size: 'small', onClick: () => openDetail(row) }, { default: () => '查看' })
  }
];

const partitionStatus: Record<string, { label: string; type: 'default' | 'success' | 'warning' | 'error' | 'info' }> = {
  hot: { label: '热数据', type: 'success' },
  archiving: { label: '归档中', type: 'warning' },
  archived: { label: '已归档', type: 'default' },
  error: { label: '异常', type: 'error' }
};

const partitionColumns: DataTableColumns<Api.Admin.AuditRetentionPartition> = [
  {
    title: '月份',
    key: 'range_start',
    width: 110,
    render: row => new Date(row.range_start).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit' })
  },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: row =>
      h(
        NTag,
        { size: 'small', type: partitionStatus[row.status]?.type || 'default', bordered: false },
        { default: () => partitionStatus[row.status]?.label || row.status }
      )
  },
  { title: '日志数', key: 'row_count', width: 110, render: row => formatNumber(row.row_count) },
  {
    title: '归档对象',
    key: 'object_key',
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: row => row.object_key || '数据库热分区'
  },
  { title: '归档时间', key: 'archived_at', width: 170, render: row => formatDate(row.archived_at) },
  { title: '异常', key: 'last_error', minWidth: 180, ellipsis: { tooltip: true }, render: row => row.last_error || '-' }
];

const runColumns: DataTableColumns<Api.Admin.AuditRetentionRunItem> = [
  { title: '开始时间', key: 'started_at', width: 170, render: row => formatDate(row.started_at) },
  { title: '方式', key: 'dry_run', width: 90, render: row => (row.dry_run ? '预演' : '执行') },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        {
          size: 'small',
          bordered: false,
          type: row.status === 'completed' ? 'success' : row.status === 'failed' ? 'error' : 'warning'
        },
        { default: () => ({ completed: '完成', failed: '失败', running: '运行中' })[row.status] }
      )
  },
  { title: '候选分区', key: 'candidate_partitions', width: 100 },
  { title: '归档分区', key: 'archived_partitions', width: 100 },
  { title: '归档日志', key: 'archived_rows', width: 120, render: row => formatNumber(row.archived_rows) },
  {
    title: '结果',
    key: 'error_message',
    minWidth: 220,
    ellipsis: { tooltip: true },
    render: row => row.error_message || '校验通过'
  }
];

loadData();
loadRetention();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>CONTROL TRACE</p>
        <h1>审计日志</h1>
        <span>追踪管理员对用户、资产、订单和系统配置的每一次写操作。</span>
      </div>
      <div class="ledger-mark">
        <strong>{{ total }}</strong>
        <span>条可追溯记录</span>
      </div>
    </NCard>
    <NAlert type="info" :bordered="false">
      审计记录不提供单条删除。系统按月分区保存热数据，超过保留期后压缩归档到对象存储，并保留校验和与执行记录。
    </NAlert>
    <NCard :bordered="false" title="日志生命周期">
      <NSpin :show="retentionLoading">
        <div class="retention-head">
          <div class="retention-metrics">
            <div>
              <span>热数据日志</span>
              <strong>{{ formatNumber(retention?.total_rows || 0) }}</strong>
            </div>
            <div>
              <span>数据库占用</span>
              <strong>{{ formatBytes(retention?.total_bytes || 0) }}</strong>
            </div>
            <div>
              <span>热数据保留</span>
              <strong>
                {{ retention?.hot_retention_days || '-' }}
                <small>天</small>
              </strong>
            </div>
            <div :class="{ actionable: (retention?.archivable_partitions || 0) > 0 }">
              <span>待归档分区</span>
              <strong>{{ retention?.archivable_partitions || 0 }}</strong>
            </div>
          </div>
          <NSpace>
            <NButton
              :loading="retentionRunning"
              :disabled="!authStore.userInfo.buttons.includes('audit:maintain')"
              @click="runRetention(true)"
            >
              预演归档
            </NButton>
            <NButton
              type="warning"
              :loading="retentionRunning"
              :disabled="!retention?.archive_enabled || !authStore.userInfo.buttons.includes('audit:maintain')"
              @click="runRetention(false)"
            >
              执行归档
            </NButton>
          </NSpace>
        </div>
        <NCollapse class="retention-detail">
          <NCollapseItem name="partitions" title="分区状态与执行记录">
            <NTabs type="line" animated>
              <NTabPane name="partitions" tab="月度分区">
                <NDataTable
                  size="small"
                  :columns="partitionColumns"
                  :data="retention?.partitions || []"
                  :scroll-x="1050"
                />
              </NTabPane>
              <NTabPane name="runs" tab="归档执行记录">
                <NDataTable size="small" :columns="runColumns" :data="retention?.recent_runs || []" :scroll-x="1000" />
              </NTabPane>
            </NTabs>
          </NCollapseItem>
        </NCollapse>
      </NSpin>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="管理员、资源 ID 或详情关键词"
          style="width: 260px"
          @keyup.enter="search"
        />
        <NSelect
          v-model:value="filters.action"
          clearable
          placeholder="全部操作"
          :options="actionOptions"
          style="width: 170px"
        />
        <NInput v-model:value="filters.resource_type" clearable placeholder="资源类型" style="width: 130px" />
        <NDatePicker v-model:value="filters.start_time" type="datetime" clearable placeholder="开始时间" />
        <NDatePicker v-model:value="filters.end_time" type="datetime" clearable placeholder="结束时间" />
        <NButton type="primary" @click="search">查询</NButton>
        <NButton @click="reset">重置</NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1200" size="small" striped />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="loadData"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" :width="560">
      <NDrawerContent title="审计记录" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <NDescriptions bordered :column="2" size="small" label-placement="top">
              <NDescriptionsItem label="管理员">{{ detail.nickname || detail.username }}</NDescriptionsItem>
              <NDescriptionsItem label="角色">{{ detail.role_code }}</NDescriptionsItem>
              <NDescriptionsItem label="操作">{{ formatAction(detail.action) }}</NDescriptionsItem>
              <NDescriptionsItem label="时间">{{ formatDate(detail.created_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="资源">
                {{ detail.resource_type }} · {{ detail.resource_id || '-' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="IP">{{ detail.ip_address || '-' }}</NDescriptionsItem>
            </NDescriptions>
            <h3>操作上下文</h3>
            <NCode :code="formatDetails(detail.details)" language="json" word-wrap />
            <h3>客户端</h3>
            <p class="agent-text">{{ detail.user_agent || '-' }}</p>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
  </NSpace>
</template>

<style scoped>
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 22px 24px;
}
.page-intro p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.page-intro h1 {
  margin: 0;
  font-size: 24px;
}
.page-intro span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.ledger-mark {
  text-align: right;
}
.ledger-mark strong {
  display: block;
  font-size: 26px;
  font-variant-numeric: tabular-nums;
}
.retention-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.retention-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(130px, 1fr));
  flex: 1;
  gap: 10px;
}
.retention-metrics > div {
  padding: 12px 14px;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  background: var(--n-color-modal);
}
.retention-metrics span {
  display: block;
  margin-bottom: 4px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.retention-metrics strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.retention-metrics small {
  font-size: 11px;
  font-weight: 400;
}
.retention-metrics .actionable {
  border-color: rgba(240, 160, 32, 0.45);
  background: rgba(240, 160, 32, 0.08);
}
.retention-detail {
  margin-top: 12px;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.stack-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.stack-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
}
h3 {
  margin: 24px 0 10px;
  font-size: 13px;
}
.agent-text {
  padding: 12px;
  border-radius: 8px;
  background: var(--n-color-modal);
  color: var(--n-text-color-3);
  font-size: 11px;
  word-break: break-all;
}
@media (max-width: 900px) {
  .retention-head {
    align-items: stretch;
    flex-direction: column;
  }
  .retention-metrics {
    grid-template-columns: repeat(2, minmax(120px, 1fr));
  }
}
</style>
