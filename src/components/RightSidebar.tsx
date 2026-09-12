import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { EFFECT_CATEGORIES, EffectSettings, EffectType } from '../types/effects';
import type { PreviewMode } from './Editor';

interface RightSidebarProps {
    activeEffect: EffectType;
    settings: EffectSettings;
    setSettings: Dispatch<SetStateAction<EffectSettings>>;
    canExport: boolean;
    previewMode: PreviewMode;
    setPreviewMode: (mode: PreviewMode) => void;
    onResetSettings: () => void;
    onExport: (format: EffectSettings['format']) => void | boolean | Promise<void | boolean>;
    exportError?: string | null;
}

export function RightSidebar({
    activeEffect,
    settings,
    setSettings,
    canExport,
    previewMode,
    setPreviewMode,
    onResetSettings,
    onExport,
    exportError = null,
}: RightSidebarProps) {
    const updateSetting = <Key extends keyof EffectSettings>(key: Key, value: EffectSettings[Key]) => {
        setSettings((current) => ({ ...current, [key]: value }));
    };

    const effectName = EFFECT_CATEGORIES
        .flatMap((category) => category.effects)
        .find((effect) => effect.id === activeEffect)?.name ?? activeEffect;

    const usesCharacterSet = activeEffect === 'ascii' || activeEffect === 'matrix-rain';
    const usesCharacterScale = usesCharacterSet || activeEffect === 'edge-lines';
    const isEdgeEffect = activeEffect === 'edge-detection' || activeEffect === 'edge-lines';
    const isHalftoneEffect = activeEffect === 'halftone' || activeEffect === 'halftone-cmyk' || activeEffect === 'halftone-dots';

    return (
        <aside className="w-[min(356px,92vw)] xl:w-[356px] h-full shrink-0 border-l border-term-border bg-term-panel flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-term-border flex items-center justify-between gap-3">
                <span className="text-term-text text-[11px] font-medium uppercase tracking-[0.08em]">Settings</span>
                <button type="button" onClick={onResetSettings} className="min-h-7 px-1 text-term-text-dim text-[11px] hover:text-term-text transition-colors">
                    Reset settings
                </button>
            </div>

            <div className="flex-1 overflow-y-auto">
                <div className="px-4 py-3 border-b border-term-border">
                    <span className="text-term-text-bright text-[14px] font-medium truncate">{effectName}</span>
                </div>

                <SettingsSection title="Preview">
                    <div className="grid grid-cols-3 gap-1">
                        {(['processed', 'split', 'original'] as const).map((mode) => (
                            <button
                                type="button"
                                key={mode}
                                onClick={() => setPreviewMode(mode)}
                                className={`min-h-8 px-2 py-1 text-[10px] uppercase border transition-colors ${previewMode === mode ? 'border-term-accent bg-term-accent/10 text-term-accent' : 'border-term-border text-term-text-dim hover:border-term-text hover:text-term-text'}`}
                                aria-pressed={previewMode === mode}
                            >
                                {mode}
                            </button>
                        ))}
                    </div>
                </SettingsSection>

                {usesCharacterScale && (
                    <SettingsSection title="Characters">
                        {usesCharacterSet && (
                            <>
                                <SelectField
                                    label="Character set"
                                    value={settings.characterSet}
                                    onChange={(value) => updateSetting('characterSet', value as EffectSettings['characterSet'])}
                                    options={[
                                        { value: 'standard', label: 'Standard' },
                                        { value: 'extended', label: 'Extended' },
                                        { value: 'blocks', label: 'Blocks' },
                                        { value: 'custom', label: 'Custom' },
                                    ]}
                                />
                                {settings.characterSet === 'custom' && (
                                    <label className="block space-y-1">
                                        <span className="text-term-text-dim text-[10px]">Custom ramp (dark to light)</span>
                                        <input
                                            type="text"
                                            value={settings.customCharacters}
                                            maxLength={64}
                                            onChange={(event) => updateSetting('customCharacters', event.target.value)}
                                            className="w-full min-h-8 px-2.5 py-1.5 text-[11px] bg-term-bg border border-term-border text-term-text focus:border-term-text-dim"
                                        />
                                    </label>
                                )}
                            </>
                        )}
                        <SliderField label="Character scale" value={settings.spacing} min={0.5} max={1.5} step={0.05} onChange={(value) => updateSetting('spacing', value)} />
                    </SettingsSection>
                )}

                <SettingsSection title="Image">
                    <SliderField label="Cell size" value={settings.cellSize} min={2} max={32} step={1} onChange={(value) => updateSetting('cellSize', value)} />
                    <SliderField label="Brightness" value={settings.brightness} min={-100} max={100} step={1} onChange={(value) => updateSetting('brightness', value)} />
                    <SliderField label="Contrast" value={settings.contrast} min={-100} max={100} step={1} onChange={(value) => updateSetting('contrast', value)} />
                    {(activeEffect === 'threshold' || isEdgeEffect) && (
                        <SliderField label="Threshold" value={settings.threshold} min={0} max={1} step={0.01} onChange={(value) => updateSetting('threshold', value)} />
                    )}
                </SettingsSection>

                {activeEffect === 'pixel-sorting' && (
                    <SettingsSection title="Pixel sorting">
                        <SelectField
                            label="Direction"
                            value={settings.sortDirection}
                            onChange={(value) => updateSetting('sortDirection', value as EffectSettings['sortDirection'])}
                            options={[
                                { value: 'horizontal', label: 'Horizontal' },
                                { value: 'vertical', label: 'Vertical' },
                            ]}
                        />
                        <SelectField
                            label="Comparator"
                            value={settings.sortComparator}
                            onChange={(value) => updateSetting('sortComparator', value as EffectSettings['sortComparator'])}
                            options={[
                                { value: 'luma', label: 'Brightness' },
                                { value: 'hue', label: 'Hue' },
                                { value: 'saturation', label: 'Saturation' },
                            ]}
                        />
                        <SliderField label="Sort threshold" value={settings.sortThreshold} min={0} max={1} step={0.01} onChange={(value) => updateSetting('sortThreshold', value)} />
                    </SettingsSection>
                )}

                {activeEffect === 'dithering' && (
                    <SettingsSection title="Dithering">
                        <SelectField
                            label="Algorithm"
                            value={settings.ditherAlgorithm}
                            onChange={(value) => updateSetting('ditherAlgorithm', value as EffectSettings['ditherAlgorithm'])}
                            options={[
                                { value: 'bayer', label: 'Bayer (ordered)' },
                                { value: 'floyd-steinberg', label: 'Floyd–Steinberg' },
                            ]}
                        />
                        <SelectField
                            label="Palette"
                            value={settings.colorPalette}
                            onChange={(value) => updateSetting('colorPalette', value as EffectSettings['colorPalette'])}
                            options={[
                                { value: '1bit', label: 'Foreground / background' },
                                { value: 'gameboy', label: 'Game Boy' },
                                { value: 'sepia', label: 'Sepia' },
                            ]}
                        />
                    </SettingsSection>
                )}

                {activeEffect === 'matrix-rain' && (
                    <SettingsSection title="Matrix rain">
                        <SliderField label="Speed" value={settings.speed} min={0.1} max={5} step={0.1} onChange={(value) => updateSetting('speed', value)} />
                        <SliderField label="Trail length" value={settings.trailLength} min={2} max={50} step={1} onChange={(value) => updateSetting('trailLength', value)} />
                        <SliderField label="Glow" value={settings.glow} min={0} max={1} step={0.01} onChange={(value) => updateSetting('glow', value)} />
                        <SliderField label="Randomization" value={settings.randomization} min={0} max={1} step={0.01} onChange={(value) => updateSetting('randomization', value)} />
                    </SettingsSection>
                )}

                {activeEffect === 'vhs-glitch' && (
                    <SettingsSection title="VHS glitch">
                        <SliderField label="Tracking noise" value={settings.trackingNoise} min={0} max={1} step={0.01} onChange={(value) => updateSetting('trackingNoise', value)} />
                        <SliderField label="Tracking speed" value={settings.trackingSpeed} min={0.1} max={5} step={0.1} onChange={(value) => updateSetting('trackingSpeed', value)} />
                        <SliderField label="Color bleed" value={settings.colorBleed} min={0} max={1} step={0.01} onChange={(value) => updateSetting('colorBleed', value)} />
                        <SliderField label="Warp" value={settings.warpIntensity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('warpIntensity', value)} />
                        <SliderField label="Jitter" value={settings.jitterAmount} min={0} max={1} step={0.01} onChange={(value) => updateSetting('jitterAmount', value)} />
                    </SettingsSection>
                )}

                {isHalftoneEffect && (
                    <SettingsSection title="Halftone">
                        <SliderField label="Dot size" value={settings.dotSize} min={1} max={16} step={1} onChange={(value) => updateSetting('dotSize', value)} />
                        {activeEffect !== 'halftone-dots' && (
                            <SliderField label="Dot angle" value={settings.dotAngle} min={0} max={90} step={1} onChange={(value) => updateSetting('dotAngle', value)} />
                        )}
                        {activeEffect === 'halftone' && (
                            <ToggleField label="CMYK separation" checked={settings.cmykSeparation} onChange={(value) => updateSetting('cmykSeparation', value)} />
                        )}
                    </SettingsSection>
                )}

                {activeEffect === 'grain' && (
                    <SettingsSection title="Film grain">
                        <SliderField label="Intensity" value={settings.grainIntensity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('grainIntensity', value)} />
                        <SliderField label="Grain size" value={settings.grainSize} min={0.5} max={3} step={0.1} onChange={(value) => updateSetting('grainSize', value)} />
                    </SettingsSection>
                )}

                {activeEffect === 'noise' && (
                    <SettingsSection title="Digital noise">
                        <SliderField label="Noise intensity" value={settings.noiseIntensity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('noiseIntensity', value)} />
                        <ToggleField label="Colored noise" checked={settings.noiseColor} onChange={(value) => updateSetting('noiseColor', value)} />
                    </SettingsSection>
                )}

                {activeEffect === 'scanlines' && (
                    <SettingsSection title="CRT">
                        <SliderField label="Scanline intensity" value={settings.scanlineIntensity} min={0} max={0.9} step={0.01} onChange={(value) => updateSetting('scanlineIntensity', value)} />
                        <SliderField label="Noise overlay" value={settings.noiseOverlayIntensity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('noiseOverlayIntensity', value)} />
                        <ToggleField label="Colored noise" checked={settings.noiseColor} onChange={(value) => updateSetting('noiseColor', value)} />
                    </SettingsSection>
                )}

                <SettingsSection title="Color">
                    <ToggleField label="Use source colors" checked={settings.colored} onChange={(value) => updateSetting('colored', value)} />
                    <ColorField label="Foreground" value={settings.fgColor} onChange={(value) => updateSetting('fgColor', value)} />
                    <ColorField label="Background" value={settings.bgColor} onChange={(value) => updateSetting('bgColor', value)} />
                    <SliderField label="Background opacity" value={settings.backgroundOpacity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('backgroundOpacity', value)} />
                </SettingsSection>

                <SettingsSection title="Post-processing">
                    <SliderField label="Effect opacity" value={settings.fxOpacity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('fxOpacity', value)} />
                    <SliderField label="Blur" value={settings.blur} min={0} max={10} step={0.1} onChange={(value) => updateSetting('blur', value)} />
                    {activeEffect !== 'invert' && (
                        <ToggleField label="Invert" checked={settings.invert} onChange={(value) => updateSetting('invert', value)} />
                    )}
                    {activeEffect !== 'scanlines' && (
                        <ToggleField label="Scanline overlay" checked={settings.scanlines} onChange={(value) => updateSetting('scanlines', value)} />
                    )}
                    {settings.scanlines && activeEffect !== 'scanlines' && (
                        <SliderField label="Scanline intensity" value={settings.scanlineIntensity} min={0} max={0.9} step={0.01} onChange={(value) => updateSetting('scanlineIntensity', value)} />
                    )}
                    {activeEffect !== 'noise' && activeEffect !== 'scanlines' && (
                        <>
                            <SliderField label="Noise overlay" value={settings.noiseOverlayIntensity} min={0} max={1} step={0.01} onChange={(value) => updateSetting('noiseOverlayIntensity', value)} />
                            {settings.noiseOverlayIntensity > 0 && (
                                <ToggleField label="Colored noise" checked={settings.noiseColor} onChange={(value) => updateSetting('noiseColor', value)} />
                            )}
                        </>
                    )}
                </SettingsSection>

                <SettingsSection title="Export">
                    <div className="grid grid-cols-4 gap-1">
                        {(['png', 'jpg', 'svg', 'text'] as const).map((format) => (
                            <button
                                type="button"
                                key={format}
                                onClick={() => updateSetting('format', format)}
                                className={`min-h-8 px-1.5 py-1 text-[10px] uppercase border transition-colors ${settings.format === format ? 'border-term-accent bg-term-accent/10 text-term-accent' : 'border-term-border text-term-text-dim hover:border-term-text hover:text-term-text'}`}
                                aria-pressed={settings.format === format}
                            >
                                {format}
                            </button>
                        ))}
                    </div>
                    {settings.format === 'jpg' && (
                        <SliderField label="JPEG quality" value={settings.quality} min={1} max={100} step={1} onChange={(value) => updateSetting('quality', value)} />
                    )}
                </SettingsSection>
            </div>

            <div className="p-4 border-t border-term-border space-y-2.5">
                {exportError && (
                    <p className="text-red-400 text-[10px]" role="alert">{exportError}</p>
                )}
                <button
                    type="button"
                    onClick={() => void onExport(settings.format)}
                    disabled={!canExport}
                    className={`w-full min-h-9 px-3 py-2 text-[12px] font-medium uppercase tracking-wide transition-colors ${canExport ? 'bg-term-text-bright text-term-bg hover:bg-term-accent' : 'bg-term-border text-term-text-dim cursor-not-allowed'}`}
                >
                    Export {settings.format.toUpperCase()}
                </button>
                {settings.format === 'svg' && (
                    <p className="text-term-text-dim text-[9px] leading-snug">
                        SVG is a vector ASCII grid from the source (characters + colors), not a path trace of the pixel preview.
                    </p>
                )}
                {settings.format === 'text' && (
                    <p className="text-term-text-dim text-[9px] leading-snug">
                        Text export samples the source brightness grid with your cell size, charset, and adjustments.
                    </p>
                )}
            </div>
        </aside>
    );
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="px-4 py-3 border-b border-term-border">
            <h2 className="text-term-text text-[11px] font-medium uppercase tracking-[0.08em] block mb-2.5">{title}</h2>
            <div className="space-y-2.5">{children}</div>
        </section>
    );
}

interface SliderFieldProps {
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
}

function SliderField({ label, value, min, max, step, onChange }: SliderFieldProps) {
    return (
        <label className="block space-y-1.5">
            <span className="flex justify-between gap-3 text-[11px] leading-snug">
                <span className="text-term-text-dim">{label}</span>
                <span className="text-term-text tabular-nums">{step < 1 ? value.toFixed(step < 0.1 ? 2 : 1) : value}</span>
            </span>
            <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(event) => onChange(Number(event.target.value))}
                className="w-full h-1.5 bg-term-border appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-term-text-bright"
            />
        </label>
    );
}

interface SelectFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
}

function SelectField({ label, value, onChange, options }: SelectFieldProps) {
    return (
        <label className="block space-y-1.5">
            <span className="text-term-text-dim text-[11px]">{label}</span>
            <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full min-h-8 px-2.5 py-1.5 text-[11px] bg-term-bg border border-term-border text-term-text focus:border-term-text-dim">
                {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </label>
    );
}

function ToggleField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
    return (
        <label className="min-h-7 flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-term-text-dim text-[11px]">{label}</span>
            <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="w-4 h-4 shrink-0 accent-term-accent" />
        </label>
    );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
    return (
        <label className="min-h-7 flex items-center justify-between gap-3">
            <span className="text-term-text-dim text-[11px]">{label}</span>
            <span className="flex items-center gap-2">
                <span className="text-term-text text-[10px] uppercase tabular-nums">{value}</span>
                <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="w-8 h-7 bg-transparent border border-term-border cursor-pointer" />
            </span>
        </label>
    );
}
