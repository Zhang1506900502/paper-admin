<script setup lang="ts">
// Route domain: governance.
import FrontendAccess from './modules/frontend-access.vue';
import { computed, h, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NImage, NTag } from 'naive-ui';
import { fetchAdminSystemConfigs, fetchUpdateAdminSystemConfig, uploadWechatQR } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'SystemConfigs' });
const authStore = useAuthStore();
const loading = ref(false),
  saving = ref(false),
  visible = ref(false),
  formRef = ref<FormInst | null>(null),
  target = ref<Api.Admin.SystemConfigItem | null>(null);
const items = ref<Api.Admin.SystemConfigItem[]>([]);
const group = ref('');
const qrFile = ref<File | null>(null);
const qrInput = ref<HTMLInputElement | null>(null);
const qrLocalPreview = ref('');
const form = reactive({ value: '', reason: '' });
const isWechatQr = computed(() => target.value?.config_key === 'support.wechat_qr_url');
function resetQRFile() {
  if (qrLocalPreview.value) URL.revokeObjectURL(qrLocalPreview.value);
  qrLocalPreview.value = '';
  qrFile.value = null;
  if (qrInput.value) qrInput.value.value = '';
}
function selectQRFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    window.$message?.error('请选择不超过 5 MB 的 PNG 或 JPG 图片');
    return;
  }
  resetQRFile();
  qrFile.value = file;
  qrLocalPreview.value = URL.createObjectURL(file);
}
function removeQR() {
  resetQRFile();
  form.value = '';
}
watch(visible, value => {
  if (!value) resetQRFile();
});
onBeforeUnmount(resetQRFile);
const groupLabel: Record<string, string> = {
  feature: '功能开关',
  generation: '生成规则',
  queue: '队列服务',
  membership: '会员规则',
  support: '客服信息',
  audit: '审计归档'
};
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const canWrite = () => authStore.userInfo.buttons.includes('config:write');
function displayValue(r: Api.Admin.SystemConfigItem) {
  if (r.value_type === 'string') {
    try {
      return JSON.parse(r.value);
    } catch {
      return r.value;
    }
  }
  return r.value;
}
async function load() {
  loading.value = true;
  const { data } = await fetchAdminSystemConfigs(group.value || undefined);
  if (data) items.value = data.items;
  loading.value = false;
}
function openEdit(r: Api.Admin.SystemConfigItem) {
  resetQRFile();
  target.value = r;
  form.value = String(displayValue(r));
  form.reason = '';
  visible.value = true;
}
async function save() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  try {
    const { error } =
      isWechatQr.value && qrFile.value
        ? await uploadWechatQR(qrFile.value, form.reason.trim())
        : await fetchUpdateAdminSystemConfig(target.value.config_key, form.value, form.reason.trim());
    if (!error) {
      window.$message?.success('系统配置已更新并写入审计');
      visible.value = false;
      await load();
    }
  } finally {
    saving.value = false;
  }
}
const qrUnchanged = computed(
  () => isWechatQr.value && !qrFile.value && form.value === String(target.value ? displayValue(target.value) : '')
);
const qrPreviewUrl = computed(() => {
  if (!isWechatQr.value) return '';
  if (qrLocalPreview.value) return qrLocalPreview.value;
  return form.value ? target.value?.preview_url || (/^https?:\/\//i.test(form.value) ? form.value : '') : '';
});
const columns: DataTableColumns<Api.Admin.SystemConfigItem> = [
  {
    title: '配置',
    key: 'name',
    width: 260,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.name), h('span', r.config_key)])
  },
  {
    title: '分组',
    key: 'config_group',
    width: 110,
    render: r =>
      h(NTag, { size: 'small', bordered: false }, { default: () => groupLabel[r.config_group] || r.config_group })
  },
  {
    title: '当前值',
    key: 'value',
    width: 190,
    render: r =>
      r.config_key === 'support.wechat_qr_url'
        ? r.preview_url
          ? h(NImage, { src: r.preview_url, width: 56, height: 56, objectFit: 'contain', alt: '首页微信二维码' })
          : h('span', displayValue(r) ? '图片暂不可用' : '未上传')
        : h('code', { class: 'config-value' }, displayValue(r))
  },
  {
    title: '公开',
    key: 'is_public',
    width: 80,
    render: r =>
      h(
        NTag,
        { size: 'small', type: r.is_public ? 'success' : 'default' },
        { default: () => (r.is_public ? '是' : '否') }
      )
  },
  { title: '版本', key: 'version', width: 80, render: r => `v${r.version}` },
  {
    title: '最近更新',
    key: 'updated_at',
    width: 180,
    render: r => `${date(r.updated_at)}${r.updated_by ? ` · ${r.updated_by}` : ''}`
  },
  {
    title: '操作',
    key: 'actions',
    width: 90,
    fixed: 'right',
    render: r =>
      h(
        NButton,
        { size: 'small', type: 'primary', secondary: true, disabled: !canWrite(), onClick: () => openEdit(r) },
        { default: () => '修改' }
      )
  }
];
load();
</script>

<template>
  <NSpace vertical :size="16">
    <FrontendAccess />
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>CONTROL PLANE</p>
        <h1>系统配置</h1>
        <span>只管理可审计的运营参数；数据库密码、令牌和服务密钥仍由环境变量或 Consul 托管。</span>
      </div>
      <div class="headline">
        <strong>{{ items.length }}</strong>
        <span>项受控配置</span>
      </div>
    </NCard>
    <NAlert type="info" :bordered="false">
      配置采用版本递增和审计留痕。前端访问密码由上方专用设置加密保存，其他服务密钥仍由环境变量或 Consul 管理。
    </NAlert>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NSelect
          v-model:value="group"
          clearable
          placeholder="全部分组"
          style="width: 160px"
          :options="Object.entries(groupLabel).map(([value, label]) => ({ value, label }))"
          @update:value="load"
        />
        <NButton :loading="loading" @click="load">刷新</NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1100" size="small" />
    </NCard>
    <NModal
      v-model:show="visible"
      preset="card"
      title="修改系统配置"
      style="width: 560px"
      :mask-closable="!saving"
      :close-on-esc="!saving"
      :closable="!saving"
    >
      <NAlert type="warning" :bordered="false" class="mb-16px">
        {{
          isWechatQr
            ? '上传首页“添加微信送 5000 字符”活动的二维码图片。保存后生效，移除并保存后隐藏二维码。'
            : target?.description
        }}
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="配置项">{{ target?.name }} · {{ target?.config_key }}</NFormItem>
        <NFormItem v-if="isWechatQr" label="二维码图片">
          <div class="qr-upload">
            <input
              ref="qrInput"
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              hidden
              aria-label="选择二维码图片"
              :disabled="saving"
              @change="selectQRFile"
            />
            <NImage
              v-if="qrPreviewUrl"
              :src="qrPreviewUrl"
              alt="首页微信二维码预览"
              width="160"
              height="160"
              object-fit="contain"
            >
              <template #error>图片暂时无法加载，请重新上传</template>
            </NImage>
            <NSpace>
              <NButton :disabled="saving" @click="qrInput?.click()">
                {{ qrFile || form.value ? '替换图片' : '上传二维码' }}
              </NButton>
              <NButton v-if="qrFile || form.value" :disabled="saving" @click="removeQR">移除图片</NButton>
            </NSpace>
            <span>{{ qrFile ? qrFile.name : '支持 PNG、JPG，最大 5 MB，最长边不超过 4096 像素' }}</span>
          </div>
        </NFormItem>
        <NFormItem v-else label="新值" path="value" :rule="{ required: true, message: '请输入配置值' }">
          <NSelect
            v-if="target?.value_type === 'boolean'"
            v-model:value="form.value"
            :options="[
              { label: '启用（true）', value: 'true' },
              { label: '停用（false）', value: 'false' }
            ]"
          />
          <NInput
            v-else
            v-model:value="form.value"
            :type="target?.value_type === 'json' ? 'textarea' : 'text'"
            :rows="target?.value_type === 'json' ? 5 : undefined"
          />
        </NFormItem>
        <NFormItem
          label="变更原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="form.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="saving" @click="visible = false">取消</NButton>
          <NButton type="primary" :loading="saving" :disabled="qrUnchanged" @click="save">保存配置</NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.qr-upload {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.qr-upload > span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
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
  gap: 10px;
  margin-bottom: 16px;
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
:deep(.config-value) {
  display: inline-block;
  max-width: 180px;
  overflow: hidden;
  color: rgb(var(--primary-500-color));
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
