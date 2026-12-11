<script lang="ts" setup>
import { defineAsyncComponent, ref } from 'vue';
import { useBoolean } from '@sa/hooks';
import { $t } from '@/locales';

defineOptions({ name: 'GlobalSearch' });

const SearchModal = defineAsyncComponent(() => import('./components/search-modal.vue'));
const { bool: show, toggle } = useBoolean();
const hasOpened = ref(false);

function handleToggle() {
  hasOpened.value = true;
  toggle();
}
</script>

<template>
  <ButtonIcon :tooltip-content="$t('common.search')" @click="handleToggle">
    <icon-uil-search />
  </ButtonIcon>
  <SearchModal v-if="hasOpened" v-model:show="show" />
</template>

<style lang="scss" scoped></style>
