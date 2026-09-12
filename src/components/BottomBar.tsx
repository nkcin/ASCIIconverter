interface BottomBarProps {
    zoom: number;
    setZoom: (zoom: number) => void;
    rendererName: string;
}

const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

export function BottomBar({ zoom, setZoom, rendererName }: BottomBarProps) {
    return (
        <footer className="h-10 shrink-0 border-t border-term-border bg-term-panel flex items-center justify-between px-2.5 sm:px-4 gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-term-text-dim text-[11px] tabular-nums w-12" aria-live="polite">
                    {zoom}%
                </span>
                <input
                    type="range"
                    min={10}
                    max={300}
                    step={5}
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.target.value))}
                    className="w-20 sm:w-24 h-1.5 bg-term-border appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-term-text-bright"
                    aria-label="Preview zoom"
                />
                <div className="hidden lg:flex items-center gap-1">
                    {ZOOM_PRESETS.map((preset) => (
                        <button
                            type="button"
                            key={preset}
                            onClick={() => setZoom(preset)}
                            className={`min-h-7 px-1.5 py-0.5 text-[10px] border transition-colors ${zoom === preset
                                ? 'border-term-accent text-term-accent'
                                : 'border-term-border text-term-text-dim hover:border-term-text hover:text-term-text'
                            }`}
                        >
                            {preset}%
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex items-center gap-2 text-term-text-dim text-[11px] whitespace-nowrap">
                <span>Ready</span>
                <span className="opacity-50 hidden sm:inline" aria-hidden="true">|</span>
                <span className="hidden sm:inline">{rendererName}</span>
                <span className="opacity-50 hidden sm:inline" aria-hidden="true">|</span>
                <span className="hidden sm:inline">Local only</span>
            </div>
        </footer>
    );
}
