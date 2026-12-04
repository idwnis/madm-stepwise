import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SAMPLES, type ProblemView } from '../samples';
import { formatNumber, toLocaleDigits, type Names } from '../i18n';
import { rankingTable } from '../engine/core/ranking';
import { useSettings } from './settings';
import { StepCard } from './components/StepCard';
import { IssueList } from './components/IssueList';
import { MatrixTable } from './components/MatrixTable';

function ProblemTable({ p }: { p: ProblemView }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  if (p.raw.length === 0) return <p className="text-sm text-stone-600">{t('preview.ahpData')}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="bg-stone-100/70">
            <th className="px-3 py-2" />
            {p.criteria.map((c, j) => (
              <th key={j} scope="col" className="px-3 py-2 text-center align-top">
                <div className="font-medium text-stone-800">{c.name}</div>
                <div className="mt-0.5 text-xs font-normal text-stone-500">{t(`kind.${c.kind}`)} · {t(`direction.${c.direction}`)}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.raw.map((row, i) => (
            <tr key={i} className="border-t border-stone-100">
              <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-start font-medium">{p.alternatives[i]}</th>
              {row.map((v, j) => <td key={j} className="px-3 py-1.5 text-center">{typeof v === 'number' ? formatNumber(v, lang, shown) : t(`scale.${v}`)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PreviewPage() {
  const { t } = useTranslation();
  const { lang, opts } = useSettings();
  const [id, setId] = useState(SAMPLES[2]!.id);
  const sample = SAMPLES.find((s) => s.id === id) ?? SAMPLES[0]!;
  const names: Names = sample.names[lang];
  const run = useMemo(() => sample.run(opts), [sample, opts]);
  const problem = sample.problem(lang);
  let stepNo = 0;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">{t('preview.notice')}</p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-stone-700">{t('preview.example')}</span>
          <select value={id} onChange={(e) => setId(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-2">
            {SAMPLES.map((s) => <option key={s.id} value={s.id}>{t(s.titleKey)}</option>)}
          </select>
        </label>
        <span className="pb-2 text-sm text-stone-500">{t('preview.page', { page: toLocaleDigits(String(sample.page), lang) })}</span>
      </div>

      <section>
        <h2 className="mb-2 text-base font-semibold">{t('preview.data')}</h2>
        <ProblemTable p={problem} />
      </section>

      {run.ranking && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <h2 className="text-base font-semibold">{t('preview.result')}</h2>
          <p className="mt-1 text-sm text-stone-700">
            {t('preview.winner', { name: run.ranking.ranking.order.filter((i) => run.ranking!.ranking.ranks[i] === 1).map((i) => names.alternatives[i]).join('، ') })}
          </p>
          <MatrixTable view={rankingTable(run.ranking.ranking, run.ranking.scoreKey)} names={names} />
        </section>
      )}

      <section className="space-y-6">
        <h2 className="text-base font-semibold">{t('preview.steps')}</h2>
        {run.sections.map((sec, k) => (
          <div key={k} className="space-y-3">
            <h3 className="border-b border-stone-200 pb-1 text-lg font-semibold text-accent">{t(sec.titleKey)}</h3>
            <IssueList issues={sec.issues} names={names} />
            {sec.steps.map((s) => { stepNo += 1; return <StepCard key={`${k}-${s.id}`} step={s} number={String(stepNo)} names={names} />; })}
            {sec.failed && <p className="text-sm text-rose-700">{t('preview.failed')}</p>}
          </div>
        ))}
      </section>
    </main>
  );
}
