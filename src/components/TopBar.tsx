import { EFFECT_CATEGORIES, EffectType } from '../types/effects';
import { useTheme } from '../hooks/useTheme';

interface TopBarProps {
    activeEffect: EffectType;
    fps: number;
    isProcessing: boolean;
    rendererName: string;
    onReset: () => void;
    onToggleLeft?: () => void;
    onToggleRight?: () => void;
    leftOpen?: boolean;
    rightOpen?: boolean;
}

export function TopBar({
    activeEffect,
    fps,
    isProcessing,
    rendererName,
    onReset,
    onToggleLeft,
    onToggleRight,
    leftOpen = false,
    rightOpen = false,
}: TopBarProps) {
    const { theme, setTheme, themes } = useTheme();
    const effectName = EFFECT_CATEGORIES
        .flatMap((category) => category.effects)
        .find((effect) => effect.id === activeEffect)?.name ?? activeEffect;

    return (
        <header className="h-11 shrink-0 border-b border-term-border bg-term-panel flex items-center justify-between px-2.5 sm:px-4 gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                {onToggleLeft && (
                    <button
                        type="button"
                        onClick={onToggleLeft}
                        className="lg:hidden min-w-8 min-h-8 p-1.5 border border-term-border text-term-text-dim hover:text-term-text hover:border-term-text-dim transition-colors"
                        aria-label={leftOpen ? 'Close effects panel' : 'Open effects panel'}
                        aria-expanded={leftOpen}
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h10M4 18h16" />
                        </svg>
                    </button>
                )}
                <span
                    className={`w-2.5 h-2.5 shrink-0 rounded-full ${isProcessing
                        ? 'bg-green-500 animate-pulse shadow-[0_0_8px_2px_rgba(34,197,94,0.6)]'
                        : 'bg-term-text-dim'
                    }`}
                    aria-hidden="true"
                />
                <span className="text-term-text-bright text-[13px] font-medium truncate">{effectName}</span>
                <span className="text-term-text-dim text-[11px] hidden xl:inline">{rendererName}</span>
            </div>

            <div className="hidden md:flex items-center gap-3">
                {fps > 0 && (
                    <span className="text-term-text-dim text-[11px] tabular-nums whitespace-nowrap" aria-label={`${fps} frames per second`}>
                        {fps} FPS
                    </span>
                )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-term-text-dim">
                    <span className="hidden xl:inline">Theme</span>
                    <select
                        value={theme}
                        onChange={(event) => setTheme(event.target.value as typeof theme)}
                        className="w-[78px] sm:w-auto min-h-8 bg-term-bg border border-term-border px-1.5 sm:px-2 py-1 text-term-text focus:border-term-text-dim"
                        aria-label="Interface theme"
                    >
                        {themes.map((item) => (
                            <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                    </select>
                </label>
                <button
                    type="button"
                    onClick={onReset}
                    className="min-h-8 px-2.5 py-1 text-[11px] sm:text-[12px] text-term-text-dim hover:text-term-text border border-term-border hover:border-term-text-dim transition-colors"
                    title="Clear the source and restore all defaults"
                >
                    Reset
                </button>
                <a
                    href="https://github.com/nkcbuilds/ASCIIconverter#readme"
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:inline-flex items-center justify-center min-w-8 min-h-8 p-1 text-term-text-dim hover:text-term-text transition-colors"
                    aria-label="Open project documentation"
                    title="Documentation"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                </a>
                {onToggleRight && (
                    <button
                        type="button"
                        onClick={onToggleRight}
                        className="lg:hidden min-w-8 min-h-8 p-1.5 border border-term-border text-term-text-dim hover:text-term-text hover:border-term-text-dim transition-colors"
                        aria-label={rightOpen ? 'Close settings panel' : 'Open settings panel'}
                        aria-expanded={rightOpen}
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                        </svg>
                    </button>
                )}
            </div>
        </header>
    );
}
