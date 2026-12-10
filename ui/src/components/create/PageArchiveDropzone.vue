<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import IconFileZip from '~icons/mingcute/file-zip-line'
import IconUpload from '~icons/mingcute/upload-2-line'
import { formatSize } from '../../editor/import-review'

const props = withDefaults(defineProps<{ file?: File; disabled?: boolean }>(), {
  disabled: false,
})
const emit = defineEmits<{ select: [file: File] }>()
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const dragging = shallowRef(false)

function chooseFile() {
  if (props.disabled) return
  fileInput.value?.click()
}

function selectFile(event: Event) {
  if (props.disabled) return
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  if (selected) emit('select', selected)
  input.value = ''
}

function dropFile(event: DragEvent) {
  dragging.value = false
  if (props.disabled) return
  const selected = event.dataTransfer?.files?.[0]
  if (selected) emit('select', selected)
}
</script>

<template>
  <div>
    <div class="mb-2 flex items-baseline justify-between gap-2">
      <label for="page-archive" class="text-sm font-medium text-foreground-secondary"
        >页面包 ZIP</label
      >
      <span class="text-xs text-foreground-subtle">最大 4 MiB</span>
    </div>
    <input
      id="page-archive"
      ref="fileInput"
      type="file"
      accept=".zip"
      class="hidden"
      :disabled="disabled"
      @change="selectFile"
    />
    <button
      type="button"
      class="flex w-full items-center gap-3 rounded-lg border border-dashed px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      :class="
        dragging
          ? 'border-primary bg-primary-soft'
          : 'border-border-strong bg-surface-subtle hover:border-primary hover:bg-surface-muted'
      "
      :disabled="disabled"
      @click="chooseFile"
      @dragenter.prevent="dragging = true"
      @dragover.prevent
      @dragleave.prevent="dragging = false"
      @drop.prevent="dropFile"
    >
      <span
        class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-foreground-muted ring-1 ring-border"
      >
        <IconFileZip class="text-xl" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium text-foreground">
          {{ file?.name ?? '选择或拖拽 ZIP 文件' }}
        </span>
        <span class="mt-0.5 block text-xs text-foreground-muted">
          {{ file ? `${formatSize(file.size)} · 点击重新选择` : '仅支持 .zip 格式' }}
        </span>
      </span>
      <IconUpload class="shrink-0 text-lg text-foreground-subtle" />
    </button>
  </div>
</template>
