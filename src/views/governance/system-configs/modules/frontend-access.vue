<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { fetchFrontendAccess, saveFrontendAccess } from '@/service/api/frontend-access';
import { useAuthStore } from '@/store/modules/auth';

const auth = useAuthStore();
const allowed = computed(() => auth.isLogin && auth.userInfo.roles.includes('R_SUPER'));
let disposed = false;
const form = reactive({ enabled: false, password: '', version: 0 });
const reason = ref('');
const loading = ref(false);
const saving = ref(false);
const loaded = ref(false);
const error = ref('');
const published = ref(false);
const snapshot = ref('');
const dirty = computed(() => JSON.stringify(form) !== snapshot.value);

function clearSecret() {
  form.password = '';
  snapshot.value = '';
  loaded.value = false;
}

async function load() {
  if (!allowed.value || loading.value) return;
  loading.value = true;
  error.value = '';
  clearSecret();
  try {
    const { data, error: failure } = await fetchFrontendAccess();
    if (disposed || !allowed.value) return;
    if (failure || !data) {
      error.value = '访问验证设置加载失败，请重试。';
      return;
    }
    Object.assign(form, { enabled: data.enabled, password: data.password, version: data.version });
    published.value = data.enabled;
    snapshot.value = JSON.stringify(form);
    loaded.value = true;
  } catch {
    error.value = '访问验证设置加载失败，请重试。';
  } finally {
    loading.value = false;
  }
}

function generatePassword() {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  form.password = Array.from(random, n => alphabet[n & 63]).join('');
}

async function copyPassword() {
  try {
    await navigator.clipboard.writeText(form.password);
    window.$message?.success('访问密码已复制');
  } catch {
    window.$message?.warning('复制失败，请选中密码手动复制');
  }
}

async function save() {
  if (!allowed.value || !loaded.value || !dirty.value || saving.value) return;
  if (reason.value.trim().length < 4 || reason.value.trim().length > 500) {
    window.$message?.warning('请填写 4–500 字的变更原因');
    return;
  }
  if (
    (form.enabled || form.password) &&
    (!/^[\x20-\x7e]{24,72}$/.test(form.password) || form.password.trim() !== form.password)
  ) {
    window.$message?.warning('密码须为 24–72 位英文、数字或符号，首尾不能有空格；也可以直接生成随机密码');
    return;
  }
  saving.value = true;
  try {
    const { data, error: failure } = await saveFrontendAccess({ ...form }, reason.value.trim());
    if (disposed || !allowed.value) return;
    if (failure || !data) return;
    Object.assign(form, { enabled: data.enabled, password: data.password, version: data.version });
    published.value = data.enabled;
    snapshot.value = JSON.stringify(form);
    reason.value = '';
    window.$message?.success('访问验证设置已保存');
  } catch {
    window.$message?.error('访问验证设置保存失败，请重试');
  } finally {
    saving.value = false;
  }
}

watch(allowed, value => {
  if (!value) clearSecret();
  else void load();
});
onMounted(load);
onUnmounted(() => {
  disposed = true;
  clearSecret();
});
</script>

<template>
  <NCard v-if="allowed" title="前端访问验证" :bordered="false">
    <template #header-extra>
      <NSpace align="center">
        <NTag v-if="loaded" :type="published ? 'warning' : 'default'">{{ published ? '已启用' : '已关闭' }}</NTag>
        <NButton size="small" :loading="loading" :disabled="saving" @click="load">刷新</NButton>
      </NSpace>
    </template>
    <NAlert v-if="error" type="error" class="mb-16px">{{ error }}</NAlert>
    <p class="description">开启后，访问官网和编辑器需先输入账号和密码。仅超级管理员可查看或修改此处密码。</p>
    <NForm label-placement="top" :disabled="loading || saving || !loaded">
      <NFormItem label="启用访问验证">
        <NSwitch v-model:value="form.enabled">
          <template #checked>启用</template>
          <template #unchecked>关闭</template>
        </NSwitch>
      </NFormItem>
      <NFormItem label="访问账号"><NInput value="preview" readonly /></NFormItem>
      <NFormItem label="访问密码">
        <div class="password-field">
          <NInput
            v-model:value="form.password"
            type="text"
            autocomplete="off"
            :maxlength="72"
            placeholder="生成随机密码或填写至少 24 位密码"
          />
          <NSpace>
            <NButton :disabled="!form.password || !loaded || saving" @click="copyPassword">复制密码</NButton>
            <NButton :disabled="!loaded || saving" @click="generatePassword">生成随机密码</NButton>
          </NSpace>
        </div>
      </NFormItem>
      <NFormItem label="变更原因">
        <NInput v-model:value="reason" :maxlength="500" placeholder="填写至少 4 字的变更原因" />
      </NFormItem>
    </NForm>
    <NSpace align="center">
      <NButton type="primary" :loading="saving" :disabled="!loaded || !dirty || loading" @click="save">
        保存设置
      </NButton>
      <span v-if="loaded" class="description">
        {{ dirty ? '有未保存修改，保存后生效' : `已保存 · v${form.version}` }}
      </span>
    </NSpace>
  </NCard>
</template>

<style scoped>
.description {
  margin: 0 0 16px;
  color: var(--n-text-color-3, #64748b);
  font-size: 13px;
}
.password-field {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}
</style>
