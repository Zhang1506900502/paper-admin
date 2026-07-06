<script setup lang="ts">
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NPopconfirm, NSpace, NTag } from 'naive-ui';
import {
  fetchGetTeamList,
  fetchCreateTeam,
  fetchGetTeamMembers,
  fetchInviteTeamMember,
  fetchRemoveTeamMember,
  fetchLeaveTeam
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'TeamManage' });

const authStore = useAuthStore();

// ---- 团队列表 ----
const teams = ref<Api.Team.TeamInfo[]>([]);
const listLoading = ref(false);

async function loadTeams() {
  listLoading.value = true;
  const { data } = await fetchGetTeamList();
  if (data) teams.value = data;
  listLoading.value = false;
}

loadTeams();

// ---- 创建团队 ----
const createVisible = ref(false);
const createLoading = ref(false);
const createFormRef = ref<FormInst | null>(null);
const createForm = reactive({ team_name: '', description: '' });

async function handleCreateTeam() {
  await createFormRef.value?.validate();
  createLoading.value = true;
  const { error } = await fetchCreateTeam({ team_name: createForm.team_name, description: createForm.description || undefined });
  createLoading.value = false;
  if (!error) {
    window.$message?.success('团队创建成功');
    createVisible.value = false;
    createForm.team_name = '';
    createForm.description = '';
    await loadTeams();
  }
}

// ---- 团队详情抽屉 ----
const drawerVisible = ref(false);
const currentTeam = ref<Api.Team.TeamInfo | null>(null);
const members = ref<Api.Team.TeamMember[]>([]);
const membersLoading = ref(false);

async function openTeamDetail(team: Api.Team.TeamInfo) {
  currentTeam.value = team;
  drawerVisible.value = true;
  membersLoading.value = true;
  const { data } = await fetchGetTeamMembers(team.team_id);
  if (data) members.value = data;
  membersLoading.value = false;
}

// ---- 邀请成员 ----
const inviteVisible = ref(false);
const inviteLoading = ref(false);
const inviteFormRef = ref<FormInst | null>(null);
const inviteForm = reactive({ username: '', role: 'member' });

async function handleInvite() {
  await inviteFormRef.value?.validate();
  if (!currentTeam.value) return;
  inviteLoading.value = true;
  const { error } = await fetchInviteTeamMember({
    team_id: currentTeam.value.team_id,
    username: inviteForm.username,
    role: inviteForm.role
  });
  inviteLoading.value = false;
  if (!error) {
    window.$message?.success('邀请成功');
    inviteVisible.value = false;
    inviteForm.username = '';
    await openTeamDetail(currentTeam.value);
  }
}

// ---- 移除成员 ----
async function handleRemoveMember(member: Api.Team.TeamMember) {
  if (!currentTeam.value) return;
  const { error } = await fetchRemoveTeamMember(currentTeam.value.team_id, member.user_id);
  if (!error) {
    window.$message?.success('已移除成员');
    await openTeamDetail(currentTeam.value);
  }
}

// ---- 退出团队 ----
async function handleLeaveTeam(team: Api.Team.TeamInfo) {
  const { error } = await fetchLeaveTeam(team.team_id);
  if (!error) {
    window.$message?.success('已退出团队');
    await loadTeams();
  }
}

// ---- 团队列表列定义 ----
const teamColumns: DataTableColumns<Api.Team.TeamInfo> = [
  { title: '团队名称', key: 'team_name' },
  { title: '描述', key: 'description', ellipsis: { tooltip: true } },
  { title: '成员数', key: 'member_count', width: 80 },
  {
    title: '创建时间',
    key: 'create_time',
    width: 180,
    render: row => row.create_time ? new Date(row.create_time).toLocaleString() : '-'
  },
  {
    title: '操作',
    key: 'actions',
    width: 180,
    render(row) {
      return h(NSpace, {}, {
        default: () => [
          h(NButton, { size: 'small', onClick: () => openTeamDetail(row) }, { default: () => '详情' }),
          h(NPopconfirm, { onPositiveClick: () => handleLeaveTeam(row) }, {
            trigger: () => h(NButton, { size: 'small', type: 'error' }, { default: () => '退出' }),
            default: () => '确认退出该团队？'
          })
        ]
      });
    }
  }
];

// ---- 成员列表列定义 ----
const memberColumns: DataTableColumns<Api.Team.TeamMember> = [
  {
    title: '用户名',
    key: 'username',
    render: row => row.nickname ? `${row.nickname} (${row.username})` : row.username
  },
  {
    title: '角色',
    key: 'role',
    width: 80,
    render(row) {
      const typeMap: Record<string, 'success' | 'warning' | 'default'> = {
        owner: 'success',
        admin: 'warning',
        member: 'default'
      };
      const labelMap: Record<string, string> = { owner: '拥有者', admin: '管理员', member: '成员' };
      return h(NTag, { type: typeMap[row.role] || 'default', size: 'small' }, { default: () => labelMap[row.role] || row.role });
    }
  },
  {
    title: '加入时间',
    key: 'join_time',
    width: 160,
    render: row => row.join_time ? new Date(row.join_time).toLocaleString() : '-'
  },
  {
    title: '操作',
    key: 'actions',
    width: 100,
    render(row) {
      if (row.role === 'owner' || row.username === authStore.userInfo.userName) return null;
      return h(NPopconfirm, { onPositiveClick: () => handleRemoveMember(row) }, {
        trigger: () => h(NButton, { size: 'small', type: 'error' }, { default: () => '移除' }),
        default: () => `确认移除 ${row.username}？`
      });
    }
  }
];
</script>

<template>
  <NSpace vertical :size="16">
    <!-- 我的团队 -->
    <NCard :bordered="false" class="card-wrapper">
      <template #header>
        <span>我的团队</span>
      </template>
      <template #header-extra>
        <NButton type="primary" size="small" @click="createVisible = true">
          <template #icon>
            <SvgIcon icon="mdi:plus" />
          </template>
          创建团队
        </NButton>
      </template>

      <NDataTable
        :columns="teamColumns"
        :data="teams"
        :loading="listLoading"
        :pagination="{ pageSize: 10 }"
        size="small"
      />
    </NCard>

    <!-- 创建团队弹窗 -->
    <NModal v-model:show="createVisible" title="创建团队" preset="card" style="width: 440px">
      <NForm ref="createFormRef" :model="createForm" label-placement="left" label-width="70px">
        <NFormItem
          label="团队名称"
          path="team_name"
          :rule="{ required: true, message: '请输入团队名称', trigger: 'blur' }"
        >
          <NInput v-model:value="createForm.team_name" placeholder="请输入团队名称" />
        </NFormItem>
        <NFormItem label="描述" path="description">
          <NInput v-model:value="createForm.description" type="textarea" :rows="3" placeholder="团队描述（可选）" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="createVisible = false">取消</NButton>
          <NButton type="primary" :loading="createLoading" @click="handleCreateTeam">创建</NButton>
        </NSpace>
      </template>
    </NModal>

    <!-- 团队详情抽屉 -->
    <NDrawer v-model:show="drawerVisible" :width="560" placement="right">
      <NDrawerContent :title="currentTeam?.team_name" closable>
        <NSpace vertical :size="16">
          <!-- 团队信息 -->
          <NDescriptions label-placement="left" :column="1" size="small">
            <NDescriptionsItem label="团队 ID">{{ currentTeam?.team_id }}</NDescriptionsItem>
            <NDescriptionsItem label="描述">{{ currentTeam?.description || '-' }}</NDescriptionsItem>
            <NDescriptionsItem label="成员数">{{ currentTeam?.member_count }}</NDescriptionsItem>
            <NDescriptionsItem label="创建时间">
              {{ currentTeam?.create_time ? new Date(currentTeam.create_time).toLocaleString() : '-' }}
            </NDescriptionsItem>
          </NDescriptions>

          <NDivider />

          <!-- 成员列表 -->
          <div class="flex items-center justify-between mb-8px">
            <span class="font-medium">成员列表</span>
            <NButton size="small" type="primary" @click="inviteVisible = true">邀请成员</NButton>
          </div>
          <NDataTable
            :columns="memberColumns"
            :data="members"
            :loading="membersLoading"
            size="small"
          />
        </NSpace>
      </NDrawerContent>
    </NDrawer>

    <!-- 邀请成员弹窗 -->
    <NModal v-model:show="inviteVisible" title="邀请成员" preset="card" style="width: 400px">
      <NForm ref="inviteFormRef" :model="inviteForm" label-placement="left" label-width="70px">
        <NFormItem
          label="用户名"
          path="username"
          :rule="{ required: true, message: '请输入用户名', trigger: 'blur' }"
        >
          <NInput v-model:value="inviteForm.username" placeholder="请输入对方用户名" />
        </NFormItem>
        <NFormItem label="角色" path="role">
          <NSelect
            v-model:value="inviteForm.role"
            :options="[
              { label: '成员', value: 'member' },
              { label: '管理员', value: 'admin' }
            ]"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="inviteVisible = false">取消</NButton>
          <NButton type="primary" :loading="inviteLoading" @click="handleInvite">邀请</NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped></style>
