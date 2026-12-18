<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { FormInst, FormRules } from 'naive-ui';
import {
  fetchAdjustCodingQuota,
  fetchCodingAccountDetail,
  fetchUpdateCodingAccountStatus
} from '@/service/api';

export interface CodingTargetUser {
  id: number;
  user_id: string;
  username: string;
  nickname?: string;
}

const props = defineProps<{
  show: boolean;
  user: CodingTargetUser | null;
}>();

const emit = defineEmits<{
  'update:show': [value: boolean];
  updated: [snapshot: Api.Admin.AdjustCodingQuotaResult];
}>();

const loading = ref(false);
const saving = ref(false);
const statusSaving = ref(false);
const snapshot = ref<Api.Admin.CodingAccountSnapshot | null>(null);
const formRef = ref<FormInst | null>(null);
const statusPanelOpen = ref(false);
const statusReason = ref('');

const form = reactive({
  change_credits: 0,
  plan_name: '',
  reason: ''
});

const quickCreditOptions = [
  { label: '+5 万', value: 50_000 },
  { label: '+20 万', value: 200_000 },
  { label: '+50 万', value: 500_000 },
  { label: '+100 万', value: 1_000_000 },
  { label: '+500 万', value: 5_000_000 }
];

const quickPlanOptions = ['LogicPaw Coding 体验版', 'LogicPaw Coding 内测版', 'LogicPaw Coding 专业版'];

const quickReasonOptions = [
  '内测账号发放 LogicCoding 独立额度',
  '内部联调补充 LogicCoding 测试额度',
  '回收误发的 LogicCoding 测试额度'
];

let loadToken = 0;

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0);
}

const currentBalance = computed(() => (snapshot.value?.initialized ? snapshot.value.balance : 0));
const projectedBalance = computed(() => currentBalance.value + Number(form.change_credits || 0));
const isLocked = computed(() => snapshot.value?.status === 'locked');
const targetStatus = computed<'active' | 'locked'>(() => (isLocked.value ? 'active' : 'locked'));

const statusMeta = computed(() => {
  if (!snapshot.value?.initialized) {
    return { label: '未开通（首次登录送 5 万）', type: 'default' as const };
  }
  if (snapshot.value.status === 'locked') {
    return { label: '已锁定', type: 'error' as const };
  }
  return { label: '正常', type: 'success' as const };
});

const rules: FormRules = {
  change_credits: [
    {
      validator: (_rule, value: number | null) => {
        const delta = Number(value ?? 0);
        const hasPlanChange = Boolean(form.plan_name.trim());
        if (!Number.isInteger(delta)) {
          return new Error('调整额度必须为整数');
        }
        if (delta === 0 && !hasPlanChange) {
          return new Error('请填写非 0 的调整额度，或指定要更新的套餐名称');
        }
        if (delta > 100_000_000 || delta < -100_000_000) {
          return new Error('单次调整范围为 -1 亿至 1 亿');
        }
        if (!snapshot.value?.initialized && delta < 0) {
          return new Error('该用户尚未开通 LogicCoding 账户，无法扣减额度');
        }
        if (snapshot.value?.initialized && currentBalance.value + delta < 0) {
          return new Error('扣减额度不能超过当前可用 Coding 余额');
        }
        return true;
      },
      trigger: ['blur', 'change']
    }
  ],
  plan_name: [
    {
      validator: (_rule, value: string) =>
        [...value.trim()].length <= 80 ? true : new Error('Coding 套餐名称不能超过 80 个字符'),
      trigger: ['blur', 'input']
    }
  ],
  reason: [
    {
      required: true,
      validator: (_rule, value: string) => {
        const length = [...value.trim()].length;
        return length >= 4 && length <= 500 ? true : new Error('请填写 4 至 500 个字的调整原因');
      },
      trigger: ['blur', 'input']
    }
  ]
};

async function loadSnapshot() {
  if (!props.user) return;
  const token = ++loadToken;
  loading.value = true;
  snapshot.value = null;
  try {
    const { data } = await fetchCodingAccountDetail(props.user.id);
    if (token !== loadToken || !props.show) return;
    if (data) snapshot.value = data;
  } finally {
    if (token === loadToken) loading.value = false;
  }
}

watch(
  () => [props.show, props.user?.id] as const,
  ([visible]) => {
    if (!visible) {
      loadToken += 1;
      return;
    }
    form.change_credits = 0;
    form.plan_name = '';
    form.reason = '';
    statusPanelOpen.value = false;
    statusReason.value = '';
    formRef.value?.restoreValidation();
    void loadSnapshot();
  },
  { immediate: true }
);

function closeModal() {
  if (saving.value || statusSaving.value) return;
  emit('update:show', false);
}

async function submitAdjust() {
  if (saving.value || !props.user) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    const { data, error } = await fetchAdjustCodingQuota(props.user.id, {
      change_credits: Number(form.change_credits || 0),
      plan_name: form.plan_name.trim() || undefined,
      reason: form.reason.trim()
    });
    if (error || !data) return;
    window.$message?.success(`Coding 额度已更新，当前可用 ${formatNumber(data.balance)}`);
    emit('updated', data);
    emit('update:show', false);
  } finally {
    saving.value = false;
  }
}

async function submitStatusChange() {
  if (statusSaving.value || !props.user) return;
  const trimmed = statusReason.value.trim();
  if ([...trimmed].length < 4 || [...trimmed].length > 500) {
    window.$message?.warning('请填写 4 至 500 个字的账户状态变更原因');
    return;
  }
  statusSaving.value = true;
  try {
    const { data, error } = await fetchUpdateCodingAccountStatus(props.user.id, {
      status: targetStatus.value,
      reason: trimmed
    });
    if (error || !data) return;
    window.$message?.success(targetStatus.value === 'locked' ? 'Coding 账户已冻结' : 'Coding 账户已解封');
    statusReason.value = '';
    statusPanelOpen.value = false;
    emit('updated', data);
    await loadSnapshot();
  } finally {
    statusSaving.value = false;
  }
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    title="配置 LogicCoding 独立额度"
    style="width: 620px; max-width: calc(100vw - 32px)"
    :closable="!saving && !statusSaving"
    :mask-closable="!saving && !statusSaving"
    :close-on-esc="!saving && !statusSaving"
    @update:show="
      value => {
        if (!value) closeModal();
      }
    "
  >
    <NSpin :show="loading">
      <NAlert type="info" :bordered="false" class="mb-16px">
        LogicCoding 额度与论文写作字符完全独立（当前仅限后台内测配置，前台暂未开放）。正数补发、负数扣减；对未开通账户首次发放时将直接按本次额度建账，操作同步记入
        Coding 流水与管理员审计。
      </NAlert>

      <div v-if="user" class="summary-card">
        <div class="summary-head">
          <div>
            <strong>{{ user.nickname || user.username }}</strong>
            <span>@{{ user.username }} · {{ user.user_id }}</span>
          </div>
          <NTag :type="statusMeta.type" size="small" :bordered="false">{{ statusMeta.label }}</NTag>
        </div>

        <div class="summary-metrics">
          <div>
            <span>当前可用 Coding 额度</span>
            <strong class="numeric">{{ formatNumber(currentBalance) }}</strong>
          </div>
          <div>
            <span>累计发放</span>
            <strong class="numeric">{{ formatNumber(snapshot?.total_granted || 0) }}</strong>
          </div>
          <div>
            <span>累计消耗</span>
            <strong class="numeric">{{ formatNumber(snapshot?.total_consumed || 0) }}</strong>
          </div>
          <div>
            <span>当前 Coding 套餐</span>
            <strong>{{ snapshot?.plan_name || '未初始化' }}</strong>
          </div>
        </div>

        <NAlert v-if="isLocked && snapshot?.lock_reason" type="error" :bordered="false" class="mt-12px">
          锁定原因：{{ snapshot.lock_reason }}
        </NAlert>
      </div>

      <NForm ref="formRef" :model="form" :rules="rules" label-placement="top" :disabled="saving">
        <NFormItem label="快捷增额" :show-feedback="false" class="mb-12px">
          <NSpace :size="8" wrap>
            <NButton
              v-for="item in quickCreditOptions"
              :key="item.value"
              size="tiny"
              secondary
              type="primary"
              @click="form.change_credits = item.value"
            >
              {{ item.label }}
            </NButton>
          </NSpace>
        </NFormItem>

        <NFormItem label="变动额度（正数补发，负数扣减）" path="change_credits">
          <div class="credit-input-row">
            <NInputNumber
              v-model:value="form.change_credits"
              :min="-100000000"
              :max="100000000"
              :precision="0"
              :step="50000"
              class="flex-1"
            />
            <span class="preview-balance" :class="{ invalid: projectedBalance < 0 }">
              预计余额：{{ formatNumber(projectedBalance) }}
            </span>
          </div>
        </NFormItem>

        <NFormItem label="Coding 套餐名称（选填，留空保持不变）" path="plan_name">
          <div class="plan-input-group">
            <NInput
              v-model:value="form.plan_name"
              :maxlength="80"
              clearable
              placeholder="例如：LogicPaw Coding 内测版"
            />
            <NSpace :size="6" wrap class="mt-6px">
              <NButton
                v-for="preset in quickPlanOptions"
                :key="preset"
                size="tiny"
                quaternary
                @click="form.plan_name = preset"
              >
                {{ preset }}
              </NButton>
            </NSpace>
          </div>
        </NFormItem>

        <NFormItem label="调整原因" path="reason">
          <div class="w-full">
            <NInput
              v-model:value="form.reason"
              type="textarea"
              :rows="2"
              :maxlength="500"
              placeholder="至少 4 个字，例如：内测账号发放 LogicCoding 独立额度"
            />
            <NSpace :size="6" wrap class="mt-6px">
              <NButton
                v-for="preset in quickReasonOptions"
                :key="preset"
                size="tiny"
                quaternary
                @click="form.reason = preset"
              >
                {{ preset }}
              </NButton>
            </NSpace>
          </div>
        </NFormItem>
      </NForm>

      <div class="status-box">
        <div class="status-box-head">
          <div>
            <strong>Coding 账户状态控制</strong>
            <span>{{ isLocked ? '当前已锁定，解封后可恢复使用 LogicCoding。' : '冻结后会立即令该用户的 LogicCoding 令牌失效。' }}</span>
          </div>
          <NButton
            size="tiny"
            secondary
            :type="isLocked ? 'success' : 'error'"
            @click="statusPanelOpen = !statusPanelOpen"
          >
            {{ statusPanelOpen ? '收起' : isLocked ? '去解封' : '冻结账户' }}
          </NButton>
        </div>

        <div v-if="statusPanelOpen" class="status-box-body">
          <NInput
            v-model:value="statusReason"
            type="textarea"
            :rows="2"
            :maxlength="500"
            :placeholder="isLocked ? '请填写解封原因（至少 4 个字）' : '请填写冻结原因（至少 4 个字）'"
          />
          <NSpace justify="end" class="mt-10px">
            <NButton
              size="small"
              :type="isLocked ? 'success' : 'error'"
              :loading="statusSaving"
              @click="submitStatusChange"
            >
              {{ isLocked ? '确认解封 Coding 账户' : '确认冻结 Coding 账户' }}
            </NButton>
          </NSpace>
        </div>
      </div>
    </NSpin>

    <template #footer>
      <NSpace justify="end">
        <NButton :disabled="saving || statusSaving" @click="closeModal">取消</NButton>
        <NButton type="primary" :loading="saving" :disabled="loading || statusSaving" @click="submitAdjust">
          确认更新额度
        </NButton>
      </NSpace>
    </template>
  </NModal>
</template>

<style scoped>
.summary-card {
  margin-bottom: 16px;
  padding: 14px;
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
}
.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.summary-head strong {
  display: block;
  font-size: 14px;
}
.summary-head span {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.summary-metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
.summary-metrics div {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--n-color-embedded);
}
.summary-metrics span {
  display: block;
  margin-bottom: 4px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.summary-metrics strong {
  font-size: 14px;
}
.numeric {
  font-variant-numeric: tabular-nums;
}
.credit-input-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}
.preview-balance {
  white-space: nowrap;
  color: var(--n-text-color-2);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.preview-balance.invalid {
  color: var(--n-error-color);
  font-weight: 600;
}
.plan-input-group {
  width: 100%;
}
.status-box {
  margin-top: 8px;
  padding: 12px 14px;
  border: 1px dashed var(--n-border-color);
  border-radius: 10px;
}
.status-box-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.status-box-head strong {
  display: block;
  font-size: 12px;
}
.status-box-head span {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.status-box-body {
  margin-top: 10px;
}
</style>
