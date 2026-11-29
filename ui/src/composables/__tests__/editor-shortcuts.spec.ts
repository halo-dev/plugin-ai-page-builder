import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useEditorShortcuts } from '../useEditorShortcuts'

function setup(undoDisabled = false) {
  const save = vi.fn<() => void>()
  const move = vi.fn<(direction: 'undo' | 'redo') => void>()
  const Harness = defineComponent({
    setup() {
      useEditorShortcuts({ save, move, undoDisabled: () => undoDisabled })
      return () =>
        h('div', [
          h('input', { class: 'plain', type: 'text' }),
          h('div', { class: 'apb-code' }),
          h('div', {
            role: 'group',
            'aria-label': '页面画布：测试',
            tabindex: 0,
          }),
        ])
    },
  })
  const wrapper = mount(Harness, { attachTo: document.body })
  cleanup = () => wrapper.unmount()
  return { wrapper, save, move }
}

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  target.dispatchEvent(event)
  return event
}

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  document.body.innerHTML = ''
})

describe('editor shortcuts', () => {
  it('ignores shortcuts while a text field has focus', () => {
    const { wrapper, save, move } = setup()
    const input = wrapper.get('input').element
    const undo = press(input, 'z')
    const saveEvent = press(input, 's')
    expect(move).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(undo.defaultPrevented).toBe(false)
    expect(saveEvent.defaultPrevented).toBe(false)
  })

  it('ignores shortcuts while a modal is open', () => {
    const { wrapper, save, move } = setup()
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    document.body.append(dialog)
    press(wrapper.get('.apb-code').element, 'z')
    press(wrapper.get('[role="group"]').element, 's')
    expect(move).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('handles undo and save while the editing surface is focused', () => {
    const { wrapper, save, move } = setup()
    const code = press(wrapper.get('.apb-code').element, 'z')
    expect(code.defaultPrevented).toBe(true)
    expect(move).toHaveBeenCalledWith('undo')
    press(wrapper.get('.apb-code').element, 'z', { shiftKey: true })
    expect(move).toHaveBeenLastCalledWith('redo')
    const saveEvent = press(wrapper.get('[role="group"]').element, 's')
    expect(saveEvent.defaultPrevented).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('does not take over Ctrl+S outside the editing surface', () => {
    const { save } = setup()
    const event = press(document.body, 's')
    expect(event.defaultPrevented).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps the undoDisabled option', () => {
    const { wrapper, move } = setup(true)
    const event = press(wrapper.get('.apb-code').element, 'z')
    expect(event.defaultPrevented).toBe(false)
    expect(move).not.toHaveBeenCalled()
  })
})
