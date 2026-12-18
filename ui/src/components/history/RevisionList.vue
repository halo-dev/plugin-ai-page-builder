<script setup lang="ts">
import IconSparkles from '~icons/mingcute/sparkles-line'
import IconEdit from '~icons/mingcute/edit-2-line'
import IconHistory from '~icons/mingcute/history-line'
import type { RevisionSummary } from '../../api/generated'
import { fullTime, sourceLabel, timeAgo } from '../../editor/revision-display'

defineProps<{
  revisions: RevisionSummary[]
  selectedName?: string
  draftRevision?: string
  publishedRevision?: string | null
}>()
const emit = defineEmits<{ select: [revision: RevisionSummary] }>()

const sourceIcon = (source: string) =>
  source === 'ai' ? IconSparkles : source === 'restore' ? IconHistory : IconEdit
</script>

<template>
  <nav
    class="apb-revision-list max-h-44 shrink-0 overflow-auto border-border p-1.5 md:max-h-none md:w-60"
    aria-label="历史版本列表"
  >
    <div class="flex flex-col gap-0.5">
      <button
        v-for="revision in revisions"
        :key="revision.name"
        type="button"
        class="relative flex w-full flex-col gap-1 rounded-md px-2.5 py-2 text-left transition-colors"
        :class="selectedName === revision.name ? 'bg-surface-muted' : 'hover:bg-surface-subtle'"
        :aria-pressed="selectedName === revision.name"
        @click="emit('select', revision)"
      >
        <span
          v-if="selectedName === revision.name"
          class="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary"
        />
        <span class="flex items-center gap-1.5">
          <strong class="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{{
            fullTime(revision.createdAt)
          }}</strong>
          <span
            v-if="revision.name === draftRevision"
            class="shrink-0 rounded bg-primary-soft px-1 text-[10px] leading-4 text-primary-strong"
            >当前草稿</span
          >
          <span
            v-if="revision.name === publishedRevision"
            class="shrink-0 rounded bg-success-soft px-1 text-[10px] leading-4 text-success-strong"
            >已发布</span
          >
        </span>
        <span
          class="flex items-center gap-1 text-xs text-foreground-muted"
          :title="fullTime(revision.createdAt)"
        >
          <component :is="sourceIcon(revision.source)" class="shrink-0" />
          <span class="truncate"
            >{{ sourceLabel(revision.source) }} · {{ timeAgo(revision.createdAt) }} ·
            {{ revision.createdBy }}</span
          >
        </span>
        <span v-if="revision.theme" class="truncate text-xs text-foreground-muted">
          主题：{{ revision.theme.displayName || revision.theme.name }}
        </span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
@layer halo-plugins.ai-page-builder.components {
  .apb-revision-list {
    border-bottom: 1px solid var(--ui-color-border);
  }

  @media (min-width: 48rem) {
    .apb-revision-list {
      border-bottom-width: 0;
      border-right: 1px solid var(--ui-color-border);
    }
  }
}
</style>
