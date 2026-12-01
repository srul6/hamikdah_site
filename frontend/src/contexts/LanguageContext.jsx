import React, { createContext, useContext, useEffect, useState } from 'react';

const LanguageContext = createContext();

export const useLanguage = () => {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
};

export const LanguageProvider = ({ children }) => {
    // Get language from localStorage or default to Hebrew
    const [language, setLanguage] = useState(() => {
        const savedLanguage = localStorage.getItem('language');
        return savedLanguage || 'HE';
    });

    const toggleLanguage = () => {
        setLanguage(prev => {
            const newLanguage = prev === 'HE' ? 'EN' : 'HE';
            // Save to localStorage
            localStorage.setItem('language', newLanguage);
            return newLanguage;
        });
    };

    // Tell screen readers which language the page is in (lang only; layout
    // direction is handled per component, so `dir` is left alone).
    useEffect(() => {
        document.documentElement.setAttribute('lang', language === 'EN' ? 'en' : 'he');
    }, [language]);

    const value = {
        language,
        toggleLanguage,
        isHebrew: language === 'HE',
        isEnglish: language === 'EN'
    };

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
};
