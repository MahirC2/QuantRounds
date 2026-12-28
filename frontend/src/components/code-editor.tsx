'use client'

import { useSyncExternalStore } from 'react'
import Editor, { loader } from '@monaco-editor/react'

loader.config({ paths: { vs: '/monaco/vs' } })

function subscribe(callback: () => void) {
  const mobile = window.matchMedia('(max-width: 760px)')
  mobile.addEventListener('change', callback)
  return () => mobile.removeEventListener('change', callback)
}

type Props = { code: string; changeCode: (value: string) => void; busy: boolean }

export default function CodeEditor({ code, changeCode, busy }: Props) {
  const compact = useSyncExternalStore(subscribe, () => window.matchMedia('(max-width: 760px)').matches, () => true)
  if (compact) return <textarea className="compact-code" spellCheck={false} autoCorrect="off" autoCapitalize="off"
    aria-label="C++ editor" value={code} onChange={e => changeCode(e.target.value)} readOnly={busy} />

  return <Editor
    aria-label="C++ editor"
    language="cpp" value={code}
    theme="quantrounds"
    loading={<span className="text-sm text-muted-foreground">Loading editor…</span>}
    onChange={value => changeCode(value ?? '')}
    beforeMount={monaco => monaco.editor.defineTheme('quantrounds', {
      base: 'vs-dark', inherit: true,
      rules: [
        { token: 'comment', foreground: '819098' },
        { token: 'keyword', foreground: 'B095FF' },
        { token: 'number', foreground: 'F6BD78' },
        { token: 'type', foreground: '62E6BC' },
      ],
      colors: {
        'editor.background': '#0d1116',
        'editor.foreground': '#e0e6ee',
        'editorLineNumber.foreground': '#59636c',
        'editorCursor.foreground': '#58f6c2',
        'editor.lineHighlightBackground': '#151b21',
      },
    })}
    options={{
      ariaLabel: 'C++ editor', automaticLayout: true, readOnly: busy,
      minimap: { enabled: false }, fontSize: 14, lineHeight: 23, tabSize: 4,
      fontFamily: '"Geist Mono Variable", Consolas, monospace',
      scrollBeyondLastLine: false, lineNumbersMinChars: 3, padding: { top: 16, bottom: 16 },
      wordWrap: 'on', wrappingIndent: 'indent', folding: false, renderLineHighlight: 'line',
      overviewRulerLanes: 0, hideCursorInOverviewRuler: true, stickyScroll: { enabled: false },
    }}
  />
}
