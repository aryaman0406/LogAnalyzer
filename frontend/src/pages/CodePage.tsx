import { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { fetchFile, fetchGitCommits, fetchGitDiff, fetchGitFiles, type GitCommit } from '@/lib/api'
import { CodeViewer } from '@/components/code/CodeViewer'
import { DiffViewer } from '@/components/code/DiffViewer'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  FileCode,
  GitCommit as GitCommitIcon,
  Search,
  RefreshCw,
  GitBranch,
  Calendar,
  User,
  ChevronRight,
  FolderTree,
} from 'lucide-react'

export function CodePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialFile = searchParams.get('file') || 'sample_app/incidents.py'
  const initialCommit = searchParams.get('commit') || ''

  const [activeTab, setActiveTab] = useState<'source' | 'git'>('source')
  const [selectedFile, setSelectedFile] = useState(initialFile)
  const [fileSearch, setFileSearch] = useState('')
  const [selectedCommit, setSelectedCommit] = useState(initialCommit)

  // 1. Fetch available repository files
  const { data: filesData, isLoading: filesLoading } = useQuery({
    queryKey: ['gitFiles'],
    queryFn: fetchGitFiles,
    staleTime: 60_000,
  })

  const fileList = useMemo(() => {
    const list = filesData?.files || ['sample_app/incidents.py', 'sample_app/main.py', 'agent/agent.py']
    if (!fileSearch.trim()) return list
    const q = fileSearch.toLowerCase()
    return list.filter((f) => f.toLowerCase().includes(q))
  }, [filesData, fileSearch])

  // 2. Fetch current file content
  const {
    data: fileData,
    isLoading: fileLoading,
    refetch: refetchFile,
  } = useQuery({
    queryKey: ['file', selectedFile],
    queryFn: () => fetchFile(selectedFile),
    enabled: !!selectedFile,
  })

  // 3. Fetch recent git commits
  const {
    data: commitsData,
    isLoading: commitsLoading,
    refetch: refetchCommits,
  } = useQuery({
    queryKey: ['gitCommits'],
    queryFn: () => fetchGitCommits(30),
    staleTime: 30_000,
  })

  const commits = commitsData?.commits || []
  const activeCommitHash = selectedCommit || (commits[0]?.hash ?? '')

  // 4. Fetch git diff for selected commit
  const {
    data: diffData,
    isLoading: diffLoading,
    refetch: refetchDiff,
  } = useQuery({
    queryKey: ['gitDiff', activeCommitHash],
    queryFn: () => fetchGitDiff(activeCommitHash),
    enabled: !!activeCommitHash && activeTab === 'git',
  })

  const handleSelectFile = (path: string) => {
    setSelectedFile(path)
    setSearchParams((prev) => {
      prev.set('file', path)
      return prev
    })
  }

  const handleSelectCommit = (commit: GitCommit) => {
    setSelectedCommit(commit.hash)
    setSearchParams((prev) => {
      prev.set('commit', commit.hash)
      return prev
    })
  }

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary flex items-center gap-2">
            <span>Source & Git Inspector</span>
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Explore repository source code files and audit recent Git commits with color-coded unified diffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Main Tab Toggle */}
          <div className="flex items-center p-1 bg-surface rounded-xl border border-border shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('source')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'source'
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <FileCode className="h-3.5 w-3.5" />
              <span>Source Files</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('git')
                if (!selectedCommit && commits[0]) setSelectedCommit(commits[0].hash)
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'git'
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Git Commits & Diffs</span>
            </button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (activeTab === 'source') refetchFile()
              else {
                refetchCommits()
                if (activeCommitHash) refetchDiff()
              }
            }}
            className="gap-1.5 h-8 rounded-lg font-semibold border border-border bg-surface text-text-primary hover:bg-surface-hover"
          >
            <RefreshCw className="h-3.5 w-3.5 text-accent" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* ── TAB 1: Source Files Explorer ────────────────────── */}
      {activeTab === 'source' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Repository File Tree / Browser (4 cols) */}
          <div className="lg:col-span-4 min-w-0 rounded-xl border border-border bg-surface p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted font-mono flex items-center gap-1.5">
                <FolderTree className="h-3.5 w-3.5 text-accent" />
                <span>Repository Files</span>
              </span>
              <span className="text-[11px] font-mono text-text-muted">
                {fileList.length} files
              </span>
            </div>

            {/* Quick File Search */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-text-muted" />
              <input
                type="text"
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="Filter files (e.g. agent, incidents)..."
                className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-accent font-mono"
              />
            </div>

            {/* Scrollable File List */}
            <div className="max-h-[calc(100vh-340px)] overflow-y-auto space-y-1 divide-y divide-border/20 pr-1">
              {filesLoading ? (
                <div className="space-y-2 py-3">
                  <Skeleton className="h-7 w-full rounded-md" />
                  <Skeleton className="h-7 w-full rounded-md" />
                  <Skeleton className="h-7 w-full rounded-md" />
                </div>
              ) : fileList.length === 0 ? (
                <div className="py-6 text-center text-xs text-text-muted italic">
                  No files matching "{fileSearch}"
                </div>
              ) : (
                fileList.map((path) => {
                  const isSelected = path === selectedFile
                  return (
                    <button
                      key={path}
                      type="button"
                      onClick={() => handleSelectFile(path)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono text-left transition-colors ${
                        isSelected
                          ? 'bg-accent/15 text-accent font-semibold border border-accent/30'
                          : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                      }`}
                    >
                      <span className="truncate pr-2">{path}</span>
                      <ChevronRight className={`h-3 w-3 shrink-0 ${isSelected ? 'text-accent' : 'text-text-muted'}`} />
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Right: Code Viewer (8 cols) */}
          <div className="lg:col-span-8 space-y-3">
            {fileLoading ? (
              <div className="space-y-2 py-4">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-96 w-full rounded-xl" />
              </div>
            ) : (
              <CodeViewer file={fileData || null} />
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: Git Commits & Unified Diff ──────────────── */}
      {activeTab === 'git' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Commit History List (5 cols) */}
          <div className="lg:col-span-5 rounded-xl border border-border bg-surface p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted font-mono flex items-center gap-1.5">
                <GitCommitIcon className="h-3.5 w-3.5 text-accent" />
                <span>Recent Git Commits</span>
              </span>
              <span className="text-[11px] font-mono text-text-muted">
                {commits.length} commits
              </span>
            </div>

            {/* Scrollable Commits List */}
            <div className="max-h-[calc(100vh-340px)] overflow-y-auto space-y-2 pr-1">
              {commitsLoading ? (
                <div className="space-y-2 py-3">
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                </div>
              ) : commits.length === 0 ? (
                <div className="py-8 text-center text-xs text-text-muted italic">
                  No Git commits found in this repository.
                </div>
              ) : (
                commits.map((commit) => {
                  const isSelected = commit.hash === activeCommitHash
                  return (
                    <button
                      key={commit.hash}
                      type="button"
                      onClick={() => handleSelectCommit(commit)}
                      className={`w-full text-left p-3 rounded-lg border transition-all space-y-1.5 ${
                        isSelected
                          ? 'border-accent bg-accent/10 shadow-sm'
                          : 'border-border bg-background hover:border-border-hover hover:bg-surface-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-accent px-1.5 py-0.5 rounded bg-accent/10 border border-accent/20">
                          {commit.hash}
                        </span>
                        <span className="text-[11px] font-mono text-text-muted flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {commit.date}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-text-primary line-clamp-2 leading-relaxed">
                        {commit.message}
                      </p>
                      <div className="text-[11px] text-text-muted flex items-center gap-1 pt-0.5">
                        <User className="h-3 w-3" />
                        <span className="truncate">{commit.author}</span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Right: Commit Diff Viewer (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            {diffLoading ? (
              <div className="space-y-2 py-4">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-96 w-full rounded-xl" />
              </div>
            ) : (
              <div className="space-y-3">
                {activeCommitHash && (
                  <div className="p-3 rounded-xl border border-border bg-surface flex items-center justify-between text-xs font-mono shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-text-muted">Viewing Diff for Commit:</span>
                      <span className="font-bold text-accent">{activeCommitHash}</span>
                    </div>
                    <span className="text-text-muted text-[11px]">Unified git diff format</span>
                  </div>
                )}
                <DiffViewer diff={diffData?.diff || ''} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default CodePage
