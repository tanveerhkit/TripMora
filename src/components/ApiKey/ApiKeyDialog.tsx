import { useEffect, useRef, useState } from 'react'
import { clearApiKey, getApiKey, maskKey, setApiKey } from '../../lib/apiKey'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './ApiKeyDialog.module.css'

interface Props {
  open: boolean
  onClose: () => void
  /** called after a key is saved/removed so pending actions can re-run */
  onChanged?: () => void
}

/**
 * "Bring your own key" dialog. GitHub Pages cannot hide a server key, so each
 * visitor supplies their own free Gemini key; it is stored only in this
 * browser (localStorage) and sent only to Google's API.
 */
export function ApiKeyDialog({ open, onClose, onChanged }: Props) {
  const [draft, setDraft] = useState('')
  const [savedMask, setSavedMask] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Refresh the field whenever the dialog opens; focus it for keyboard users.
  useEffect(() => {
    if (!open) return
    const current = getApiKey()
    setDraft('')
    setSavedMask(current ? maskKey(current) : null)
    setError(null)
    const t = setTimeout(() => inputRef.current?.focus(), 60)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleSave = () => {
    const key = draft.trim()
    if (!key) {
      setError('Paste your Gemini API key first — you can get a free one below.')
      return
    }
    setApiKey(key)
    setSavedMask(maskKey(key))
    setDraft('')
    setError(null)
    onChanged?.()
    onClose()
  }

  const handleRemove = () => {
    clearApiKey()
    setSavedMask(null)
    setDraft('')
    setError(null)
    onChanged?.()
  }

  return (
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Gemini API key"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.head}>
          <h2 className={styles.title}>
            <Icon name="shield" size={18} /> Your Gemini API key
          </h2>
          <Button
            variant="ghost"
            size="sm"
            icon="close"
            iconOnly
            aria-label="Close"
            onClick={onClose}
          />
        </div>

        <p className={styles.body}>
          TripMora runs entirely on GitHub Pages, so there is no server to hold a shared key.
          Paste your own <strong>free</strong> Google Gemini key — it is saved only in this
          browser and sent only to Google.
        </p>

        {savedMask ? (
          <p className={styles.saved} role="status">
            <Icon name="check" size={16} /> Key saved ({savedMask}). You&apos;re all set.
          </p>
        ) : (
          <p className={styles.missing} role="status">
            No key saved yet — planning needs one.
          </p>
        )}

        <label className={styles.label} htmlFor="tripmora-gemini-key">
          Gemini API key
        </label>
        <input
          ref={inputRef}
          id="tripmora-gemini-key"
          className={styles.input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="AIza…"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSave()
          }}
          aria-invalid={error ? true : undefined}
        />
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <p className={styles.help}>
          No key?{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Get a free one from Google AI Studio
          </a>{' '}
          — create a key, copy it, and paste it here. Restrict it to this site in Google Cloud
          if you like.
        </p>

        <div className={styles.actions}>
          {savedMask && (
            <Button variant="danger" size="sm" onClick={handleRemove}>
              Remove key
            </Button>
          )}
          <span className={styles.spacer} />
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" icon="check" onClick={handleSave}>
            Save key
          </Button>
        </div>
      </div>
    </div>
  )
}
