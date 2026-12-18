<script setup lang="ts">
import type { Component } from 'vue'
import { VButton, VSegmentedControl, VTag } from '@halo-dev/components'
import IconRefresh from '~icons/mingcute/refresh-2-line'
import IconEdit from '~icons/mingcute/edit-2-line'
import IconCode from '~icons/mingcute/code-line'
import IconPlay from '~icons/mingcute/play-line'
import IconDesktop from '~icons/mingcute/computer-line'
import IconMobile from '~icons/mingcute/cellphone-line'
import IconTablet from '~icons/mingcute/pad-line'
import type { PreviewDevice } from '../../editor/preview-canvas'

defineProps<{
  locked: boolean
  saving: boolean
  dirty: boolean
  scripted: boolean
  hasStreamPreview: boolean
  rootStateCount: number
  previewModeIcon: { icon: Component; title: string }
  themeName?: string
  themeLayout: boolean
}>()
const emit = defineEmits<{ refresh: []; 'cycle-preview-mode': []; settings: [] }>()
const view = defineModel<'visual' | 'source' | 'runtime'>('view', { required: true })
const device = defineModel<PreviewDevice>('device', { required: true })

const viewOptions = [
  { value: 'visual', label: '编辑', icon: IconEdit },
  { value: 'source', label: '源码', icon: IconCode },
  { value: 'runtime', label: '运行', icon: IconPlay },
] as const
const deviceOptions = [
  { value: 'desktop', icon: IconDesktop, ariaLabel: '桌面 1280px' },
  { value: 'tablet', icon: IconTablet, ariaLabel: '平板 768px' },
  { value: 'mobile', icon: IconMobile, ariaLabel: '手机 390px' },
] as const
</script>

<template>
  <div
    class="apb-canvas-toolbar flex shrink-0 items-center gap-2 border-b border-border bg-surface px-3 xl:h-11"
  >
    <VSegmentedControl
      v-model="view"
      :options="viewOptions"
      :disabled="locked"
      size="sm"
      aria-label="编辑视图"
    />
    <VTag
      size="md"
      variant="soft"
      :color="saving ? 'info' : dirty ? 'warning' : 'success'"
      class="shrink-0"
      rounded
    >
      <span
        aria-hidden="true"
        class="h-1.5 w-1.5 rounded-full"
        :class="saving ? 'bg-info' : dirty ? 'bg-warning' : 'bg-success'"
      />
      草稿：{{ saving ? '保存中…' : dirty ? '未保存' : '已保存' }}
    </VTag>
    <button
      type="button"
      class="apb-chip bg-surface-subtle text-foreground-muted hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
      :disabled="locked"
      :title="`${themeName ? `当前主题：${themeName}` : '未识别当前主题'}；${
        themeLayout ? '复用主题布局' : '独立渲染，不套用主题的页头页尾'
      }。点击打开页面设置。`"
      @click="emit('settings')"
    >
      <span class="max-w-32 truncate">主题：{{ themeName || '未识别' }}</span>
      <span aria-hidden="true">·</span>
      <span>{{ themeLayout ? '复用布局' : '独立渲染' }}</span>
    </button>
    <VTag
      v-if="scripted"
      title="页面包含 JavaScript，编辑画布不执行脚本；交互效果请在「运行」中查看，发布后会在访客浏览器中执行"
      size="md"
      variant="soft"
      color="info"
      rounded
      >含脚本</VTag
    >
    <span
      v-if="view === 'visual' && !hasStreamPreview && scripted"
      class="apb-script-hint text-xs text-foreground-muted"
      title="编辑画布不执行页面脚本，交互效果请在「运行」中查看"
      >脚本仅在「运行」中执行</span
    >
    <VTag
      v-if="view === 'runtime' && dirty"
      title="运行预览只读取已保存的草稿，请先保存再查看最新修改"
      size="md"
      variant="soft"
      color="warning"
      rounded
      >运行的是已保存草稿</VTag
    >
    <div class="ml-auto flex items-center gap-2">
      <VButton
        v-if="view === 'runtime'"
        size="sm"
        variant="ghost"
        label="重新运行"
        @click="emit('refresh')"
      >
        <template #icon><IconRefresh class="text-base" /></template>
      </VButton>
      <VButton
        v-if="rootStateCount && view !== 'runtime'"
        size="sm"
        variant="ghost"
        :label="previewModeIcon.title"
        @click="emit('cycle-preview-mode')"
      >
        <template #icon><component :is="previewModeIcon.icon" class="text-base" /></template>
      </VButton>
      <VSegmentedControl
        v-if="view !== 'source' || hasStreamPreview"
        v-model="device"
        :options="deviceOptions"
        size="sm"
        aria-label="预览设备"
      />
    </div>
  </div>
</template>

<style scoped>
@layer halo-plugins.ai-page-builder.components {
  .apb-canvas-toolbar {
    flex-wrap: wrap;
    padding-top: 0.375rem;
    padding-bottom: 0.375rem;
  }

  @media (min-width: 80rem) {
    .apb-canvas-toolbar {
      flex-wrap: nowrap;
      padding-top: 0;
      padding-bottom: 0;
    }
  }

  .apb-script-hint {
    display: none;
  }

  @media (min-width: 64rem) {
    .apb-script-hint {
      display: inline;
    }
  }
}
</style>
