import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChildPodLogin } from './components/child/ChildPodLogin';
import { ChildSessionView } from './components/child/ChildSessionView';
import { HARD_LOCK_SEC } from './engines/masteryEngine';
import {
  SOMALOOP_DB_NAME,
  createSomaLoopStore,
  type SomaLoopStore,
} from './storage/db';
import { buildSampleNigerianClassroom } from './storage/seed';
import {
  DEFAULT_TEACHER_PIN,
  type AppSettings,
  type AssessmentRecord,
  type ChildProfile,
  type LanguageCode,
  type SkillProgress,
} from './types/domain';

const LazyTeacherShell = lazy(() =>
  import('./components/teacher/TeacherShell').then((mod) => ({
    default: mod.TeacherShell,
  })),
);

export interface AppProps {
  dbName?: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  teacherPin: DEFAULT_TEACHER_PIN,
  pinCustomized: false,
  demoSpacedMode: false,
  activeLanguage: 'en-NG',
  activePodId: 'POD-1',
};

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Root SomaLoop Classroom OS offline PWA shell:
 * - Boots IndexedDB (`somaloop_db_v1`) locally with zero cloud calls
 * - Exposes a live online/offline status pill and Child Pod <-> Teacher/Judge Hub switcher
 * - Presents a 1-tap "Load Sample 12-Child Nigerian Classroom" welcome card when empty
 */
export function App({ dbName = SOMALOOP_DB_NAME }: AppProps) {
  const [store, setStore] = useState<SomaLoopStore | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [childrenList, setChildrenList] = useState<ChildProfile[]>([]);
  const [progress, setProgress] = useState<SkillProgress[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [mode, setMode] = useState<'child' | 'teacher'>('child');
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [todayIso, setTodayIso] = useState<string>(() => getTodayIso());
  const childrenRef = useRef<ChildProfile[]>([]);
  const ticksSinceSaveRef = useRef(0);

  useEffect(() => {
    const syncTodayIso = () => {
      const latest = getTodayIso();
      setTodayIso((prev) => (prev === latest ? prev : latest));
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        syncTodayIso();
      }
    };

    window.addEventListener('focus', syncTodayIso);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = setInterval(syncTodayIso, 60_000);

    return () => {
      window.removeEventListener('focus', syncTodayIso);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    childrenRef.current = childrenList;
  }, [childrenList]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStore(null);
    setBootError(null);

    createSomaLoopStore(dbName)
      .then(async (openedStore) => {
        const [
          loadedChildren,
          loadedProgress,
          loadedAssessments,
          loadedSettings,
        ] = await Promise.all([
          openedStore.listChildren(),
          openedStore.listSkillProgress(),
          openedStore.listAssessments(),
          openedStore.getSettings(),
        ]);
        if (cancelled) return;
        setStore(openedStore);
        setChildrenList(loadedChildren);
        childrenRef.current = loadedChildren;
        setProgress(loadedProgress);
        setAssessments(loadedAssessments);
        setSettings(loadedSettings);
        setWelcomeDismissed(loadedChildren.length > 0);
      })
      .catch((err) => {
        if (!cancelled) {
          setBootError(
            err instanceof Error
              ? err.message
              : 'Could not initialize offline classroom database.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dbName]);

  const updateSettings = useCallback(
    (nextSettings: AppSettings) => {
      setSettings(nextSettings);
      if (store) {
        void store.saveSettings(nextSettings).catch(() => {});
      }
    },
    [store],
  );

  const handleLanguageChange = useCallback(
    (activeLanguage: LanguageCode) => {
      updateSettings({ ...settings, activeLanguage });
    },
    [settings, updateSettings],
  );

  const handlePodChange = useCallback(
    (activePodId: string) => {
      updateSettings({ ...settings, activePodId });
    },
    [settings, updateSettings],
  );

  const handleProgressUpdated = useCallback((updated: SkillProgress) => {
    setProgress((prev) => {
      const idx = prev.findIndex((p) => p.key === updated.key);
      return idx >= 0
        ? prev.map((p) => (p.key === updated.key ? updated : p))
        : [...prev, updated];
    });
  }, []);

  const handleSecondsTick = useCallback(
    (childId: string, addSeconds: number) => {
      let updatedChild: ChildProfile | undefined;
      const nextChildren = childrenRef.current.map((child) => {
        if (child.id !== childId) return child;
        const nextSeconds = (child.dailyTechSeconds[todayIso] ?? 0) + addSeconds;
        updatedChild = {
          ...child,
          dailyTechSeconds: {
            ...child.dailyTechSeconds,
            [todayIso]: nextSeconds,
          },
        };
        return updatedChild;
      });

      if (!updatedChild) return;

      childrenRef.current = nextChildren;
      ticksSinceSaveRef.current += 1;
      const nextSeconds = updatedChild.dailyTechSeconds[todayIso] ?? 0;
      if (store && (ticksSinceSaveRef.current >= 10 || nextSeconds >= HARD_LOCK_SEC)) {
        ticksSinceSaveRef.current = 0;
        void store.saveChild(updatedChild).catch(() => {});
      }

      setChildrenList(nextChildren);
    },
    [store, todayIso],
  );

  const handleTeacherUnlockChild = useCallback(
    (childId: string) => {
      let unlockedChild: ChildProfile | undefined;
      const nextChildren = childrenRef.current.map((child) => {
        if (child.id !== childId) return child;
        unlockedChild = {
          ...child,
          dailyTechSeconds: {
            ...child.dailyTechSeconds,
            [todayIso]: 0,
          },
        };
        return unlockedChild;
      });

      if (!unlockedChild) return;

      childrenRef.current = nextChildren;
      ticksSinceSaveRef.current = 0;
      setChildrenList(nextChildren);
      if (store) {
        void store.saveChild(unlockedChild).catch(() => {});
      }
    },
    [store, todayIso],
  );

  const handleChildrenChange = useCallback((nextChildren: ChildProfile[]) => {
    const remainingIds = new Set(nextChildren.map((c) => c.id));
    childrenRef.current = nextChildren;
    setChildrenList(nextChildren);
    setProgress((prev) => prev.filter((p) => remainingIds.has(p.childId)));
    setAssessments((prev) => prev.filter((a) => remainingIds.has(a.childId)));
  }, []);

  const flushSelectedChildTime = useCallback(() => {
    if (store && selectedChildId) {
      const latest = childrenRef.current.find((c) => c.id === selectedChildId);
      if (latest) {
        void store.saveChild(latest).catch(() => {});
      }
    }
    ticksSinceSaveRef.current = 0;
  }, [store, selectedChildId]);

  const handleExitChild = useCallback(() => {
    flushSelectedChildTime();
    setSelectedChildId(null);
  }, [flushSelectedChildTime]);

  const clearLearnerDataOnly = useCallback(async () => {
    if (!store) return;
    const [storedChildren, storedProgress, storedAssessments] = await Promise.all([
      store.listChildren(),
      store.listSkillProgress(),
      store.listAssessments(),
    ]);
    const ids = new Set<string>([
      ...storedChildren.map((c) => c.id),
      ...storedProgress.map((p) => p.childId),
      ...storedAssessments.map((a) => a.childId),
    ]);
    await Promise.all(Array.from(ids, (id) => store.deleteChild(id)));
  }, [store]);

  const handleLoadSeedClassroom = useCallback(async () => {
    if (!store) return;
    const seed = buildSampleNigerianClassroom(todayIso);
    const nextSettings: AppSettings = {
      ...settings,
      activeLanguage: 'en-NG',
      activePodId: 'POD-1',
    };
    await clearLearnerDataOnly();
    await Promise.all([
      ...seed.children.map((child) => store.saveChild(child)),
      store.bulkPutSkillProgress(seed.progress),
      ...seed.assessments.map((record) => store.saveAssessment(record)),
      store.saveSettings(nextSettings),
    ]);
    setChildrenList(seed.children);
    childrenRef.current = seed.children;
    setProgress(seed.progress);
    setAssessments(seed.assessments);
    setSettings(nextSettings);
    setSelectedChildId(null);
    setWelcomeDismissed(true);
  }, [store, todayIso, settings, clearLearnerDataOnly]);

  const handleClearClassroom = useCallback(async () => {
    if (!store) return;
    await clearLearnerDataOnly();
    setChildrenList([]);
    childrenRef.current = [];
    setProgress([]);
    setAssessments([]);
    setSelectedChildId(null);
    setWelcomeDismissed(true);
  }, [store, clearLearnerDataOnly]);

  const handleSaveAssessment = useCallback((record: AssessmentRecord) => {
    setAssessments((prev) => {
      const idx = prev.findIndex((item) => item.id === record.id);
      return idx >= 0
        ? prev.map((item) => (item.id === record.id ? record : item))
        : [...prev, record];
    });
  }, []);

  const selectedChild = useMemo(
    () => childrenList.find((c) => c.id === selectedChildId) ?? null,
    [childrenList, selectedChildId],
  );

  if (bootError) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <div className="card" role="alert">
            <h1>Offline Storage Unavailable</h1>
            <p>{bootError}</p>
          </div>
        </main>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <div className="card">
            <p>Loading offline classroom data...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-root">
      <div className="app-utility-strip no-print">
        <div className="app-utility-strip__left">
          <span
            data-testid="offline-status-pill"
            className={`status-pill ${isOnline ? 'status-pill--success' : 'status-pill--warning'}`}
          >
            {isOnline ? '● Offline Ready' : '● Offline Mode'}
          </span>
          <span className="app-utility-note">100% On-Device IndexedDB · Zero Cloud Tracking</span>
        </div>

        <div className="app-utility-strip__modes" role="group" aria-label="Workspace Mode">
          <button
            type="button"
            aria-pressed={mode === 'child'}
            className={`app-utility-btn ${mode === 'child' ? 'btn-primary' : ''}`}
            onClick={() => {
              handleExitChild();
              setMode('child');
            }}
          >
            Pod View
          </button>
          <button
            type="button"
            aria-pressed={mode === 'teacher'}
            className={`app-utility-btn ${mode === 'teacher' ? 'btn-ochre' : ''}`}
            onClick={() => {
              handleExitChild();
              setMode('teacher');
            }}
          >
            Teacher / Judge Hub
          </button>
        </div>
      </div>

      {mode === 'teacher' ? (
        <Suspense
          fallback={
            <div className="app-shell">
              <main className="app-main">
                <div className="card">Opening Teacher Copilot &amp; Judge Hub...</div>
              </main>
            </div>
          }
        >
          <LazyTeacherShell
            childrenList={childrenList}
            progress={progress}
            assessments={assessments}
            activeLanguage={settings.activeLanguage}
            activePodId={settings.activePodId}
            settings={settings}
            store={store}
            todayIso={todayIso}
            onLanguageChange={handleLanguageChange}
            onPodChange={handlePodChange}
            onSettingsChange={updateSettings}
            onChildrenChange={handleChildrenChange}
            onProgressChange={setProgress}
            onSyncMerged={(merged) => {
              childrenRef.current = merged.children;
              setChildrenList(merged.children);
              setProgress(merged.progress);
            }}
            onLoadSeedClassroom={() => {
              void handleLoadSeedClassroom();
            }}
            onClearClassroom={() => {
              void handleClearClassroom();
            }}
            onSwitchToChildPod={() => {
              setSelectedChildId(null);
              setMode('child');
            }}
            onSaveAssessment={handleSaveAssessment}
          />
        </Suspense>
      ) : selectedChild ? (
        <ChildSessionView
          child={selectedChild}
          languageCode={settings.activeLanguage}
          progress={progress}
          demoSpacedMode={settings.demoSpacedMode}
          store={store}
          todayIso={todayIso}
          teacherPin={settings.teacherPin}
          onProgressUpdated={handleProgressUpdated}
          onSecondsTick={handleSecondsTick}
          onExitChild={handleExitChild}
          onTeacherUnlockChild={handleTeacherUnlockChild}
        />
      ) : (
        <>
          {childrenList.length === 0 && !welcomeDismissed && (
            <section className="app-welcome-wrap" aria-label="Classroom Quick Start">
              <div className="card app-welcome-card">
                <div>
                  <h2 className="teacher-section-title">
                    Welcome to SomaLoop Classroom OS
                  </h2>
                  <p className="teacher-section-subtitle">
                    Offline-first Grade 1 literacy, CRA numeracy, TaRL Copilot, 1-min EGRA/EGMA,
                    and Appendix C TEA Judge Hub. Load the sample Nigerian classroom in 1 tap or
                    start an empty roster.
                  </p>
                </div>
                <div className="app-welcome-actions">
                  <button
                    type="button"
                    className="btn-ochre"
                    onClick={() => {
                      void handleLoadSeedClassroom();
                    }}
                  >
                    Load Sample 12-Child Nigerian Classroom
                  </button>
                  <button
                    type="button"
                    onClick={() => setWelcomeDismissed(true)}
                  >
                    Start Empty Class
                  </button>
                </div>
              </div>
            </section>
          )}

          <ChildPodLogin
            childrenList={childrenList}
            activePodId={settings.activePodId}
            activeLanguage={settings.activeLanguage}
            todayIso={todayIso}
            teacherPin={settings.teacherPin}
            onSelectChild={(child) => setSelectedChildId(child.id)}
            onChangePod={handlePodChange}
            onChangeLanguage={handleLanguageChange}
            onRequestTeacherMode={() => {
              setSelectedChildId(null);
              setMode('teacher');
            }}
            onTeacherUnlockChild={handleTeacherUnlockChild}
            store={store}
          />
        </>
      )}
    </div>
  );
}

export default App;
