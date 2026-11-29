import { onBeforeUnmount } from 'vue'

const TEXT_ENTRY = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
const EDIT_SURFACE = '.apb-code, .cm-editor, [role="group"][aria-label^="页面画布"]'
const OPEN_DIALOG = '[role="dialog"][aria-modal="true"]'

export function useEditorShortcuts(options: {
  save: () => void
  move: (direction: 'undo' | 'redo') => void
  undoDisabled: () => boolean
}) {
  function keydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey)) return
    const target = event.target instanceof HTMLElement ? event.target : undefined
    const document = target?.ownerDocument ?? window.document
    // A modal owns the keyboard while it is open, including the history and settings panels.
    if (document.querySelector(OPEN_DIALOG)) return
    const key = event.key.toLowerCase()
    const editing = target?.closest(EDIT_SURFACE)
    const textEntry = target?.closest(TEXT_ENTRY)
    if (key === 's') {
      // Only the canvas/source editor may take over the browser's save shortcut.
      if (!editing) return
      event.preventDefault()
      options.save()
      return
    }
    if (key !== 'z' || options.undoDisabled()) return
    // Plain inputs and CodeMirror keep their own editing history.
    if (textEntry) return
    // Undo outside text fields stays global, as before, so toolbar clicks keep working;
    // dialogs and text entry are already excluded above.
    event.preventDefault()
    event.stopPropagation()
    options.move(event.shiftKey ? 'redo' : 'undo')
  }
  // Capture so the editor wins over per-widget handlers, like the previous inline listener.
  window.addEventListener('keydown', keydown, true)
  onBeforeUnmount(() => window.removeEventListener('keydown', keydown, true))
}
