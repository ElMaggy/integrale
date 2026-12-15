import { useMemo, useState } from 'react';
import { t } from '../i18n';
import { chapters as loadChapters } from '../school';
import { LESSON_REWARD, START_CHAPTER, chapterDone, finishLesson, lessonList, nextLesson, unlockedLessons } from '../school/progress';
import type { Knowledge, LessonOutcome } from '../school/progress';
import { buildSpot } from '../school/spot';
import { useSchool } from '../school/store';
import type { Chapter, Lesson, Verdict } from '../school/types';
import { useGameStore } from '../state/gameStore';
import { Table } from './Table';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const verdictLabel = (v: Verdict) => (v === 'best' ? t('Richtig', 'Correct') : v === 'ok' ? t('Geht auch', 'Also fine') : t('Falsch', 'Wrong'));
const verdictMark = (v: Verdict | undefined) => (v === undefined ? '○' : v === 'best' ? '✓' : v === 'ok' ? '≈' : '✗');

const knowledgeOptions = (): { level: Knowledge; title: string; text: string }[] => [
  { level: 0, title: t('Ich habe noch nie gepokert', 'I have never played poker'), text: t('Start bei den Grundlagen: Handrangfolge, Ablauf, Aktionen.', 'Start with the basics: hand rankings, how a hand works, actions.') },
  { level: 1, title: t('Ich kenne die Regeln', 'I know the rules'), text: t('Start bei Starthänden und Position.', 'Start with starting hands and position.') },
  { level: 2, title: t('Ich spiele gelegentlich', 'I play now and then'), text: t('Start bei Outs und Pot Odds.', 'Start with outs and pot odds.') },
  { level: 3, title: t('Ich spiele regelmäßig', 'I play regularly'), text: t('Start beim Setzen mit Plan: Value Bets, Bluffs, River.', 'Start with betting with a plan: value bets, bluffs, river.') },
];

/** Abfrage des Vorwissens: beim ersten Öffnen und über "Vorwissen ändern". */
function KnowledgeDialog({ onClose }: { onClose?: () => void }) {
  const setKnowledge = useSchool((s) => s.setKnowledge);
  return (
    <div className="school-knowledge">
      <h2>{t('Wie viel Poker kannst du schon?', 'How much poker do you already know?')}</h2>
      <p className="note">{t('Danach richtet sich, wo du einsteigst. Übersprungene Kapitel bleiben spielbar, und du kannst die Angabe jederzeit ändern.', 'This decides where you start. Skipped chapters stay playable, and you can change this at any time.')}</p>
      <div className="school-knowledge-grid">
        {knowledgeOptions().map((o) => (
          <button key={o.level} className="school-choice" onClick={() => { setKnowledge(o.level); onClose?.(); }}>
            <strong>{o.title}</strong>
            <span>{o.text}</span>
          </button>
        ))}
      </div>
      {onClose && <button className="btn btn-small btn-ghost" onClick={onClose}>{t('Abbrechen', 'Cancel')}</button>}
    </div>
  );
}

interface PlayerProps {
  chapter: Chapter;
  lesson: Lesson;
  onDone: (verdicts: Verdict[]) => void;
  onLeave: () => void;
}

/** Spielt eine Lektion: Szenario zeigen, Antwort annehmen, Urteil mit Begründung, weiter. */
function LessonPlayer({ chapter, lesson, onDone, onLeave }: PlayerProps) {
  const autoTips = useSchool((s) => s.data.autoTips);
  const [index, setIndex] = useState(0);
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const scenario = lesson.scenarios[index];
  // Die Nummer macht jedes Szenario für den Tisch zu einer "neuen Hand" (Karten werden neu ausgeteilt).
  const table = useMemo(() => buildSpot(scenario.spot, chapter.id * 1000 + Number(lesson.id.split('.')[1]) * 100 + index + 1), [scenario, chapter.id, lesson.id, index]);
  const answer = chosen === null ? null : scenario.options[chosen];
  const last = index === lesson.scenarios.length - 1;

  const choose = (i: number) => {
    if (chosen !== null) return;
    setChosen(i);
    setVerdicts([...verdicts, scenario.options[i].verdict]);
  };
  const next = () => {
    if (last) return onDone(verdicts);
    setIndex(index + 1);
    setChosen(null);
    setTipOpen(false);
  };

  const footer = (
    <div className="lesson">
      <p className="lesson-intro">{scenario.intro}</p>
      <p className="lesson-question">{scenario.question}</p>
      {answer === null &&
        (autoTips || tipOpen ? (
          <p className="lesson-tip"><strong>{t('Tipp:', 'Tip:')}</strong> {scenario.tip}</p>
        ) : (
          <button className="btn btn-small btn-ghost lesson-tip-button" onClick={() => setTipOpen(true)}>{t('Tipp anzeigen', 'Show tip')}</button>
        ))}
      <div className="lesson-options">
        {scenario.options.map((o, i) => {
          const state = chosen === null ? '' : o.verdict === 'best' ? ' option-best' : i === chosen ? ` option-${o.verdict}` : ' option-rest';
          return (
            <button key={i} className={`btn lesson-option${state}`} disabled={chosen !== null} onClick={() => choose(i)}>
              {o.label}
            </button>
          );
        })}
      </div>
      {answer && (
        <div className={`lesson-feedback feedback-${answer.verdict}`} role="status">
          <p>
            <strong>{verdictLabel(answer.verdict)}.</strong> {answer.note}
          </p>
          {answer.verdict !== 'best' && (
            <p>
              <strong>{t('Am besten:', 'Best:')}</strong> {scenario.options.find((o) => o.verdict === 'best')!.label}. {scenario.options.find((o) => o.verdict === 'best')!.note}
            </p>
          )}
          <button className="btn btn-primary" autoFocus onClick={next}>{last ? t('Zur Auswertung', 'See the result') : t('Weiter', 'Next')}</button>
        </div>
      )}
    </div>
  );

  const side = (
    <aside className="log lesson-side" aria-label={t('Fortschritt der Lektion', 'Lesson progress')}>
      <div className="log-title">{t('Kapitel', 'Chapter')} {chapter.id}: {chapter.title}</div>
      <div className="log-scroll">
        <strong>{lesson.title}</strong>
        <p className="note">{lesson.goal}</p>
        <ol className="lesson-steps">
          {lesson.scenarios.map((_, i) => (
            <li key={i} className={i === index ? 'step-current' : ''}>
              <span className={`step-mark mark-${verdicts[i] ?? 'open'}`}>{verdictMark(verdicts[i])}</span>
              {t('Szenario', 'Scenario')} {i + 1}
              {verdicts[i] && <em> · {verdictLabel(verdicts[i])}</em>}
            </li>
          ))}
        </ol>
        <p className="note">{t('Blinds 50/100: 100 Chips sind ein Big Blind.', 'Blinds 50/100: 100 chips are one big blind.')}</p>
      </div>
    </aside>
  );

  return (
    <Table
      view={table.view}
      log={[]}
      lastActions={table.lastActions}
      reveal={{ board: 5, done: true }}
      busy={false}
      seatLabels={table.seatLabels}
      info={`${t('Pokerschule', 'Poker school')} · ${lesson.id} ${lesson.title} · ${t('Szenario', 'Scenario')} ${index + 1}/${lesson.scenarios.length}`}
      leaveLabel={t('← Zur Übersicht', '← Back to overview')}
      footer={footer}
      side={side}
      hideHandName={scenario.hideHand}
      onAct={() => undefined}
      onLeave={onLeave}
    />
  );
}

interface SummaryProps {
  chapter: Chapter;
  lesson: Lesson;
  verdicts: Verdict[];
  outcome: LessonOutcome;
  /** Kennung der nächsten Lektion, wenn es eine gibt. */
  nextId: string | null;
  /** Ziel des Rückschritt-Vorschlags. */
  backTarget: { id: string; label: string } | null;
  chapterFinished: boolean;
  onPlay: (lessonId: string) => void;
  onMenu: () => void;
}

/** Auswertung nach der Lektion, bei zu vielen Fehlern mit dem Vorschlag, einen Schritt zurückzugehen. */
function Summary({ chapter, lesson, verdicts, outcome, nextId, backTarget, chapterFinished, onPlay, onMenu }: SummaryProps) {
  const right = verdicts.length - outcome.mistakes;
  return (
    <main className="page school">
      <h1>{outcome.passed ? t('Lektion bestanden', 'Lesson passed') : t('Noch nicht bestanden', 'Not passed yet')}</h1>
      <p className="school-result">
        <span className="school-stars">{stars(outcome.stars)}</span> {lesson.id} {lesson.title}: {t(`${right} von ${verdicts.length} richtig`, `${right} of ${verdicts.length} correct`)}
      </p>
      {outcome.firstPass && <p className="note">{t(`+${LESSON_REWARD} Chips für deine Bankroll.`, `+${LESSON_REWARD} chips for your bankroll.`)}</p>}
      {chapterFinished && outcome.firstPass && <p className="school-chapter-done">{t(`Kapitel ${chapter.id} abgeschlossen: ${chapter.title}`, `Chapter ${chapter.id} completed: ${chapter.title}`)}</p>}
      {!outcome.passed && <p className="note">{t('Bestanden ist eine Lektion mit höchstens einem Fehler.', 'A lesson is passed with at most one mistake.')}</p>}
      <ol className="school-recap">
        {lesson.scenarios.map((s, i) => (
          <li key={i}>
            <span className={`step-mark mark-${verdicts[i]}`}>{verdictMark(verdicts[i])}</span>
            <span>
              {s.question} <em>{verdictLabel(verdicts[i])}.</em> {verdicts[i] !== 'best' && <>{t('Am besten:', 'Best:')} {s.options.find((o) => o.verdict === 'best')!.label}.</>}
            </span>
          </li>
        ))}
      </ol>
      {outcome.suggestBack && backTarget && (
        <div className="school-back">
          <strong>{t('Vorschlag: einen Schritt zurück', 'Suggestion: take a step back')}</strong>
          <p>{t(`Hier fehlt noch etwas Grundlage. Wiederhole zuerst ${backTarget.label}, danach fällt dir diese Lektion leichter.`, `Some groundwork is still missing here. Repeat ${backTarget.label} first; this lesson will be easier afterwards.`)}</p>
          <button className="btn btn-primary" onClick={() => onPlay(backTarget.id)}>{t(`${backTarget.label} wiederholen`, `Repeat ${backTarget.label}`)}</button>
        </div>
      )}
      <div className="school-actions">
        {outcome.passed && nextId && <button className="btn btn-primary" onClick={() => onPlay(nextId)}>{t('Nächste Lektion', 'Next lesson')}</button>}
        <button className={outcome.passed ? 'btn' : outcome.suggestBack && backTarget ? 'btn' : 'btn btn-primary'} onClick={() => onPlay(lesson.id)}>{outcome.passed ? t('Noch einmal', 'Play again') : t('Noch einmal versuchen', 'Try again')}</button>
        <button className="btn btn-ghost" onClick={onMenu}>{t('Zur Übersicht', 'Back to overview')}</button>
      </div>
    </main>
  );
}

/** Pokerschule: Übersicht der Kapitel, Abfrage des Vorwissens, Lektionen und Auswertung. */
export function SchoolScreen() {
  const navigate = useGameStore((s) => s.navigate);
  const schoolReward = useGameStore((s) => s.schoolReward);
  const data = useSchool((s) => s.data);
  const setData = useSchool((s) => s.setData);
  const setAutoTips = useSchool((s) => s.setAutoTips);
  const all = useMemo(() => loadChapters(), []);
  const [playing, setPlaying] = useState<{ id: string; run: number } | null>(null);
  const [result, setResult] = useState<{ id: string; verdicts: Verdict[]; outcome: LessonOutcome } | null>(null);
  const [asking, setAsking] = useState(false);

  const find = (id: string) => {
    const chapter = all.find((c) => c.lessons.some((l) => l.id === id))!;
    return { chapter, lesson: chapter.lessons.find((l) => l.id === id)! };
  };
  const play = (id: string) => {
    setResult(null);
    setPlaying({ id, run: Date.now() });
  };

  if (playing) {
    const { chapter, lesson } = find(playing.id);
    const done = (verdicts: Verdict[]) => {
      const outcome = finishLesson(data, lesson.id, chapter.id, verdicts);
      setData(outcome.data);
      if (outcome.firstPass) schoolReward(LESSON_REWARD, all.filter((c) => chapterDone(outcome.data, c)).length);
      setPlaying(null);
      setResult({ id: lesson.id, verdicts, outcome });
    };
    return <LessonPlayer key={playing.run} chapter={chapter} lesson={lesson} onDone={done} onLeave={() => setPlaying(null)} />;
  }

  if (result) {
    const { chapter, lesson } = find(result.id);
    const list = lessonList(all);
    const position = list.findIndex((x) => x.lesson.id === lesson.id);
    const nextId = list[position + 1]?.lesson.id ?? null;
    // Zurück: das vorige Kapitel von vorn, im ersten Kapitel die vorige Lektion.
    const previousChapter = all.find((c) => c.id === chapter.id - 1);
    const previousLesson = position > 0 ? list[position - 1].lesson : null;
    const backTarget = previousChapter
      ? { id: previousChapter.lessons[0].id, label: t(`Kapitel ${previousChapter.id} (${previousChapter.title})`, `chapter ${previousChapter.id} (${previousChapter.title})`) }
      : previousLesson
        ? { id: previousLesson.id, label: t(`Lektion ${previousLesson.id} (${previousLesson.title})`, `lesson ${previousLesson.id} (${previousLesson.title})`) }
        : null;
    return (
      <Summary
        chapter={chapter}
        lesson={lesson}
        verdicts={result.verdicts}
        outcome={result.outcome}
        nextId={nextId}
        backTarget={backTarget}
        chapterFinished={chapterDone(data, chapter)}
        onPlay={play}
        onMenu={() => setResult(null)}
      />
    );
  }

  const unlocked = unlockedLessons(data, all);
  const upNext = nextLesson(data, all);
  const startChapter = START_CHAPTER[data.knowledge ?? 0];
  const passed = Object.values(data.results).filter((r) => r.passed).length;
  const total = lessonList(all).length;

  return (
    <main className="page school">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>{t('Pokerschule', 'Poker school')}</h1>
      {data.knowledge === null || asking ? (
        <KnowledgeDialog onClose={data.knowledge === null ? undefined : () => setAsking(false)} />
      ) : (
        <>
          <p className="note">{t('Du wirst in feste Situationen gesetzt und entscheidest selbst. Nach jedem Zug erfährst du, ob er richtig war und warum.', 'You are put into fixed situations and decide for yourself. After every move you learn whether it was right and why.')}</p>
          <div className="school-bar">
            <span>{t(`${passed} von ${total} Lektionen bestanden`, `${passed} of ${total} lessons passed`)}</span>
            <progress value={passed} max={total} />
            {upNext ? (
              <button className="btn btn-primary" onClick={() => play(upNext)}>{passed === 0 ? t('Los geht es', "Let's go") : t('Weiterlernen', 'Continue learning')} · {upNext}</button>
            ) : (
              <strong>{t('Alle Kapitel abgeschlossen', 'All chapters completed')}</strong>
            )}
          </div>
          {all.map((c) => {
            const skipped = c.id < startChapter && !chapterDone(data, c);
            return (
              <section key={c.id} className={`school-chapter${chapterDone(data, c) ? ' chapter-done' : ''}`}>
                <h2>
                  {t('Kapitel', 'Chapter')} {c.id}: {c.title}
                  {chapterDone(data, c) ? <em> · {t('abgeschlossen', 'completed')}</em> : skipped ? <em> · {t('übersprungen', 'skipped')}</em> : null}
                </h2>
                <p className="note">{c.summary}</p>
                <div className="school-lessons">
                  {c.lessons.map((l) => {
                    const r = data.results[l.id];
                    const open = unlocked.has(l.id);
                    return (
                      <button key={l.id} className={`school-lesson${r?.passed ? ' lesson-passed' : ''}${l.id === upNext ? ' lesson-next' : ''}`} disabled={!open} onClick={() => play(l.id)}>
                        <strong>{l.id} {l.title}</strong>
                        <span>{l.goal}</span>
                        <small>{!open ? t('Noch gesperrt', 'Locked') : r?.passed ? stars(r.stars) : r ? t('Noch nicht bestanden', 'Not passed yet') : t('Offen', 'Open')}</small>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <div className="school-settings">
            <label>
              <input type="checkbox" checked={data.autoTips} onChange={(e) => setAutoTips(e.target.checked)} /> {t('Tipps immer zeigen', 'Always show tips')}
            </label>
            <button className="btn btn-small" onClick={() => setAsking(true)}>{t('Vorwissen ändern', 'Change prior knowledge')}</button>
          </div>
        </>
      )}
    </main>
  );
}
