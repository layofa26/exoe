
import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode
} from 'react'

type Theme = 'dark' | 'light' | 'auto'

interface ThemeContextType {
  theme: Theme
  setTheme: (theme: Theme) => void
  resolvedTheme: 'dark' | 'light'
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

/**
 * Lire le thème sauvegardé sans provoquer d'erreur
 * si localStorage n'est pas disponible.
 */
function getSavedTheme(): Theme {
  try {
    if (typeof window === 'undefined') return 'auto'

    const saved = localStorage.getItem('exile_theme')

    if (
      saved === 'dark' ||
      saved === 'light' ||
      saved === 'auto'
    ) {
      return saved
    }

    return 'auto'
  } catch {
    return 'auto'
  }
}

/**
 * Détermine le thème effectif selon la préférence système.
 */
function getSystemTheme(): 'dark' | 'light' {
  try {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia
    ) {
      return window.matchMedia(
        '(prefers-color-scheme: dark)'
      ).matches
        ? 'dark'
        : 'light'
    }
  } catch {
    // Utiliser light si matchMedia n'est pas disponible.
  }

  return 'light'
}

export function ThemeProvider({
  children
}: {
  children: ReactNode
}) {
  const [theme, setTheme] = useState<Theme>(getSavedTheme)

  const [resolvedTheme, setResolvedTheme] = useState<
    'dark' | 'light'
  >(() => {
    const saved = getSavedTheme()

    if (saved === 'dark') return 'dark'
    if (saved === 'light') return 'light'

    return getSystemTheme()
  })

  useEffect(() => {
    const root = document.documentElement

    let mediaQuery: MediaQueryList | null = null

    /**
     * Appliquer le thème sans manipulations DOM inutiles.
     */
    const applyTheme = () => {
      const effectiveTheme: 'dark' | 'light' =
        theme === 'auto'
          ? getSystemTheme()
          : theme

      // Mettre à jour l'état uniquement si nécessaire.
      setResolvedTheme(previous =>
        previous === effectiveTheme
          ? previous
          : effectiveTheme
      )

      // Éviter de retirer et rajouter les mêmes classes.
      if (!root.classList.contains(effectiveTheme)) {
        root.classList.remove('light', 'dark')
        root.classList.add(effectiveTheme)
      }

      // Sauvegarder la préférence utilisateur.
      try {
        localStorage.setItem('exile_theme', theme)
      } catch {
        // Ignorer les erreurs de stockage.
      }
    }

    // Appliquer le thème initial.
    applyTheme()

    /**
     * Détecter les changements du thème système
     * uniquement lorsque le mode auto est activé.
     */
    if (theme === 'auto' && window.matchMedia) {
      mediaQuery = window.matchMedia(
        '(prefers-color-scheme: dark)'
      )

      const handleSystemThemeChange = () => {
        applyTheme()
      }

      // Compatibilité avec les navigateurs modernes.
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener(
          'change',
          handleSystemThemeChange
        )

        return () => {
          mediaQuery?.removeEventListener(
            'change',
            handleSystemThemeChange
          )
        }
      }

      // Compatibilité avec les anciens navigateurs.
      mediaQuery.addListener(handleSystemThemeChange)

      return () => {
        mediaQuery?.removeListener(handleSystemThemeChange)
      }
    }
  }, [theme])

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        resolvedTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)

  if (context === undefined) {
    throw new Error(
      'useTheme must be used within a ThemeProvider'
    )
  }

  return context
}
