import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemeCssRecipe } from '@/shared/common/types'

import { invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, PopUpButton, TextArea } from '@/shared/renderer/ui/components'

interface ThemeGuidePanelProps {
  onClose: () => void
}

function errorMessage(caught: unknown): string {
  if (caught instanceof Error) {
    return caught.message
  }
  return String(caught)
}

export function ThemeGuidePanel({ onClose }: ThemeGuidePanelProps): ReactNode {
  const [guide, setGuide] = useState<string | null>(null)
  const [recipes, setRecipes] = useState<ThemeCssRecipe[] | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadGuide = async (): Promise<void> => {
      try {
        const text = (await invokeOrThrow('themes.guide')) as string
        if (active) {
          setGuide(text)
        }
      } catch (caught) {
        if (active) {
          setError(t('Could not load the theme guide: {error}', { error: errorMessage(caught) }))
        }
      }
    }
    const loadRecipes = async (): Promise<void> => {
      try {
        const list = (await invokeOrThrow('themes.recipes')) as ThemeCssRecipe[]
        if (active) {
          setRecipes(list)
        }
      } catch (caught) {
        if (active) {
          setError(t('Could not load the CSS recipes: {error}', { error: errorMessage(caught) }))
        }
      }
    }
    void loadGuide()
    void loadRecipes()
    return () => {
      active = false
    }
  }, [])

  const copy = async (): Promise<void> => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await invokeOrThrow('themes.copyGuide')
      setNotice(t('Copied design.md to the clipboard.'))
    } catch (caught) {
      setError(t('Could not copy the theme guide: {error}', { error: errorMessage(caught) }))
    } finally {
      setBusy(false)
    }
  }

  const selectedRecipe = recipes && recipes[selectedIndex] ? recipes[selectedIndex] : null

  const copyRecipe = async (format: 'css' | 'json'): Promise<void> => {
    if (!selectedRecipe) {
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await invokeOrThrow('themes.copyRecipe', { index: selectedIndex, format })
      if (format === 'css') {
        setNotice(t('Copied "{title}" as CSS.', { title: selectedRecipe.title }))
      } else {
        setNotice(t('Copied "{title}" as a JSON array. Paste it as the value of "css".', { title: selectedRecipe.title }))
      }
    } catch (caught) {
      setError(t('Could not copy the recipe: {error}', { error: errorMessage(caught) }))
    } finally {
      setBusy(false)
    }
  }

  const loaded = guide !== null
  const recipesLoaded = recipes !== null && recipes.length > 0
  let text = ''
  if (guide !== null) {
    text = guide
  }
  let recipeText = ''
  if (selectedRecipe) {
    recipeText = selectedRecipe.css
  }
  let recipeOptions: ReactNode = null
  if (recipes) {
    recipeOptions = recipes.map((recipe, index) => (
      <option key={`${recipe.title}:${index}`} value={String(index)}>
        {recipe.title}
      </option>
    ))
  }
  let recipePlaceholder: string | undefined = undefined
  if (recipes === null) {
    recipePlaceholder = t('Loading the recipes…')
  }
  let errorRow: ReactNode = null
  if (error) {
    errorRow = <div className="settings-error">{error}</div>
  }
  let noticeRow: ReactNode = null
  if (notice) {
    noticeRow = (
      <p className="settings-hint settings-notice" role="status">
        {notice}
      </p>
    )
  }
  return (
    <div className="theme-guide">
      <p className="settings-hint">
        {t('design.md documents every key, token, default and rule of the theme format, with complete examples. Give it to a designer or an AI assistant together with the look you want, then add the result with Paste JSON. Ask for textures, borders or effects and the assistant can add custom CSS that uses the stable hooks in the guide.')}
      </p>
      <TextArea
        className="theme-guide-text"
        readOnly
        rows={16}
        spellCheck={false}
        wrap="off"
        aria-label={t('Theme guide (design.md)')}
        placeholder={t('Loading the theme guide…')}
        value={text}
      />
      <div className="theme-recipes">
        <h3 className="theme-slot-title">{t('CSS recipes')}</h3>
        <p className="settings-hint">
          {t('Ready-made CSS that uses only stable hooks and token variables. Copy one into the css of a theme, as CSS text or as a JSON array of lines.')}
        </p>
        <div className="theme-recipe-row">
          <PopUpButton
            aria-label={t('CSS recipe')}
            value={String(selectedIndex)}
            disabled={!recipesLoaded || busy}
            onChange={(event) => setSelectedIndex(Number(event.target.value))}
          >
            {recipeOptions}
          </PopUpButton>
        </div>
        <TextArea
          className="theme-recipe-text"
          readOnly
          rows={8}
          spellCheck={false}
          wrap="off"
          aria-label={t('CSS recipe preview')}
          placeholder={recipePlaceholder}
          value={recipeText}
        />
        <div className="theme-import-actions">
          <Button variant="primary" disabled={!recipesLoaded || busy} onClick={() => void copyRecipe('css')}>
            {t('Copy CSS')}
          </Button>
          <Button disabled={!recipesLoaded || busy} onClick={() => void copyRecipe('json')}>
            {t('Copy as JSON array')}
          </Button>
        </div>
      </div>
      {errorRow}
      {noticeRow}
      <div className="theme-import-actions">
        <Button variant="primary" disabled={!loaded || busy} onClick={() => void copy()}>
          {t('Copy design.md')}
        </Button>
        <Button disabled={busy} onClick={onClose}>
          {t('Close')}
        </Button>
      </div>
    </div>
  )
}
