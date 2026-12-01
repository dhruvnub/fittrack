const openRouterBackups = ['dots-studio/dots-3-note-preview:free', 'nvidia/nemotron-3.5-super-vl:free'];

export function analysisProviders(env, type) {
  const providers = [];
  if (env.GROQ_API_KEY) providers.push({
    name: 'groq', key: env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions',
    model: { model: (type === 'text' ? env.GROQ_TEXT_MODEL : env.GROQ_VISION_MODEL) || 'qwen/qwen3.8-27b' },
  });
  if (env.OPENROUTER_API_KEY && env.VISION_MODEL) providers.push({
    name: 'openrouter', key: env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions',
    model: env.VISION_MODEL.endsWith(':free')
      ? { models: [env.VISION_MODEL, ...openRouterBackups.filter(model => model !== env.VISION_MODEL)] }
      : { model: env.VISION_MODEL },
    reasoning: { effort: 'none' },
  });
  if (env.FITTRACK_PRIMARY_PROVIDER !== 'groq') providers.reverse();
  return providers;
}

export async function requestAnalysis(messages, env, type, signal) {
  const providers = analysisProviders(env, type);
  for (const provider of providers) {
    if (signal?.aborted) return { status: 499 };
    try {
      const timeout = AbortSignal.timeout(providers.length > 1 ? 20000 : 45000);
      const response = await fetch(provider.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        body: JSON.stringify({
          ...provider.model, ...(provider.reasoning && { reasoning: provider.reasoning }),
          ...(provider.name === 'groq' ? { max_completion_tokens: 3000 } : { max_tokens: 3000 }),
          response_format: { type: 'json_object' }, messages,
        }),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 408 || response.status === 429 || response.status >= 500) continue;
        return { status: 502 };
      }
      const { choices } = await response.json();
      const answer = choices?.[0]?.message?.content;
      if (typeof answer !== 'string') continue;
      const start = answer.indexOf('{');
      const end = answer.lastIndexOf('}');
      if (start < 0 || end < start) continue;
      return { status: 200, data: JSON.parse(answer.slice(start, end + 1)) };
    } catch {
      if (signal?.aborted) return { status: 499 };
    }
  }
  return { status: 503 };
}
