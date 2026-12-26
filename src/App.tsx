import { useCallback, useEffect, useRef, useState } from 'react'
import { useItinerary } from './hooks/useItinerary'
import { useDream } from './hooks/useDream'
import { useSessions } from './hooks/useSessions'
import { useTheme } from './hooks/useTheme'
import { getAtmosphere, type AtmosphereId } from './lib/atmosphere'
import { relativeTime } from './lib/format'
import { countStops } from './lib/itineraryOps'
import { destinationToPrompt } from './lib/dreamPrompt'
import { getApiKey } from './lib/apiKey'
import type { StoredSession } from './lib/storage'
import type { DestinationRec, DreamAnswers } from './types/dream'
import { Button } from './components/ui/Button'
import { Icon } from './components/ui/Icon'
import { SiteHeader } from './components/layout/SiteHeader'
import { type HomeMode } from './components/Home/ModeChooser'
import { PlanBento } from './components/Home/PlanBento'
import { FeaturedHero } from './components/Home/FeaturedHero'
import { TripForm } from './components/TripForm/TripForm'
import { DreamForm } from './components/Dream/DreamForm'
import { DreamResults } from './components/Dream/DreamResults'
import { LoadingItinerary } from './components/states/LoadingItinerary'
import { LoadingDream } from './components/states/LoadingDream'
import { ErrorState } from './components/states/ErrorState'
import { ItineraryView } from './components/Itinerary/ItineraryView'
import { SessionSidebar } from './components/Sessions/SessionSidebar'
import { ApiKeyDialog } from './components/ApiKey/ApiKeyDialog'
import { AtmosphereBackdrop } from './components/Atmosphere/AtmosphereBackdrop'
import { AtmosphereAudio } from './components/Atmosphere/AtmosphereAudio'
import styles from './App.module.css'

type Screen = 'home' | 'describe' | 'dream'

export default function App() {
  const itin = useItinerary()
  const dream = useDream()
  const { sessions, upsert, remove } = useSessions()
  const { theme, toggle } = useTheme()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [apiKeyOpen, setApiKeyOpen] = useState(false)
  const [basePrompt, setBasePrompt] = useState('')
  const [screen, setScreen] = useState<Screen>('home')
  const [dreamAnswers, setDreamAnswers] = useState<DreamAnswers | null>(null)
  const [featuredAtmosphere, setFeaturedAtmosphere] = useState<AtmosphereId>('explore')

  const plannerRef = useRef<HTMLElement>(null)
  const openPlanner = useCallback(() => {
    plannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])
  const scrollToHero = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // GitHub Pages has no server key: when planning fails for a missing/invalid
  // key, open the bring-your-own-key dialog instead of dead-ending.
  const keyErrorMessage =
    itin.status === 'error' && itin.error && /api key/i.test(itin.error.message)
      ? itin.error.message
      : dream.status === 'error' && dream.error && /api key/i.test(dream.error.message)
        ? dream.error.message
        : null
  useEffect(() => {
    if (keyErrorMessage) setApiKeyOpen(true)
  }, [keyErrorMessage])

  const handleApiKeyChanged = useCallback(() => {
    if (!getApiKey()) return
    // A key was just saved: re-run whichever request hit the key error.
    if (itin.status === 'error' && itin.error && /api key/i.test(itin.error.message)) {
      itin.retry()
    } else if (
      dream.status === 'error' &&
      dream.error &&
      /api key/i.test(dream.error.message)
    ) {
      dream.retry()
    }
  }, [itin, dream])

  // Autosave the current itinerary whenever it changes.
  useEffect(() => {
    if (itin.status === 'ready' && itin.itinerary) {
      upsert(basePrompt, itin.itinerary)
    }
  }, [itin.itinerary, itin.status, basePrompt, upsert])

  const handleGenerate = useCallback(
    (prompt: string, hard = false) => {
      setBasePrompt(prompt)
      setSidebarOpen(false)
      dream.reset()
      itin.generate(prompt, hard)
    },
    [itin, dream],
  )

  const handleDreamSubmit = useCallback(
    (answers: DreamAnswers) => {
      setDreamAnswers(answers)
      dream.dream(answers)
    },
    [dream],
  )

  const handlePlanDestination = useCallback(
    (dest: DestinationRec) => {
      const prompt = destinationToPrompt(dest, dreamAnswers)
      setBasePrompt(prompt)
      setSidebarOpen(false)
      dream.reset()
      itin.generate(prompt)
    },
    [itin, dream, dreamAnswers],
  )

  const handleSelectSession = useCallback(
    (session: StoredSession) => {
      setBasePrompt(session.prompt)
      dream.reset()
      itin.setItinerary(session.itinerary)
      setScreen('describe')
      setSidebarOpen(false)
    },
    [itin, dream],
  )

  const handleNewTrip = useCallback(() => {
    itin.reset()
    dream.reset()
    setBasePrompt('')
    setDreamAnswers(null)
    setScreen('home')
    setSidebarOpen(false)
  }, [itin, dream])

  const handleDeleteSession = useCallback(
    (id: string) => {
      remove(id)
      if (itin.itinerary?.id === id) {
        itin.reset()
        setBasePrompt('')
      }
    },
    [itin, remove],
  )

  const hasItinerary = Boolean(itin.itinerary)
  const isGenerating = itin.isLoading && itin.loadingMode === 'generate'
  const isRefining = itin.isLoading && itin.loadingMode === 'refine'
  const isRecovering = itin.isLoading && itin.loadingMode === 'recover'
  const itinErrorNoItin = itin.status === 'error' && !hasItinerary
  const itineraryActive = hasItinerary || isGenerating || itinErrorNoItin
  const notHome = itineraryActive || screen !== 'home'
  const recent = sessions.slice(0, 3)
    const atmosphereSource = itin.itinerary?.meta ?? (basePrompt || dreamAnswers)
  const atmosphere = itineraryActive ? getAtmosphere(atmosphereSource) : getAtmosphere({ atmosphere: featuredAtmosphere })
  return (
    <div className={styles.app} data-atmosphere={atmosphere.id}>
      <AtmosphereBackdrop atmosphere={atmosphere.id} />
      <AtmosphereAudio atmosphere={atmosphere.id} />

      <SiteHeader
        immersive={!itineraryActive && screen === 'home'}
        notHome={notHome}
        theme={theme}
        onToggleTheme={toggle}
        onHome={handleNewTrip}
        onOpenSidebar={() => setSidebarOpen(true)}
        onNavPlanner={openPlanner}
        onNavDestinations={scrollToHero}
        onOpenApiKey={() => setApiKeyOpen(true)}
      />

      <main className={styles.main}>
        {!itineraryActive && screen === 'home' ? (
          <>
            <FeaturedHero onOpenPlanner={openPlanner} onAtmosphereChange={setFeaturedAtmosphere} />

            <section ref={plannerRef} className={styles.homeSecondary}>
              <div className={styles.secondaryHead}>
                <span className={styles.eyebrow}>
                  <Icon name="sparkles" size={14} />
                  AI trip planning
                </span>
                <h2 className={styles.secondaryTitle}>
                  Plan your <span className={styles.highlight}>own way</span>
                </h2>
                <p className={styles.secondarySub}>
                  Know the place already or need ideas?
                  <br />
                  We’ve got you covered.
                </p>
              </div>

              <PlanBento onChoose={(m: HomeMode) => setScreen(m)} />

              <div className={styles.bottomFooterBadge}>
                <Icon name="sparkles" size={14} />
                <span>Editable day-by-day itinerary</span>
              </div>

              {recent.length > 0 && (
                <div className={styles.recent}>
                  <span className={styles.recentLabel}>Recent trips</span>
                  <div className={styles.recentGrid}>
                    {recent.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={styles.recentCard}
                        onClick={() => handleSelectSession(s)}
                      >
                        <span className={styles.recentTitle}>{s.itinerary.meta.destination}</span>
                        <span className={styles.recentMeta}>
                          {s.itinerary.days.length}d · {countStops(s.itinerary)} stops ·{' '}
                          {relativeTime(s.updatedAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </>
        ) : (
          <div className={`${styles.container} ${itineraryActive ? styles.itineraryContainer : ''}`}>
            {itineraryActive ? (
              <>
                {isGenerating && <LoadingItinerary mode="generate" />}

                {itinErrorNoItin && itin.error && (
                  <ErrorState
                    error={itin.error}
                    onRetry={itin.retry}
                    onStartOver={handleNewTrip}
                    onAddApiKey={
                      /api key/i.test(itin.error.message)
                        ? () => setApiKeyOpen(true)
                        : undefined
                    }
                  />
                )}

                {hasItinerary && !isGenerating && itin.itinerary && (
                  <>
                    {itin.status === 'error' && itin.error && (
                      <div className={styles.banner} role="alert">
                        <Icon name="warning" size={20} />
                        <span className={styles.bannerText}>{itin.error.message}</span>
                        {/api key/i.test(itin.error.message) && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="shield"
                            onClick={() => setApiKeyOpen(true)}
                          >
                            Add API key
                          </Button>
                        )}
                        <Button variant="secondary" size="sm" icon="retry" onClick={itin.retry}>
                          Retry
                        </Button>
                      </div>
                    )}
                    <ItineraryView
                      itinerary={itin.itinerary}
                      mutate={itin.mutate}
                      onRefine={itin.refine}
                      onRecover={itin.recover}
                      refining={isRefining}
                      recovering={isRecovering}
                    />
                  </>
                )}
              </>
            ) : screen === 'dream' ? (
              dream.isLoading ? (
                <LoadingDream />
              ) : dream.status === 'error' && dream.error ? (
                <ErrorState
                  error={dream.error}
                  onRetry={dream.retry}
                  onStartOver={handleNewTrip}
                  onAddApiKey={
                    /api key/i.test(dream.error.message)
                      ? () => setApiKeyOpen(true)
                      : undefined
                  }
                />
              ) : dream.result ? (
                <DreamResults
                  result={dream.result}
                  onPlan={handlePlanDestination}
                  onAdjust={dream.reset}
                  onSeeMore={dream.dreamMore}
                  loadingMore={dream.loadingMore}
                  moreError={dream.moreError}
                />
              ) : (
                <DreamForm
                  onSubmit={handleDreamSubmit}
                  onBack={() => setScreen('home')}
                  loading={dream.isLoading}
                  initialAnswers={dreamAnswers}
                />
              )
            ) : (
              <section className={styles.hero}>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="chevron"
                  className={styles.backBtn}
                  onClick={() => setScreen('home')}
                >
                  Back
                </Button>
                <div className={styles.heroCopy}>
                  <h1 className={styles.heroTitle}>Describe your trip</h1>
                  <p className={styles.heroSub}>
                    Tell me where you&apos;re going and what you like. I&apos;ll draft an editable
                    day-by-day itinerary.
                  </p>
                </div>
                <TripForm onSubmit={handleGenerate} loading={isGenerating} />
              </section>
            )}
          </div>
        )}
      </main>

      <SessionSidebar
        open={sidebarOpen}
        sessions={sessions}
        currentId={itin.itinerary?.id ?? null}
        onClose={() => setSidebarOpen(false)}
        onSelect={handleSelectSession}
        onDelete={handleDeleteSession}
      />

      <ApiKeyDialog
        open={apiKeyOpen}
        onClose={() => setApiKeyOpen(false)}
        onChanged={handleApiKeyChanged}
      />
    </div>
  )
}
