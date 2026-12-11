<script setup lang="ts">
import { h, reactive, ref } from 'vue';
import type { DataTableColumns } from 'naive-ui';
import { NTag, NButton, useDialog, useMessage } from 'naive-ui';
import { fetchTranslationJobs, fetchDeleteTranslationJob, fetchTranslationJobFile } from '@/service/api';
import { sanitizeDownloadBlob, sanitizePreviewBlob } from '@/utils/safe-url';
defineOptions({ name: 'TranslationJobs' });
const loading = ref(false),
  items = ref<Api.Admin.TranslationJobItem[]>([]),
  total = ref(0);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '' });
const statusLabel: Record<string, string> = {
  queued: '排队中',
  translating: '翻译中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消'
};
const statusType = (v: string) =>
  (({ queued: 'info', translating: 'warning', completed: 'success', failed: 'error', cancelled: 'default' }) as const)[
    v
  ] || 'default';
const dialog = useDialog(),
  message = useMessage();
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
async function load() {
  loading.value = true;
  const { data } = await fetchTranslationJobs({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
load();
async function fileAction(row: Api.Admin.TranslationJobItem, kind: 'view' | 'download') {
  try {
    const { data, error } = await fetchTranslationJobFile(row.id, kind);
    if (error || !(data instanceof Blob)) {
      message.error(error?.message || '文件读取失败，请稍后重试');
      return;
    }
    if (data.type.includes('application/json')) {
      const body = JSON.parse(await data.text()) as { msg?: string };
      message.error(body.msg || '文件读取失败');
      return;
    }
    if (kind === 'view') {
      const safe = await sanitizePreviewBlob(data);
      const url = URL.createObjectURL(safe.blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      const safeBlob = sanitizeDownloadBlob(data);
      const url = URL.createObjectURL(safeBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = row.file_name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch (err) {
    message.error((err as Error).message || '文件操作失败');
  }
}
function remove(row: Api.Admin.TranslationJobItem) {
  let reason = '';
  dialog.warning({
    title: '删除翻译任务',
    content: () =>
      h('textarea', {
        style: 'width:100%;min-height:80px',
        placeholder: '请输入删除原因（不少于4个字）',
        onInput: (e: any) => {
          reason = e.target.value;
        }
      }),
    positiveText: '确认删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      if (reason.trim().length < 4) {
        message.error('请填写不少于4个字的删除原因');
        return false;
      }
      const { error } = await fetchDeleteTranslationJob(row.id, reason);
      if (!error) {
        message.success('已删除');
        load();
      }
    }
  });
}
const columns: DataTableColumns<Api.Admin.TranslationJobItem> = [
  {
    title: '文件 / 任务',
    key: 'file_name',
    width: 280,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.file_name), h('span', r.id)])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: r => (r.nickname ? `${r.nickname}（${r.username}）` : r.username)
  },
  { title: '语言', key: 'language', width: 120, render: r => `${r.source_lang} → ${r.target_lang}` },
  { title: '模式 / 引擎', key: 'engine', width: 150, render: r => `${r.mode} / ${r.engine}` },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: r =>
      h(NTag, { size: 'small', type: statusType(r.status) }, { default: () => statusLabel[r.status] || r.status })
  },
  { title: '更新时间', key: 'updated_at', width: 170, render: r => date(r.updated_at) },
  {
    title: '操作',
    key: 'actions',
    width: 190,
    fixed: 'right',
    render: r =>
      h('div', { style: 'display:flex;gap:8px' }, [
        h(
          NButton,
          { size: 'small', text: true, disabled: r.status !== 'completed', onClick: () => fileAction(r, 'view') },
          { default: () => '查看' }
        ),
        h(
          NButton,
          { size: 'small', text: true, disabled: r.status !== 'completed', onClick: () => fileAction(r, 'download') },
          { default: () => '下载' }
        ),
        h(
          NButton,
          {
            size: 'small',
            text: true,
            type: 'error',
            disabled: ['queued', 'translating'].includes(r.status),
            onClick: () => remove(r)
          },
          { default: () => '删除' }
        )
      ])
  }
];
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>PDF TRANSLATION</p>
        <h1>翻译任务</h1>
        <span>查看 PDF 翻译队列、执行状态和失败信息。</span>
      </div>
      <div class="headline">
        <strong>{{ total }}</strong>
        <span>条翻译任务</span>
      </div>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="文件名、任务 ID 或用户"
          style="width: 300px"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-model:value="filters.status"
          clearable
          placeholder="全部状态"
          style="width: 140px"
          :options="Object.entries(statusLabel).map(([value, label]) => ({ value, label }))"
        />
        <NButton
          type="primary"
          @click="
            filters.page = 1;
            load();
          "
        >
          查询
        </NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1100" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
  </NSpace>
</template>

<style scoped>
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
.page-intro span,
.headline span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.headline {
  text-align: right;
}
.headline strong {
  display: block;
  font-size: 26px;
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
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
</style>
