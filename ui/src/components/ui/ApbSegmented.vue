<script setup lang="ts" generic="T extends string">
import type { Component } from 'vue'

defineProps<{
  options: readonly {
    value: T
    label?: string
    icon?: Component
    title?: string
    labelClass?: string
  }[]
  disabled?: boolean
  ariaLabel?: string
  touch?: boolean
}>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    class="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-muted p-0.5"
    role="group"
    :aria-label="ariaLabel"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :aria-label="option.label || option.title || option.value"
      :title="option.title || option.label"
      :disabled="disabled"
      class="inline-flex items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors disabled:opacity-40"
      :class="[
        touch ? 'h-11 md:h-7' : 'h-7',
        model === option.value
          ? 'bg-surface text-foreground shadow-sm'
          : 'text-foreground-muted hover:text-foreground',
      ]"
      @click="model = option.value"
    >
      <component :is="option.icon" v-if="option.icon" class="text-[15px]" />
      <span v-if="option.label" :class="option.labelClass">{{ option.label }}</span>
    </button>
  </div>
</template>
