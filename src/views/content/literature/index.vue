<script setup lang="ts">
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, TagProps } from 'naive-ui';
import { NButton, NTag } from 'naive-ui';
import { fetchAdminLiterature, fetchAdminLiteratureDetail } from '@/service/api';

defineOptions({ name: 'LiteratureAdmin' });

const loading = ref(false);
const detailLoading = ref(false);
const detailVisible = ref(false);
const items = ref<Api.Admin.LiteratureItem[]>([]);
const total = ref(0);
const detail = ref<Api.Admin.LiteratureItem | null>(null);
const filters = reactive({
  page: 1,
  page_size: 20,
  keyword: '',
  user: '',
  status: null as string | null,
  parse_status: null as string | null
});
let listRequest = 0;
let detailRequest = 0;

const typeLabel: Record<string, string> = {
  journal: '期刊论文',
  conference: '会议论文',
  book: '图书',
  thesis: '学位论文',
  'book-chapter': '图书章节',
  webpage: '网页',
  report: '报告',
  'posted-content': '预印本',
  dataset: '数据集',
  other: '其他'
};
const parseLabels: Record<string, string> = {
  ready: '已解析',
  processing: '解析中',
  queued: '待解析',
  failed: '解析失败',
  needs_ocr: '需 OCR',
  not_indexed: '未解析',
  no_pdf: '仅题录',
  file_unavailable: '原文不可用'
};
const stepLabels: Record<string, string> = {
  queued: '待处理',
  processing: '处理中',
  failed: '失败',
  skipped: '已跳过',
  not_started: '未开始'
};
const fileLabels: Record<number, string> = { 1: '正常', 2: '回收站', 3: '已删除' };
const date = (value: string) => (value ? new Date(value).toLocaleString('zh-CN') : '-');
const size = (value: number) =>
  value < 1048576 ? `${(value / 1024).toFixed(1)} KB` : `${(value / 1048576).toFixed(1)} MB`;
const statusType = (value: string): TagProps['type'] => {
  if (value === 'ready') return 'success';
  if (value === 'failed' || value === 'file_unavailable') return 'error';
  if (value === 'needs_ocr') return 'warning';
  if (value === 'processing') return 'info';
  return 'default';
};
function statusLabel(row: Api.Admin.LiteratureItem, step: 'parse' | 'metadata' | 'knowledge') {
  if (step === 'parse') return parseLabels[row.parse_status] || row.parse_status;
  const status = row[`${step}_status`];
  if (status === 'ready') return step === 'metadata' ? '已补全' : '已整理';
  if (status === 'queued' && !row.parsed) return '等待原文';
  return stepLabels[status] || status;
}
function statusTag(row: Api.Admin.LiteratureItem, step: 'parse' | 'metadata' | 'knowledge') {
  return h(
    NTag,
    { size: 'small', bordered: false, type: statusType(row[`${step}_status`]) },
    {
      default: () => statusLabel(row, step)
    }
  );
}
async function load() {
  const request = ++listRequest;
  loading.value = true;
  try {
    const { data } = await fetchAdminLiterature({
      ...filters,
      keyword: filters.keyword.trim() || undefined,
      user: filters.user.trim() || undefined,
      status: filters.status || undefined,
      parse_status: filters.parse_status || undefined
    });
    if (request !== listRequest) return;
    if (data) {
      items.value = data.items;
      total.value = data.total;
    }
  } finally {
    if (request === listRequest) loading.value = false;
  }
}
function search() {
  filters.page = 1;
  void load();
}
function reset() {
  Object.assign(filters, { page: 1, keyword: '', user: '', status: null, parse_status: null });
  void load();
}
async function openDetail(row: Api.Admin.LiteratureItem) {
  const request = ++detailRequest;
  detail.value = null;
  detailVisible.value = true;
  detailLoading.value = true;
  try {
    const { data } = await fetchAdminLiteratureDetail(row.id);
    if (request === detailRequest && data) detail.value = data;
  } finally {
    if (request === detailRequest) detailLoading.value = false;
  }
}
const columns: DataTableColumns<Api.Admin.LiteratureItem> = [
  {
    title: '文献',
    key: 'title',
    width: 360,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', { class: 'reference-title', title: row.title }, row.title),
        h(
          'span',
          { title: [row.authors, row.year || '', row.journal].filter(Boolean).join(' · ') },
          [row.authors || '作者未录入', row.year || '', row.journal].filter(Boolean).join(' · ')
        ),
        h('span', `${typeLabel[row.type] || row.type} · 文献记录 #${row.id}`)
      ])
  },
  {
    title: '所属用户',
    key: 'user_id',
    width: 180,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h(
          NButton,
          {
            text: true,
            onClick: () => {
              filters.user = row.user_public_id;
              search();
            }
          },
          {
            default: () => (row.nickname ? `${row.nickname}（${row.username}）` : row.username)
          }
        ),
        h('span', row.user_public_id)
      ])
  },
  {
    title: '原文附件',
    key: 'file_name',
    width: 220,
    render: row =>
      h(
        'div',
        { class: 'stack-cell' },
        row.pdf_file_id
          ? [
              h(
                'span',
                { class: 'attachment-name', title: row.file_name || row.pdf_file_id },
                row.file_name || row.pdf_file_id
              ),
              h(
                'span',
                row.file_status === 1
                  ? `PDF · ${size(row.file_size)}`
                  : row.file_status === 2
                    ? '附件在回收站'
                    : '附件不可用'
              )
            ]
          : [h('span', '未上传原文')]
      )
  },
  { title: '原文解析', key: 'parse_status', width: 110, render: row => statusTag(row, 'parse') },
  { title: '题录补全', key: 'metadata_status', width: 110, render: row => statusTag(row, 'metadata') },
  { title: '知识整理', key: 'knowledge_status', width: 110, render: row => statusTag(row, 'knowledge') },
  { title: '文档引用', key: 'document_count', width: 90 },
  { title: '更新时间', key: 'updated_at', width: 180, render: row => date(row.updated_at) },
  {
    title: '操作',
    key: 'actions',
    width: 90,
    fixed: 'right',
    render: row =>
      h(
        NButton,
        {
          size: 'small',
          onClick: () => openDetail(row)
        },
        { default: () => '详情' }
      )
  }
];
void load();
</script>

<template>
  <NCard :bordered="false">
    <div class="library-heading">
      <div>
        <h2>文献库</h2>
        <p>查看用户收藏的文献、原文附件和解析进度。</p>
      </div>
      <NSpace align="center">
        <NText depth="3">共 {{ total }} 条</NText>
        <NButton :loading="loading" @click="load">刷新</NButton>
      </NSpace>
    </div>
    <div class="filter-bar">
      <NInput
        v-model:value="filters.keyword"
        clearable
        placeholder="标题、作者、DOI 或原文文件名"
        aria-label="检索文献"
        class="keyword-filter"
        @keyup.enter="search"
      />
      <NInput
        v-model:value="filters.user"
        clearable
        placeholder="用户名、昵称或用户 ID"
        aria-label="所属用户"
        class="user-filter"
        @keyup.enter="search"
      />
      <NSelect
        v-model:value="filters.status"
        clearable
        placeholder="全部文献类型"
        aria-label="文献类型"
        class="type-filter"
        :options="Object.entries(typeLabel).map(([value, label]) => ({ value, label }))"
      />
      <NSelect
        v-model:value="filters.parse_status"
        clearable
        placeholder="全部解析状态"
        aria-label="原文解析状态"
        class="status-filter"
        :options="Object.entries(parseLabels).map(([value, label]) => ({ value, label }))"
      />
      <NButton type="primary" @click="search">查询</NButton>
      <NButton @click="reset">重置</NButton>
    </div>
    <NDataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      :row-key="row => row.id"
      :scroll-x="1550"
      size="small"
    />
    <NPagination
      v-model:page="filters.page"
      :page-size="filters.page_size"
      :item-count="total"
      class="pagination"
      @update:page="load"
    />
    <NDrawer v-model:show="detailVisible" width="min(820px, 100vw)">
      <NDrawerContent title="文献详情" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <h3 class="detail-title">{{ detail.title }}</h3>
            <NDescriptions bordered :column="2" label-placement="top" size="small">
              <NDescriptionsItem label="所属用户">
                {{ detail.nickname ? `${detail.nickname}（${detail.username}）` : detail.username }}
              </NDescriptionsItem>
              <NDescriptionsItem label="用户 ID">{{ detail.user_public_id }}</NDescriptionsItem>
              <NDescriptionsItem label="用户文献记录 ID">{{ detail.id }}</NDescriptionsItem>
              <NDescriptionsItem label="共享题录 ID">{{ detail.literature_id }}</NDescriptionsItem>
              <NDescriptionsItem label="作者" :span="2">{{ detail.authors || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="文献类型">{{ typeLabel[detail.type] || detail.type }}</NDescriptionsItem>
              <NDescriptionsItem label="年份">{{ detail.year || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="期刊 / 出版物" :span="2">{{ detail.journal || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="DOI" :span="2">{{ detail.doi || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="该用户文档引用">{{ detail.document_count }}</NDescriptionsItem>
              <NDescriptionsItem label="全站收藏人数">{{ detail.user_count }}</NDescriptionsItem>
              <NDescriptionsItem label="收藏时间">{{ date(detail.created_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="更新时间">{{ date(detail.updated_at) }}</NDescriptionsItem>
            </NDescriptions>
            <h3 class="section-title">原文与解析</h3>
            <NDescriptions bordered :column="3" label-placement="top" size="small">
              <NDescriptionsItem label="原文附件" :span="3">
                {{ detail.file_name || (detail.pdf_file_id ? '附件不可用' : '未上传原文，仅题录') }}
              </NDescriptionsItem>
              <NDescriptionsItem v-if="detail.pdf_file_id" label="附件 ID" :span="2">
                {{ detail.pdf_file_id }}
              </NDescriptionsItem>
              <NDescriptionsItem v-if="detail.pdf_file_id" label="大小 / 状态">
                {{ size(detail.file_size) }} · {{ fileLabels[detail.file_status] || '不可用' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="原文解析">
                <NTag size="small" :type="statusType(detail.parse_status)">{{ statusLabel(detail, 'parse') }}</NTag>
              </NDescriptionsItem>
              <NDescriptionsItem label="题录补全">
                <NTag size="small" :type="statusType(detail.metadata_status)">
                  {{ statusLabel(detail, 'metadata') }}
                </NTag>
              </NDescriptionsItem>
              <NDescriptionsItem label="知识整理">
                <NTag size="small" :type="statusType(detail.knowledge_status)">
                  {{ statusLabel(detail, 'knowledge') }}
                </NTag>
              </NDescriptionsItem>
              <NDescriptionsItem label="原文页数">{{ detail.page_count }}</NDescriptionsItem>
              <NDescriptionsItem label="证据分块">{{ detail.chunk_count }}</NDescriptionsItem>
              <NDescriptionsItem label="解析更新时间">{{ date(detail.parse_updated_at) }}</NDescriptionsItem>
            </NDescriptions>
            <NSpace vertical class="parse-errors">
              <NAlert v-if="detail.parse_error" type="error" title="原文解析异常" :bordered="false">
                {{ detail.parse_error }}
              </NAlert>
              <NAlert v-if="detail.metadata_error" type="warning" title="题录补全异常" :bordered="false">
                {{ detail.metadata_error }}
              </NAlert>
              <NAlert v-if="detail.knowledge_error" type="warning" title="知识整理异常" :bordered="false">
                {{ detail.knowledge_error }}
              </NAlert>
            </NSpace>
            <h3 class="section-title">摘要</h3>
            <p class="text-content">{{ detail.abstract || '暂无摘要' }}</p>
            <h3 class="section-title">用户收藏信息</h3>
            <NDescriptions bordered :column="2" label-placement="top" size="small">
              <NDescriptionsItem label="星标">{{ detail.starred ? '已星标' : '未星标' }}</NDescriptionsItem>
              <NDescriptionsItem label="标签">{{ detail.tags || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="笔记" :span="2">
                <span class="text-content">{{ detail.notes || '暂无笔记' }}</span>
              </NDescriptionsItem>
            </NDescriptions>
          </template>
          <NEmpty v-else-if="!detailLoading" description="详情加载失败，请关闭后重试" />
        </NSpin>
      </NDrawerContent>
    </NDrawer>
  </NCard>
</template>

<style scoped>
.library-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.library-heading h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.library-heading p {
  margin: 4px 0 0;
  color: var(--n-text-color-3);
  font-size: 13px;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.keyword-filter {
  width: 300px;
}
.user-filter {
  width: 210px;
}
.type-filter {
  width: 150px;
}
.status-filter {
  width: 160px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.stack-cell) {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 4px 0;
}
:deep(.stack-cell span) {
  color: var(--n-text-color-3);
  font-size: 12px;
  overflow-wrap: anywhere;
  max-width: 100%;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
:deep(.reference-title) {
  font-weight: 500;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
:deep(.stack-cell .attachment-name) {
  color: var(--n-text-color);
  font-size: 13px;
}
.detail-title {
  margin: 0 0 16px;
  font-size: 18px;
  line-height: 1.5;
}
.section-title {
  margin: 24px 0 12px;
  font-size: 15px;
  font-weight: 600;
}
.parse-errors {
  margin-top: 12px;
}
.text-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.8;
}
@media (max-width: 640px) {
  .library-heading {
    align-items: flex-start;
  }
  .keyword-filter,
  .user-filter {
    width: 100%;
  }
  .type-filter,
  .status-filter {
    flex: 1;
    min-width: 140px;
  }
}
</style>
