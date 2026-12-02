<script setup lang="ts">
import { computed } from 'vue'
import { VButton } from '@halo-dev/components'
import IconArrowLeft from '~icons/mingcute/arrow-left-line'
import IconUndo from '~icons/mingcute/back-line'
import IconRedo from '~icons/mingcute/forward-line'
import IconSettings from '~icons/mingcute/settings-3-line'
import IconHistory from '~icons/mingcute/history-line'
import IconExternal from '~icons/mingcute/external-link-line'
import IconSave from '~icons/mingcute/save-2-line'
import IconRocket from '~icons/mingcute/rocket-line'
import IconSpinner from '~icons/mingcute/loading-line'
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
      ? { chip: 'bg-amber-50 text-amber-700', text: '发布：有未发布修改' }
      : { chip: 'bg-emerald-50 text-emerald-700', text: '发布：已发布' }
  }
  return { chip: 'bg-gray-100 text-gray-600', text: '发布：未发布' }
})
</script>

<template>
  <header
    class="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-gray-200 bg-white px-3 py-1.5 md:h-12 md:flex-nowrap md:py-0"
  >
    <VButton size="sm" variant="ghost" label="返回页面列表" @click="emit('back')">
      <template #icon><IconArrowLeft class="text-base" /></template>
    </VButton>
    <div class="min-w-0">
      <h1 class="max-w-56 truncate text-sm font-semibold leading-5" :title="title">{{ title }}</h1>
    </div>
    <span v-if="page" class="apb-chip ml-1 shrink-0" :class="status.chip">
      {{ status.text }}
    </span>
    <button
      v-if="publicUrl"
      type="button"
      class="apb-chip max-w-44 shrink-0 bg-blue-50 text-blue-700 hover:bg-blue-100"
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
      <span class="mx-1 h-4 w-px bg-gray-200" />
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
      <span class="mx-1 h-4 w-px bg-gray-200" />
      <button
        type="button"
        class="apb-btn-outline"
        :disabled="locked || !dirty || !valid"
        @click="emit('save')"
      >
        <IconSpinner v-if="busy" class="animate-spin text-sm" />
        <IconSave v-else class="text-sm" />
        保存
      </button>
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
        <button type="button" class="apb-btn-primary" :disabled="locked || dirty || !valid">
          <IconRocket class="text-sm" />
          发布
        </button>
      </PublishPagePopper>
      <button
        v-else
        type="button"
        class="apb-btn-primary"
        :disabled="locked || dirty || !valid || busy"
        @click="emit('publish')"
      >
        <IconRocket class="text-sm" />
        更新发布
      </button>
    </div>
  </header>
</template>
