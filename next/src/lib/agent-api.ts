import type { KnowledgeProduct } from './knowledge-api'
import { agentError } from './agent-stream'

export interface AgentResult {
  query: string
  status: 'matches' | 'no_matches' | 'needs_clarification'
  message: string
  products: Array<KnowledgeProduct & { id: string; type: 'product'; matchReasons: string[]; caveat: string }>
  news: Array<{ id: string; type: 'news'; title: string; description: string; detailPath: string }>
  clarification: { question: string; remaining: number } | null
  selection?: { mode: 'shortlist' | 'expanded'; limit: number; totalProducts: number; returnedProducts: number; hasMore: boolean }
}

export interface AgentTurn { user: string; result: AgentResult; createdAt: string; contextId?: string }
export interface AgentContext { id: string; title: string; turnCount: number; updatedAt: string | null; running?: boolean }
export interface AgentSession { id: string; contextId: string; history: AgentTurn[]; contexts: AgentContext[]; revision?: number }

export async function agentRequest<T>(path: string, body?: unknown, signal?: AbortSignal, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const response = await fetch(`/api/agent/${path}`, {
    method, cache: 'no-store', credentials: 'same-origin', signal,
    headers: { 'Content-Type': 'application/json', 'x-cooyue-agent': '1' }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.ok) throw agentError(payload?.error || 'AGENT_UNAVAILABLE', payload || {})
  return payload.data as T
}
