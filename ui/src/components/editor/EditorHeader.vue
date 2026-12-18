<script setup lang="ts">
import { computed } from 'vue'
import { VButton, VTag } from '@halo-dev/components'
import IconArrowLeft from '~icons/mingcute/arrow-left-line'
import IconUndo from '~icons/mingcute/back-line'
import IconRedo from '~icons/mingcute/forward-line'
import IconSettings from '~icons/mingcute/settings-3-line'
import IconHistory from '~icons/mingcute/history-line'
import IconExternal from '~icons/mingcute/external-link-line'
import IconSave from '~icons/mingcute/save-2-line'
import IconRocket from '~icons/mingcute/rocket-line'
import type { PageSummary } from '../../api/generated'
import type { PageWrites } from '../../composables/usePageWrites'
import PublishPagePopper from '../PublishPagePopper.vue'

const props = defineProps<{
  page?: PageSummary
  title: string
  busy: boolean
  locked: boolean
  dirty: boolean
  valid: boolean
  canUndo: boolean
  canRedo: boolean
  ready: boolean
  publicUrl: string
  scripted: boolean
  writes: PageWrites
}>()
const emit = defineEmits<{
  back: []
  undo: []
  redo: []
  settings: []
  history: []
  preview: []
  save: []
  publish: []
  'open-public': []
}>()

const status = computed(() => {
  const page = props.page
  if (page?.publishedRevision) {
    return page.hasUnpublishedChanges
      ? { color: 'warning' as const, text: '发布：有未发布修改' }
      : { color: 'success' as const, text: '发布：已发布' }
  }
  return { color: 'neutral' as const, text: '发布：未发布' }
})
</script>

<template>
  <header
    class="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-surface px-3 py-1.5 md:h-12 md:flex-nowrap md:py-0"
  >
    <VButton size="sm" variant="ghost" label="返回页面列表" @click="emit('back')">
      <template #icon><IconArrowLeft class="text-base" /></template>
    </VButton>
    <div class="min-w-0">
      <h1 class="max-w-56 truncate text-sm font-semibold leading-5" :title="title">{{ title }}</h1>
    </div>
    <VTag
      v-if="page"
      class="ml-1 shrink-0"
      size="md"
      variant="soft"
      :color="status.color"
      rounded
    >
      {{ status.text }}
    </VTag>
    <button
      v-if="publicUrl"
      type="button"
      class="apb-chip max-w-44 shrink-0 bg-primary-soft text-primary-strong hover:bg-primary/15"
      v-tooltip="`打开公开页面：${publicUrl}`"
      @click="emit('open-public')"
    >
      <IconExternal class="shrink-0 text-xs" />
      <span class="truncate">/{{ page?.slug }}</span>
    </button>
    <div
      v-if="page && ready"
      class="ml-auto flex max-w-full items-center gap-1 overflow-x-auto max-md:w-full"
    >
      <VButton
        size="sm"
        variant="ghost"
        label="撤销（⌘/Ctrl Z）"
        :disabled="locked || !canUndo"
        @click="emit('undo')"
      >
        <template #icon><IconUndo class="text-base" /></template>
      </VButton>
      <VButton
        size="sm"
        variant="ghost"
        label="重做（⌘/Ctrl Shift Z）"
        :disabled="locked || !canRedo"
        @click="emit('redo')"
      >
        <template #icon><IconRedo class="text-base" /></template>
      </VButton>
      <span class="mx-1 h-4 w-px bg-border" />
      <VButton
        size="sm"
        variant="ghost"
        label="页面设置"
        :disabled="locked"
        @click="emit('settings')"
      >
        <template #icon><IconSettings class="text-base" /></template>
      </VButton>
      <VButton
        size="sm"
        variant="ghost"
        label="历史版本"
        :disabled="locked"
        @click="emit('history')"
      >
        <template #icon><IconHistory class="text-base" /></template>
      </VButton>
      <VButton
        size="sm"
        variant="ghost"
        label="预览（新窗口）"
        :disabled="locked"
        @click="emit('preview')"
      >
        <template #icon><IconExternal class="text-base" /></template>
      </VButton>
      <span class="mx-1 h-4 w-px bg-border" />
      <VButton
        size="md"
        color="neutral"
        :loading="busy"
        :disabled="locked || !dirty || !valid"
        @click="emit('save')"
      >
        <template #icon><IconSave class="text-sm" /></template>
        保存
      </VButton>
      <PublishPagePopper
        v-if="!page.publishedRevision"
        :name="page.name"
        :title="page.title"
        :slug="page.slug"
        :version="page.version"
        :disabled="locked || dirty || !valid"
        :scripted="scripted"
        :writes="writes"
      >
        <VButton color="primary" :disabled="locked || dirty || !valid">
          <template #icon><IconRocket class="text-sm" /></template>
          发布
        </VButton>
      </PublishPagePopper>
      <VButton
        v-else
        color="primary"
        :disabled="locked || dirty || !valid || busy"
        @click="emit('publish')"
      >
        <template #icon><IconRocket class="text-sm" /></template>
        更新发布
      </VButton>
    </div>
  </header>
</template>
