import { useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { KNOWLEDGE_ARTICLES, type KnowledgeArticle } from '../lib/knowledgeBase';

const CATEGORIES = ['All', 'Architecture', 'Security', 'Runtime', 'Prompting', 'Deployment'] as const;

export function KnowledgeBaseView() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle>(KNOWLEDGE_ARTICLES[0]);

  const q = search.trim().toLowerCase();
  const filtered = KNOWLEDGE_ARTICLES.filter((a) => {
    const matchesCat = selectedCategory === 'All' || a.category === selectedCategory;
    const matchesQuery =
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.summary.toLowerCase().includes(q) ||
      a.content.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Knowledge Base
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Engineering guides covering LangGraph orchestration, sandboxing, WebContainer fallback, and deployment.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documentation..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Article List */}
          <div className="lg:col-span-5 space-y-2.5">
            {filtered.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">No matching articles found.</p>
            ) : (
              filtered.map((article) => {
                const selected = activeArticle.id === article.id;
                return (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => setActiveArticle(article)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors space-y-1.5 ${
                      selected
                        ? 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        {article.category}
                      </span>
                      <span>{article.readTime}</span>
                    </div>
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {article.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {article.summary}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Markdown Article Reader */}
          <article className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                {activeArticle.category}
              </span>
              <span>·</span>
              <span>{activeArticle.readTime}</span>
            </div>

            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeArticle.content.split('\n\n').map((block, idx) => {
                if (block.startsWith('# ')) {
                  return (
                    <h3
                      key={idx}
                      className="font-display text-xl font-semibold text-slate-900 dark:text-white"
                    >
                      {block.slice(2)}
                    </h3>
                  );
                }
                if (block.startsWith('## ')) {
                  return (
                    <h4
                      key={idx}
                      className="font-display text-base font-semibold text-slate-900 dark:text-white pt-2"
                    >
                      {block.slice(3)}
                    </h4>
                  );
                }
                return (
                  <p key={idx} className="whitespace-pre-line">
                    {block}
                  </p>
                );
              })}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
