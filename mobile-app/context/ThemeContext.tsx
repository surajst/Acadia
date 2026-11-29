import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useCallback,
  useState,
} from 'react';

import baseTheme from '../constants/theme';
import { BrandPalette, DEFAULT_PALETTE_ID, PALETTE_LIST, PaletteId, PALETTES } from '../constants/palettes';

const STORAGE_KEY = 'acadia-theme-palette-id';

/**
 * The full token set a component reads: every field of the static `T` export,
 * with the brand-family fields (BrandPalette's keys) widened from theme.ts's
 * `as const` literal types to plain `string` -- since a palette swap really
 * does replace "#17181C" with any of the other four hexes, and the type has
 * to admit that. Everything else keeps whatever type it already had; no
 * palette ever touches it.
 *
 * IMPORTANT for scripts/check-contrast.mjs: keep every call site's local
 * binding named `T`, e.g. `const T = useTheme();` inside a component body,
 * not `const theme = useTheme()`. The checker recognises a property-access
 * chain only when it is literally rooted at an identifier named `T` -- a
 * different name makes it silently stop verifying that call site.
 */
export type Theme = Omit<typeof baseTheme, keyof BrandPalette> & BrandPalette;

type ThemeContextValue = {
  theme: Theme;
  paletteId: PaletteId;
  palettes: typeof PALETTE_LIST;
  isLoading: boolean;
  setPaletteId: (id: PaletteId) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * Saves a chosen theme to the signed-in person's account, so it follows them
 * to any phone. Registered by ThemeFollowsUser (inside the AuthProvider, which
 * sits under this provider); null while nobody is signed in.
 */
let saveForUser: ((id: PaletteId) => void) | null = null;
export function registerThemeSaver(fn: ((id: PaletteId) => void) | null) {
  saveForUser = fn;
}

/** The theme on screen now; read when an account has none saved yet. */
let currentId: PaletteId = DEFAULT_PALETTE_ID;
export function currentPaletteId(): PaletteId {
  return currentId;
}

/** Shows a theme without treating it as a new choice: used when a session starts. */
let applyFromSession: ((id: PaletteId) => void) | null = null;
export function applySessionTheme(id: string | null | undefined) {
  if (id && id in PALETTES) applyFromSession?.(id as PaletteId);
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [paletteId, setPaletteIdState] = useState<PaletteId>(DEFAULT_PALETTE_ID);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (isMounted && stored && stored in PALETTES) {
          currentId = stored as PaletteId;
          setPaletteIdState(stored as PaletteId);
        }
      } catch (error) {
        console.error('Unable to restore the saved theme:', error);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  // The phone remembers the last theme shown, so the app opens in the right
  // colours before anyone is signed in; the account is where it really lives.
  const showAndRemember = useCallback(async (id: PaletteId) => {
    currentId = id;
    setPaletteIdState(id);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, id);
    } catch (error) {
      console.error('Unable to save the chosen theme:', error);
    }
  }, []);

  useEffect(() => {
    applyFromSession = (id) => { void showAndRemember(id); };
    return () => { applyFromSession = null; };
  }, [showAndRemember]);

  const setPaletteId = useCallback(async (id: PaletteId) => {
    await showAndRemember(id);
    saveForUser?.(id);
  }, [showAndRemember]);

  // Base theme spread first, then the active palette's brand-family fields
  // override it -- everything else (text colours, status colours, spacing)
  // is untouched by theme choice. Memoised on paletteId so components doing
  // `useMemo(() => makeStyles(T), [T])` only recompute when it actually changes.
  const theme = useMemo<Theme>(
    () => ({ ...baseTheme, ...PALETTES[paletteId] }),
    [paletteId],
  );

  const value = useMemo(
    () => ({ theme, paletteId, palettes: PALETTE_LIST, isLoading, setPaletteId }),
    [theme, paletteId, isLoading, setPaletteId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Returns the active token set. Bind it locally as `T` -- see the note on
 * `Theme` above for why the name matters to the contrast checker.
 */
export function useTheme(): Theme {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return context.theme;
}

/** For the settings screen: the picker itself needs the id list and setter, not just the tokens. */
export function useThemePicker() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemePicker must be used within a ThemeProvider.');
  }
  return context;
}
