import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { isThemeType, ThemeContext, THEMES, ThemeType } from './theme';

const STORAGE_KEY = 'grainrad-theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setTheme] = useState<ThemeType>(() => {
        try {
            const storedTheme = localStorage.getItem(STORAGE_KEY);
            return isThemeType(storedTheme) ? storedTheme : 'default';
        } catch {
            return 'default';
        }
    });

    useEffect(() => {
        document.body.classList.remove('theme-vt320', 'theme-cassette', 'theme-coldwar');
        if (theme !== 'default') document.body.classList.add(`theme-${theme}`);

        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            // Storage can be disabled in private or locked-down browser contexts.
        }
    }, [theme]);

    return (
        <ThemeContext.Provider value={{ theme, setTheme, themes: THEMES }}>
            {children}
        </ThemeContext.Provider>
    );
}