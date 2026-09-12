import { useCallback, useRef, useState, type DragEvent } from 'react';
import { EffectType, EFFECT_CATEGORIES, PRESETS, Preset } from '../types/effects';

interface LeftSidebarProps {
    activeEffect: EffectType;
    setActiveEffect: (effect: EffectType) => void;
    onFileSelect: (file: File) => void;
    onWebcam: () => void;
    hasSource: boolean;
    inputError: string | null;
    onPresetSelect: (preset: Preset) => void;
}

export function LeftSidebar({
    activeEffect,
    setActiveEffect,
    onFileSelect,
    onWebcam,
    hasSource,
    inputError,
    onPresetSelect,
}: LeftSidebarProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [expandedCategories, setExpandedCategories] = useState<string[]>(
        EFFECT_CATEGORIES.map((c) => c.name)
    );
    const [showEffects, setShowEffects] = useState(true);
    const [showPresets, setShowPresets] = useState(true);

    const handleDrop = useCallback((event: DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) onFileSelect(file);
    }, [onFileSelect]);

    const handleDragOver = useCallback((event: DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback(() => {
        setIsDragging(false);
    }, []);

    const toggleCategory = (name: string) => {
        setExpandedCategories((prev) =>
            prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
        );
    };

    return (
        <aside className="w-[min(300px,88vw)] xl:w-[300px] h-full shrink-0 border-r border-term-border bg-term-panel flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-term-border">
                <h1 className="text-term-text-bright text-[15px] font-medium leading-tight">Grainrad</h1>
                <p className="text-term-text-dim text-[11px] mt-0.5">Effects editor</p>
            </div>

            <div className="p-3 border-b border-term-border">
                <div className="flex items-center justify-between mb-2">
                    <span className="text-term-text text-[11px] font-medium uppercase tracking-[0.08em]">Input</span>
                    {hasSource && <span className="text-green-500 text-[11px]">Active</span>}
                </div>

                <button
                    type="button"
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full min-h-16 border border-dashed rounded cursor-pointer transition-colors px-3 py-3 text-center ${
                        isDragging ? 'border-term-accent bg-term-accent/10' : 'border-term-border hover:border-term-text-dim'
                    }`}
                >
                    <span className="block text-term-text text-[12px]">Drop file or click to browse</span>
                    <span className="block text-term-text-dim text-[10px] mt-1.5">Images, videos, GLB, glTF</span>
                </button>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,.glb,.gltf,model/gltf-binary,model/gltf+json"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) onFileSelect(file);
                        event.target.value = '';
                    }}
                    className="hidden"
                />

                {inputError && <p className="text-red-400 text-[10px] mt-1.5" role="alert">{inputError}</p>}

                <button
                    type="button"
                    onClick={onWebcam}
                    className="w-full min-h-8 mt-2 px-2.5 py-1.5 text-[12px] border border-term-border text-term-text-dim hover:border-term-text hover:text-term-text transition-colors flex items-center justify-center gap-1.5"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Use Webcam
                </button>
            </div>

            <div className="flex-1 overflow-y-auto">
                <div className="border-b border-term-border">
                    <button
                        type="button"
                        onClick={() => setShowEffects((prev) => !prev)}
                        className="w-full min-h-9 px-4 py-2 flex items-center justify-between text-left hover:bg-term-border/30 transition-colors"
                        aria-expanded={showEffects}
                    >
                        <span className="text-term-text text-[11px] font-medium uppercase tracking-[0.08em]">Effects</span>
                        <svg
                            className={`w-4 h-4 text-term-text-dim transition-transform pointer-events-none ${showEffects ? 'rotate-180' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                    </button>
                </div>

                {showEffects && EFFECT_CATEGORIES.map((category) => (
                    <div key={category.name} className="border-b border-term-border last:border-b-0">
                        <button
                            type="button"
                            onClick={() => toggleCategory(category.name)}
                            className="w-full min-h-8 px-4 py-1.5 flex items-center justify-between text-left hover:bg-term-border/30 transition-colors"
                            aria-expanded={expandedCategories.includes(category.name)}
                        >
                            <span className="text-term-text text-[12px] font-medium min-w-0 flex-1 truncate pr-2">{category.name}</span>
                            <svg
                                className={`w-4 h-4 text-term-text-dim transition-transform pointer-events-none ${expandedCategories.includes(category.name) ? 'rotate-180' : ''}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>

                        {expandedCategories.includes(category.name) && (
                            <div className="pb-1.5">
                                {category.effects.map((effect) => (
                                    <button
                                        type="button"
                                        key={effect.id}
                                        onClick={() => setActiveEffect(effect.id)}
                                        className={`w-full min-h-7 px-5 py-1 text-left text-[12px] transition-colors flex items-center gap-2 overflow-hidden ${
                                            activeEffect === effect.id
                                                ? 'text-term-accent bg-term-accent/10'
                                                : 'text-term-text-dim hover:text-term-text hover:bg-term-border/20'
                                        }`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full ${activeEffect === effect.id ? 'bg-term-accent' : 'bg-term-text-dim/30'}`} />
                                        <span className="min-w-0 flex-1 truncate">{effect.name}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                ))}

                <div className="border-t border-term-border">
                    <button
                        type="button"
                        onClick={() => setShowPresets(!showPresets)}
                        className="w-full min-h-9 px-4 py-2 flex items-center justify-between text-left hover:bg-term-border/30 transition-colors"
                        aria-expanded={showPresets}
                    >
                        <span className="text-term-text text-[11px] font-medium uppercase tracking-[0.08em]">Presets</span>
                        <svg
                            className={`w-4 h-4 text-term-text-dim transition-transform pointer-events-none ${showPresets ? 'rotate-180' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                    </button>

                    {showPresets && (
                        <div className="px-3 pb-2.5 space-y-0.5">
                            {PRESETS.map((preset) => (
                                <button
                                    type="button"
                                    key={preset.id}
                                    onClick={() => onPresetSelect(preset)}
                                    className="w-full min-h-7 px-2 py-1 text-[11px] text-term-text-dim hover:text-term-text hover:bg-term-border/30 transition-colors text-left truncate"
                                >
                                    {preset.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="px-4 py-2.5 border-t border-term-border flex gap-3 text-[11px] text-term-text-dim">
                <a href="https://github.com/nkcbuilds/ASCIIconverter" target="_blank" rel="noreferrer" className="py-1 hover:text-term-text">GitHub</a>
                <a href="https://github.com/nkcbuilds/ASCIIconverter#readme" target="_blank" rel="noreferrer" className="py-1 hover:text-term-text">About</a>
                <a href="https://github.com/nkcbuilds/ASCIIconverter/releases" target="_blank" rel="noreferrer" className="py-1 hover:text-term-text">Releases</a>
            </div>
        </aside>
    );
}
