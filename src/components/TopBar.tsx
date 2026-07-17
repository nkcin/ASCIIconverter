import { EFFECT_CATEGORIES, EffectType } from '../types/effects';
import { useTheme } from '../hooks/useTheme';

interface TopBarProps {
    activeEffect: EffectType;
    fps: number;
    isProcessing: boolean;
    rendererName: string;
    onReset: () => void;
}

export function TopBar({ activeEffect, fps, isProcessing, rendererName, onReset }: TopBarProps) {
    const { theme, setTheme, themes } = useTheme();
    const effectName = EFFECT_CATEGORIES
        .flatMap((category) => category.effects)
        .find((effect) => effect.id === activeEffect)?.name ?? activeEffect;

    return (
        <header className="h-9 shrink-0 border-b border-term-border bg-term-panel flex items-center justify-between px-3">
            <div className="flex items-center gap-2.5 min-w-0">
                <span
                    className={`w-2.5 h-2.5 shrink-0 rounded-full ${isProcessing
                        ? 'bg-green-500 animate-pulse shadow-[0_0_8px_2px_rgba(34,197,94,0.6)]'
                        : 'bg-term-text-dim'
                    }`}
                    aria-hidden="true"
                />
                <span className="text-term-text text-[13px] truncate">{effectName}</span>
                <span className="text-term-text-dim text-[10px] hidden lg:inline">{rendererName}</span>
            </div>

            <div className="flex items-center gap-3">
                {fps > 0 && (
                    <span className="text-term-text-dim text-[11px] tabular-nums" aria-label={`${fps} frames per second`}>
                        {fps} FPS
                    </span>
                )}
            </div>

            <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[10px] text-term-text-dim">
                    <span className="hidden xl:inline">Theme</span>
                    <select
                        value={theme}
                        onChange={(event) => setTheme(event.target.value as typeof theme)}
                        className="bg-term-bg border border-term-border px-1.5 py-1 text-term-text focus:border-term-text-dim focus:outline-none"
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
                    className="px-2.5 py-1 text-[12px] text-term-text-dim hover:text-term-text border border-term-border hover:border-term-text-dim transition-colors"
                    title="Clear the source and restore all defaults"
                >
                    Reset project
                </button>
                <a
                    href="https://github.com/nkcbuilds/ASCIIconverter#readme"
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 text-term-text-dim hover:text-term-text transition-colors"
                    aria-label="Open project documentation"
                    title="Documentation"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                </a>
            </div>
        </header>
    );
}