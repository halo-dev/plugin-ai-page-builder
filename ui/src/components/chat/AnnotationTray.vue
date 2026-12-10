<script setup lang="ts">
import { VButton } from '@halo-dev/components'
import IconChevron from '~icons/mingcute/right-line'
import IconClose from '~icons/mingcute/close-line'
import type { AnnotationDraft } from '../../editor/annotations'

defineProps<{
  annotations: AnnotationDraft[]
  running: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ remove: [id: string] }>()
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <div v-if="annotations.length" class="mb-2">
    <button
      type="button"
      class="flex w-full items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground-muted"
      :aria-expanded="open"
      @click="open = !open"
    >
      <IconChevron
        class="shrink-0 text-foreground-subtle transition-transform"
        :class="{ 'rotate-90': open }"
      />
      <span class="shrink-0 font-medium">{{ annotations.length }} 条批注</span>
      <span class="min-w-0 truncate text-foreground-muted">
        {{ annotations[0]?.tag }} · {{ annotations[0]?.summary }}
      </span>
    </button>
    <div v-if="open" class="mt-1.5 space-y-1.5">
      <div
        v-for="item in annotations"
        :key="item.id"
        class="flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs leading-5"
        :class="
          item.stale
            ? 'border-warning/30 bg-warning-soft text-warning-strong'
            : 'border-border bg-surface-subtle text-foreground-muted'
        "
      >
        <div class="min-w-0 flex-1">
          <span class="font-medium">{{ item.tag }}</span> · {{ item.summary }}
          <p class="truncate text-foreground-muted">{{ item.comment }}</p>
          <p v-if="item.stale">内容已变化，请移除后重新选择</p>
        </div>
        <VButton
          class="shrink-0"
          size="xs"
          variant="ghost"
          label="移除批注"
          :disabled="running || disabled"
          @click="emit('remove', item.id)"
        >
          <template #icon><IconClose class="text-xs" /></template>
        </VButton>
      </div>
    </div>
  </div>
</template>
