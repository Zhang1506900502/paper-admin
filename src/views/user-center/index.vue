<script setup lang="ts">
import { reactive, ref } from 'vue';
import type { FormInst, FormRules } from 'naive-ui';
import { useAuthStore } from '@/store/modules/auth';
import { fetchUpdateUserInfo, fetchChangePassword } from '@/service/api';

defineOptions({ name: 'UserCenter' });

const authStore = useAuthStore();

// --- 管理员资料 ---
const profileForm = reactive({
  nickname: authStore.userInfo.nickname || '',
  email: authStore.userInfo.email || '',
  phone: authStore.userInfo.phone || ''
});

const profileLoading = ref(false);
const profileFormRef = ref<FormInst | null>(null);

async function handleSaveProfile() {
  await profileFormRef.value?.validate();
  profileLoading.value = true;
  const { error } = await fetchUpdateUserInfo({
    nickname: profileForm.nickname.trim(),
    email: profileForm.email.trim(),
    phone: profileForm.phone.trim()
  });
  profileLoading.value = false;
  if (!error) {
    window.$message?.success('个人信息更新成功');
    await authStore.initUserInfo();
  }
}

// --- 修改密码 ---
const pwdForm = reactive({ old_password: '', new_password: '', confirm_password: '' });
const pwdLoading = ref(false);
const pwdFormRef = ref<FormInst | null>(null);

const pwdRules: FormRules = {
  old_password: [{ required: true, message: '请输入当前密码', trigger: 'blur' }],
  new_password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 8, max: 64, message: '密码长度 8-64 位', trigger: 'blur' }
  ],
  confirm_password: [
    { required: true, message: '请确认新密码', trigger: 'blur' },
    {
      validator: (_rule, value) => value === pwdForm.new_password,
      message: '两次密码不一致',
      trigger: 'blur'
    }
  ]
};

async function handleChangePassword() {
  await pwdFormRef.value?.validate();
  pwdLoading.value = true;
  const { error } = await fetchChangePassword({
    old_password: pwdForm.old_password,
    new_password: pwdForm.new_password
  });
  pwdLoading.value = false;
  if (!error) {
    window.$message?.success('密码修改成功，请重新登录');
    pwdForm.old_password = '';
    pwdForm.new_password = '';
    pwdForm.confirm_password = '';
    await authStore.resetStore();
  }
}
</script>

<template>
  <NSpace vertical :size="16">
    <!-- 管理员资料 -->
    <NCard title="管理员资料" :bordered="false" class="card-wrapper">
      <NGrid cols="1 m:2" :x-gap="24" :y-gap="0" responsive="screen">
        <NGi>
          <!-- 用户信息展示 -->
          <NDescriptions label-placement="left" :column="1" class="mb-16px">
            <NDescriptionsItem label="用户名">
              {{ authStore.userInfo.userName }}
            </NDescriptionsItem>
            <NDescriptionsItem label="昵称">
              {{ authStore.userInfo.nickname || '-' }}
            </NDescriptionsItem>
            <NDescriptionsItem label="邮箱">
              {{ authStore.userInfo.email || '-' }}
            </NDescriptionsItem>
            <NDescriptionsItem label="手机">
              {{ authStore.userInfo.phone || '-' }}
            </NDescriptionsItem>
          </NDescriptions>

          <!-- 编辑表单 -->
          <NForm ref="profileFormRef" :model="profileForm" label-placement="left" label-width="60px">
            <NFormItem label="昵称" path="nickname">
              <NInput v-model:value="profileForm.nickname" placeholder="请输入昵称" />
            </NFormItem>
            <NFormItem label="邮箱" path="email">
              <NInput v-model:value="profileForm.email" placeholder="请输入邮箱" />
            </NFormItem>
            <NFormItem label="手机" path="phone">
              <NInput v-model:value="profileForm.phone" placeholder="请输入手机号" />
            </NFormItem>
            <NFormItem>
              <NButton type="primary" :loading="profileLoading" @click="handleSaveProfile">保存修改</NButton>
            </NFormItem>
          </NForm>
        </NGi>

        <NGi>
          <!-- 账户信息 -->
          <NCard size="small" title="账户信息" embedded>
            <NDescriptions label-placement="left" :column="1">
              <NDescriptionsItem label="管理员 ID">
                {{ authStore.userInfo.userId }}
              </NDescriptionsItem>
            </NDescriptions>
          </NCard>
        </NGi>
      </NGrid>
    </NCard>

    <!-- 修改密码卡片 -->
    <NCard title="修改密码" :bordered="false" class="card-wrapper">
      <NForm
        ref="pwdFormRef"
        :model="pwdForm"
        :rules="pwdRules"
        label-placement="left"
        label-width="80px"
        style="max-width: 420px"
      >
        <NFormItem label="当前密码" path="old_password">
          <NInput
            v-model:value="pwdForm.old_password"
            type="password"
            show-password-on="click"
            placeholder="请输入当前密码"
          />
        </NFormItem>
        <NFormItem label="新密码" path="new_password">
          <NInput
            v-model:value="pwdForm.new_password"
            type="password"
            show-password-on="click"
            placeholder="请输入新密码（8-64位）"
          />
        </NFormItem>
        <NFormItem label="确认密码" path="confirm_password">
          <NInput
            v-model:value="pwdForm.confirm_password"
            type="password"
            show-password-on="click"
            placeholder="请再次输入新密码"
          />
        </NFormItem>
        <NFormItem>
          <NButton type="primary" :loading="pwdLoading" @click="handleChangePassword">确认修改</NButton>
        </NFormItem>
      </NForm>
    </NCard>
  </NSpace>
</template>

<style scoped></style>
