import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import gsap from 'gsap';

// Visitor settings from the accessibility menu. Each one is applied as a class
// on <html> (styles in styles/accessibility.css) and saved in localStorage so it
// stays across pages and visits. Nothing changes until the visitor picks an option.

const STORAGE_KEY = 'a11ySettings';

export const TEXT_SCALES = [100, 115, 130, 150]; // percent of the browser's font size

export const DEFAULT_A11Y_SETTINGS = {
    textScale: 0, // index into TEXT_SCALES
    highContrast: false,
    grayscale: false,
    highlightLinks: false,
    readableFont: false,
    stopAnimations: false,
    bigCursor: false
};

const CLASS_BY_SETTING = {
    highlightLinks: 'a11y-highlight-links',
    readableFont: 'a11y-readable-font',
    stopAnimations: 'a11y-stop-animations',
    bigCursor: 'a11y-big-cursor'
};

function readSaved() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_A11Y_SETTINGS;
        const saved = JSON.parse(raw);
        const merged = { ...DEFAULT_A11Y_SETTINGS };
        Object.keys(merged).forEach((key) => {
            if (typeof saved[key] === typeof merged[key]) merged[key] = saved[key];
        });
        merged.textScale = Math.min(Math.max(0, merged.textScale | 0), TEXT_SCALES.length - 1);
        return merged;
    } catch (_) {
        return DEFAULT_A11Y_SETTINGS;
    }
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return false;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    });

    useEffect(() => {
        if (!window.matchMedia) return undefined;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => setReduced(mq.matches);
        mq.addEventListener?.('change', onChange);
        return () => mq.removeEventListener?.('change', onChange);
    }, []);

    return reduced;
}

const AccessibilityContext = createContext({
    settings: DEFAULT_A11Y_SETTINGS,
    updateSetting: () => {},
    resetSettings: () => {},
    reducedMotion: false
});

export const useAccessibility = () => useContext(AccessibilityContext);

/** True when the OS asks for less motion or the visitor chose "stop animations". */
export const useReducedMotion = () => useContext(AccessibilityContext).reducedMotion;

export function AccessibilityProvider({ children }) {
    const [settings, setSettings] = useState(readSaved);
    const prefersReducedMotion = usePrefersReducedMotion();

    useEffect(() => {
        const root = document.documentElement;
        Object.entries(CLASS_BY_SETTING).forEach(([key, className]) => {
            root.classList.toggle(className, !!settings[key]);
        });

        // Filters go on <html>: the root element is the one place a filter does
        // not break position: fixed (header, floating buttons, dialogs).
        const filters = [];
        if (settings.highContrast) filters.push('contrast(1.5)');
        if (settings.grayscale) filters.push('grayscale(1)');
        root.style.filter = filters.join(' ');

        root.style.fontSize = settings.textScale > 0 ? `${TEXT_SCALES[settings.textScale]}%` : '';

        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (_) {
            // Private mode or blocked storage: settings still apply for this visit
        }
    }, [settings]);

    // Remove everything when the public site unmounts (e.g. going to /admin)
    useEffect(() => () => {
        const root = document.documentElement;
        Object.values(CLASS_BY_SETTING).forEach((className) => root.classList.remove(className));
        root.style.filter = '';
        root.style.fontSize = '';
    }, []);

    const updateSetting = useCallback((key, value) => {
        setSettings((prev) => ({ ...prev, [key]: value }));
    }, []);

    const resetSettings = useCallback(() => setSettings(DEFAULT_A11Y_SETTINGS), []);

    const reducedMotion = prefersReducedMotion || settings.stopAnimations;

    // GSAP scroll reveals (home and product pages) are JS, so CSS can't stop
    // them: run them 100x faster so they land on their final state at once.
    useEffect(() => {
        gsap.globalTimeline.timeScale(reducedMotion ? 100 : 1);
        return () => gsap.globalTimeline.timeScale(1);
    }, [reducedMotion]);

    const value = useMemo(() => ({
        settings,
        updateSetting,
        resetSettings,
        reducedMotion
    }), [settings, updateSetting, resetSettings, reducedMotion]);

    return (
        <AccessibilityContext.Provider value={value}>
            {children}
        </AccessibilityContext.Provider>
    );
}
