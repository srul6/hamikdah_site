import React from 'react';
import { Box } from '@mui/material';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';

/**
 * "Skip to main content" link for keyboard users. Hidden until it receives
 * focus (the first Tab press on a page), so it never changes the design.
 */
export default function SkipToContentLink({ targetId }) {
    const { language, isHebrew } = useLanguage();
    const t = translations[language] || translations.HE;

    const handleClick = (e) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        e.preventDefault();
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
    };

    return (
        <Box
            component="a"
            href={`#${targetId}`}
            onClick={handleClick}
            sx={{
                position: 'fixed',
                top: 8,
                [isHebrew ? 'right' : 'left']: 8,
                zIndex: 20000,
                px: 2,
                py: 1,
                borderRadius: 1,
                backgroundColor: 'rgba(199, 61, 34, 1)',
                color: 'rgb(245, 240, 227)',
                fontWeight: 600,
                textDecoration: 'none',
                direction: isHebrew ? 'rtl' : 'ltr',
                transform: 'translateY(-200%)',
                '&:focus, &:focus-visible': {
                    transform: 'translateY(0)'
                }
            }}
        >
            {t.a11ySkipToContent}
        </Box>
    );
}
