import { defineConfig, presetWind4 } from 'unocss'
import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss'

const haloDesignTokens = presetHaloDesignTokens({ preset: 'wind4' })

export default defineConfig({
  presets: [
    presetWind4({
      variablePrefix: 'apb-',
      dark: { dark: '[data-theme="dark"]' },
      preflights: { reset: false, theme: false },
    }),
    { ...haloDesignTokens, preflights: [] },
  ],
  theme: {
    animation: {
      keyframes: {
        'apb-pulse': '{0%, 100% {opacity:1} 50% {opacity:.4}}',
        'apb-spin': '{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
      },
      durations: {
        'apb-pulse': '1.6s',
        'apb-spin': '1s',
      },
      timingFns: {
        'apb-pulse': 'ease-in-out',
        'apb-spin': 'linear',
      },
      counts: {
        'apb-pulse': 'infinite',
        'apb-spin': 'infinite',
      },
    },
  },
  outputToCssLayers: {
    cssLayerName: (layer) =>
      `halo-plugins.ai-page-builder.${layer === 'default' ? 'utilities' : layer}`,
  },
  shortcuts: {
    'apb-btn':
      'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium transition-colors select-none whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none',
    'apb-btn-primary': 'apb-btn bg-primary text-primary-foreground hover:bg-primary-hover',
    'apb-btn-outline':
      'apb-btn border border-border bg-surface text-foreground-secondary hover:bg-surface-hover',
    'apb-btn-ghost': 'apb-btn text-foreground-muted hover:bg-surface-hover',
    'apb-btn-danger': 'apb-btn text-danger hover:bg-danger-soft',
    'apb-chip':
      'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs leading-5',
    // border-solid is required: Halo console resets border-style:none on form elements globally.
    'apb-input':
      'w-full min-w-0 rounded-lg border border-solid bg-surface px-2.5 py-1.5 text-[13px] text-foreground outline-none transition disabled:bg-surface-subtle',
    'apb-panel': 'bg-surface border border-border rounded-xl',
  },
})
