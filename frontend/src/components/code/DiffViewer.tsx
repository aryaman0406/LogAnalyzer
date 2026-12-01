import { cn } from '@/lib/utils'

interface DiffViewerProps {
  diff: string
}

export function DiffViewer({ diff }: DiffViewerProps) {
  if (!diff) {
    return (
      <div className="p-12 text-center text-xs text-text-muted italic bg-surface/40 rounded-xl border border-dashed border-border">
        Select a commit to view its code changes and unified diff.
      </div>
    )
  }

  const lines = diff.split('\n')

  return (
    <div className="border border-border rounded-xl bg-surface overflow-hidden shadow-sm flex flex-col font-mono text-[11px] leading-relaxed">
      <div className="p-3 overflow-x-auto max-h-[55vh] lg:max-h-[calc(100vh-320px)] overflow-y-auto space-y-0.5">
        {lines.map((line, idx) => {
          let lineType: 'add' | 'del' | 'header' | 'commit' | 'normal' = 'normal'
          if (line.startsWith('commit ') || line.startsWith('Author:') || line.startsWith('Date:')) {
            lineType = 'commit'
          } else if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@') || line.startsWith('diff --git')) {
            lineType = 'header'
          } else if (line.startsWith('+')) {
            lineType = 'add'
          } else if (line.startsWith('-')) {
            lineType = 'del'
          }

          return (
            <div
              key={idx}
              className={cn(
                'flex items-center px-2 py-0.5 rounded text-[11px] font-mono',
                lineType === 'commit' && 'text-text-muted bg-surface-hover/40 font-medium',
                lineType === 'add' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium',
                lineType === 'del' && 'bg-rose-500/10 text-rose-700 dark:text-rose-300 line-through opacity-80',
                lineType === 'header' && 'bg-accent/10 text-accent font-semibold',
                lineType === 'normal' && 'text-text-secondary'
              )}
            >
              <pre className="whitespace-pre font-mono leading-5 m-0 p-0">{line || ' '}</pre>
            </div>
          )
        })}
      </div>
    </div>
  )
}
