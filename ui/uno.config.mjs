import { defineConfig, presetWind4 } from 'unocss'
import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss'

export default defineConfig({
  presets: [
    presetWind4({
      dark: { dark: '[data-theme="dark"]' },
      preflights: { reset: false },
    }),
    presetHaloDesignTokens({ preset: 'wind4' }),
  ],
  // Keep UnoCSS cascade layers inside a plugin-owned namespace so they cannot
  // reorder Halo's own Tailwind layers.
  outputToCssLayers: {
    cssLayerName: (layer) => `apb-${layer}`,
  },
  shortcuts: {
    'apb-btn':
      'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium transition-colors select-none whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none',
    'apb-btn-primary': 'apb-btn bg-primary text-primary-foreground hover:bg-primary-hover',
    'apb-btn-outline':
      'apb-btn border border-border bg-surface text-foreground-secondary hover:bg-surface-hover',
    'apb-btn-ghost': 'apb-btn text-foreground-muted hover:bg-surface-hover',
    'apb-btn-danger': 'apb-btn text-danger hover:bg-danger-soft',
    'apb-icon-btn':
      'inline-flex items-center justify-center h-8 w-8 rounded-lg text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-40 disabled:pointer-events-none',
    'apb-chip': 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs leading-5',
    // border-solid is required: Halo console resets border-style:none on form elements globally.
    'apb-input':
      'w-full min-w-0 rounded-lg border border-solid border-border bg-surface px-2.5 py-1.5 text-[13px] text-foreground outline-none transition focus:border-border-strong disabled:bg-surface-subtle',
    'apb-panel': 'bg-surface border border-border rounded-xl',
  },
})
