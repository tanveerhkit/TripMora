import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getApiKey, subscribeApiKey } from '../../lib/apiKey'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { ShinyText } from '../ui/ShinyText'
import type { ThemeChoice } from '../../lib/storage'
import styles from './SiteHeader.module.css'

interface Props {
  /** home screen with the hero on show — nav floats transparent until scrolled */
  immersive: boolean
  /** away from home — surface a "New trip" shortcut */
  notHome: boolean
  theme: ThemeChoice
  onToggleTheme: () => void
  onHome: () => void
  onOpenSidebar: () => void
  onNavPlanner: () => void
  onNavDestinations: () => void
  /** open the bring-your-own-key dialog (GitHub Pages has no server key) */
  onOpenApiKey: () => void
}

export function SiteHeader({
  immersive,
  notHome,
  theme,
  onToggleTheme,
  onHome,
  onOpenSidebar,
  onNavPlanner,
  onNavDestinations,
  onOpenApiKey,
}: Props) {
  const [scrolled, setScrolled] = useState(false)
  const [hasKey, setHasKey] = useState(() => Boolean(getApiKey()))

  // Reflect key saved/removed anywhere in the app.
  useEffect(() => subscribeApiKey(() => setHasKey(Boolean(getApiKey()))), [])

  // Blur the bar in once the hero starts sliding under it.
  useEffect(() => {
    let prev = window.scrollY > 40
    setScrolled(prev)
    const onScroll = () => {
      const isScrolled = window.scrollY > 40
      if (isScrolled !== prev) {
        prev = isScrolled
        setScrolled(isScrolled)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Transparent glass only at the very top of the immersive home screen.
  const solid = !immersive || scrolled

  return (
    <motion.header
      className={`${styles.header} ${solid ? styles.solid : styles.floating}`}
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.inner}>
        <button type="button" className={styles.brand} onClick={onHome} aria-label="TripMora home">
          <Logo />
          <span className={styles.brandName}>
            <b className={styles.brandTitle}>
              <ShinyText
                text="TripMora"
                speed={3}
                color={solid && theme === 'light' ? '#169a50' : '#55d396'}
                shineColor="#ffffff"
                spread={120}
              />
            </b>
          </span>
        </button>

        {immersive && (
          <nav className={styles.nav} aria-label="Primary">
            <button type="button" className={styles.navLink} onClick={onNavDestinations}>
              Destinations
            </button>
            <button type="button" className={styles.navLink} onClick={onNavPlanner}>
              AI Planner
            </button>
            <button type="button" className={styles.navLink} onClick={onOpenSidebar}>
              Saved trips
            </button>
          </nav>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onOpenApiKey}
            aria-label={
              hasKey ? 'Gemini API key (saved)' : 'Add your Gemini API key'
            }
            title={hasKey ? 'Gemini API key saved' : 'Add your Gemini API key'}
          >
            <Icon name="shield" size={20} />
            {!hasKey && <span className={styles.keyDot} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={styles.iconBtn}
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
          </button>

          {notHome ? (
            <Button variant="secondary" size="sm" icon="plus" onClick={onHome}>
              New trip
            </Button>
          ) : (
            <Button variant="primary" size="sm" className={styles.cta} onClick={onNavPlanner}>
              Plan a trip
            </Button>
          )}

          <button
            type="button"
            className={`${styles.iconBtn} ${styles.menuBtn}`}
            onClick={onOpenSidebar}
            aria-label="Menu and saved trips"
          >
            <Icon name="menu" size={22} />
          </button>
        </div>
      </div>
    </motion.header>
  )
}
