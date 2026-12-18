<script setup lang="ts">
import { useRouter } from 'vue-router'
import { VButton, VPageHeader, VPageShell } from '@halo-dev/components'
import IconArrowLeft from '~icons/mingcute/arrow-left-line'
import CreatePagePanel from '../components/create/CreatePagePanel.vue'
import IconFileAi from '~icons/tabler/file-ai'

const router = useRouter()
</script>

<template>
  <VPageShell>
    <template #header>
      <VPageHeader title="新建页面">
        <template #icon><IconFileAi /></template>
        <template #actions>
          <VButton variant="ghost" @click="router.push({ name: 'AiPageBuilderPages' })">
            <template #icon><IconArrowLeft /></template>
            返回列表
          </VButton>
        </template>
      </VPageHeader>
    </template>
    <CreatePagePanel autofocus class="py-10" />
  </VPageShell>
</template>
