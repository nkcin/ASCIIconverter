import { createContext } from 'react';

export type ThemeType = 'default' | 'vt320' | 'cassette' | 'coldwar';

export interface ThemeDefinition {
    id: ThemeType;
    name: string;
    description: string;
}

export interface ThemeContextValue {
    theme: ThemeType;
    setTheme: (theme: ThemeType) => void;
    themes: ThemeDefinition[];
}

export const THEMES: ThemeDefinition[] = [
    { id: 'default', name: 'Monochrome', description: 'Clean grayscale terminal' },
    { id: 'vt320', name: 'VT320', description: 'Amber phosphor CRT' },
    { id: 'cassette', name: 'Cassette', description: 'Green terminal with vignette' },
    { id: 'coldwar', name: 'Cold War', description: 'Radar grid aesthetic' },
];

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function isThemeType(value: string | null): value is ThemeType {
    return THEMES.some((theme) => theme.id === value);
}