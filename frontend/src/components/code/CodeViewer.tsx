import { cn } from '@/lib/utils'
import type { SourceFile } from '@/types'

interface CodeViewerProps {
  file: SourceFile | null
  highlightLines?: number[]
}

export function CodeViewer({ file, highlightLines = [] }: CodeViewerProps) {
  if (!file) {
    return (
      <div className="p-12 text-center text-xs text-text-muted italic bg-surface/40 rounded-xl border border-dashed border-border">
        Select a file from the repository list to inspect its source code.
      </div>
    )
  }

  return (
    <div className="border border-border rounded-xl bg-surface overflow-hidden shadow-sm flex flex-col font-mono text-[11px] leading-relaxed">
      {/* File Header Bar */}
      <div className="px-4 py-2 border-b border-border bg-surface-hover/40 text-[11px] text-text-secondary flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono font-medium text-text-primary flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-accent shrink-0" />
          <span className="truncate">{file.path}</span>
        </span>
        <span className="text-[11px] font-mono text-text-muted shrink-0">
          Lines {file.start_line}–{file.start_line + file.lines.length - 1}
        </span>
      </div>

      {/* Code Lines Content */}
      <div className="p-2 overflow-x-auto max-h-[55vh] lg:max-h-[calc(100vh-320px)] overflow-y-auto">
        {file.lines.map((line, idx) => {
          const lineNum = file.start_line + idx
          const isHighlighted = highlightLines.includes(lineNum)
          // Strip duplicate line number if backend already prepended it (e.g. "29: ...")
          const cleanLine = line.replace(/^\d+:\s?/, '')

          return (
            <div
              key={lineNum}
              className={cn(
                'flex items-start gap-4 px-2.5 py-0.5 rounded transition-colors hover:bg-surface-hover/70',
                isHighlighted && 'bg-accent/15 border-l-2 border-l-accent text-accent font-medium'
              )}
            >
              <span className="w-10 shrink-0 text-right text-text-muted select-none text-[11px] font-mono">
                {lineNum}
              </span>
              <pre className="flex-1 text-text-primary font-mono whitespace-pre overflow-x-auto text-[11px] leading-5 m-0 p-0">
                {cleanLine || ' '}
              </pre>
            </div>
          )
        })}
      </div>
    </div>
  )
}
