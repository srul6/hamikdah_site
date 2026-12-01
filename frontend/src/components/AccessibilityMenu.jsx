import React, { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Drawer, IconButton, Tooltip, Typography } from '@mui/material';
import AccessibilityNewIcon from '@mui/icons-material/AccessibilityNew';
import CloseIcon from '@mui/icons-material/Close';
import TextIncreaseIcon from '@mui/icons-material/TextIncrease';
import TextDecreaseIcon from '@mui/icons-material/TextDecrease';
import ContrastIcon from '@mui/icons-material/Contrast';
import FilterBAndWIcon from '@mui/icons-material/FilterBAndW';
import LinkIcon from '@mui/icons-material/Link';
import FontDownloadIcon from '@mui/icons-material/FontDownload';
import MotionPhotosOffIcon from '@mui/icons-material/MotionPhotosOff';
import MouseIcon from '@mui/icons-material/Mouse';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DescriptionIcon from '@mui/icons-material/Description';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import { TEXT_SCALES, useAccessibility } from '../contexts/AccessibilityContext';

const RED = '#c53c21';
const CREAM = 'rgb(245, 240, 227)';
const INK = '#1d1d1f';

const HIDDEN_KEY = 'a11yButtonHidden';

const TOGGLES = [
    { key: 'highContrast', label: 'a11yHighContrast', Icon: ContrastIcon },
    { key: 'grayscale', label: 'a11yGrayscale', Icon: FilterBAndWIcon },
    { key: 'highlightLinks', label: 'a11yHighlightLinks', Icon: LinkIcon },
    { key: 'readableFont', label: 'a11yReadableFont', Icon: FontDownloadIcon },
    { key: 'stopAnimations', label: 'a11yStopAnimations', Icon: MotionPhotosOffIcon },
    { key: 'bigCursor', label: 'a11yBigCursor', Icon: MouseIcon }
];

const tileSx = (active) => ({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0.75,
    minHeight: 84,
    p: 1.25,
    borderRadius: 2,
    border: `2px solid ${RED}`,
    backgroundColor: active ? RED : '#fff',
    color: active ? CREAM : INK,
    fontSize: '0.95rem',
    fontWeight: 500,
    lineHeight: 1.25,
    textAlign: 'center',
    textTransform: 'none',
    '&:hover': {
        backgroundColor: active ? 'rgba(170, 50, 27, 1)' : 'rgba(199, 61, 34, 0.08)'
    },
    '& .MuiSvgIcon-root': { fontSize: 28 }
});

/** Floating accessibility button and the settings panel it opens. */
export default function AccessibilityMenu() {
    const { language, isHebrew } = useLanguage();
    const t = translations[language] || translations.HE;
    const { settings, updateSetting, resetSettings } = useAccessibility();
    const [open, setOpen] = useState(false);
    // A visitor can hide the floating button for the rest of this visit (it
    // comes back in a new tab or visit; the statement page stays in the footer).
    const [hidden, setHidden] = useState(() => {
        try {
            return window.sessionStorage.getItem(HIDDEN_KEY) === '1';
        } catch (_) {
            return false;
        }
    });

    const hideButton = () => {
        setHidden(true);
        try {
            window.sessionStorage.setItem(HIDDEN_KEY, '1');
        } catch (_) {
            // Storage blocked: hidden until the page reloads
        }
    };

    const changeTextScale = (delta) => {
        const next = Math.min(Math.max(0, settings.textScale + delta), TEXT_SCALES.length - 1);
        updateSetting('textScale', next);
    };

    return (
        <>
            {!hidden && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: '50%',
                        right: 0,
                        transform: 'translateY(-50%)',
                        zIndex: 1200
                    }}
                >
                    <Tooltip title={t.a11yMenuTitle} placement={isHebrew ? 'right' : 'left'}>
                        <IconButton
                            onClick={() => setOpen(true)}
                            aria-label={t.a11yMenuOpen}
                            aria-haspopup="dialog"
                            aria-expanded={open}
                            sx={{
                                width: { xs: 34, sm: 38 },
                                height: { xs: 34, sm: 38 },
                                borderRadius: '8px 0 0 8px',
                                backgroundColor: RED,
                                color: CREAM,
                                boxShadow: '0 1px 4px rgba(0, 0, 0, 0.15)',
                                opacity: 1,
                                transition: 'opacity 0.2s ease, background-color 0.2s ease',
                                '&:hover, &:focus-visible': { opacity: 1, backgroundColor: 'rgba(170, 50, 27, 1)' },
                                '& .MuiSvgIcon-root': { fontSize: { xs: 20, sm: 24 } }
                            }}
                        >
                            <AccessibilityNewIcon />
                        </IconButton>
                    </Tooltip>
                    <IconButton
                        onClick={hideButton}
                        aria-label={t.a11yHideButton}
                        sx={{
                            position: 'absolute',
                            top: -6,
                            left: -6,
                            width: 16,
                            height: 16,
                            p: 0,
                            backgroundColor: 'rgba(255, 255, 255, 0.85)',
                            color: '#66666b',
                            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)',
                            opacity: 0.6,
                            transition: 'opacity 0.2s ease',
                            '&:hover, &:focus-visible': { opacity: 1, backgroundColor: '#fff' },
                            '& .MuiSvgIcon-root': { fontSize: 11 }
                        }}
                    >
                        <CloseIcon />
                    </IconButton>
                </Box>
            )}

            <Drawer
                anchor="right"
                open={open}
                onClose={() => setOpen(false)}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        'aria-label': t.a11yMenuTitle,
                        sx: {
                            width: 340,
                            maxWidth: 'calc(100vw - 32px)',
                            backgroundColor: CREAM,
                            color: INK,
                            direction: isHebrew ? 'rtl' : 'ltr'
                        }
                    }
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2.5, py: 2, backgroundColor: RED, color: CREAM }}>
                    <Typography component="h2" sx={{ fontSize: '1.3rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <AccessibilityNewIcon aria-hidden />
                        {t.a11yMenuTitle}
                    </Typography>
                    <IconButton onClick={() => setOpen(false)} aria-label={t.a11yClose} sx={{ color: CREAM }}>
                        <CloseIcon />
                    </IconButton>
                </Box>

                <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    {/* Text size */}
                    <Box role="group" aria-labelledby="a11y-text-size-label">
                        <Typography id="a11y-text-size-label" sx={{ fontWeight: 600, mb: 1 }}>
                            {t.a11yTextSize}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, p: 1, borderRadius: 2, backgroundColor: '#fff', border: `2px solid ${RED}` }}>
                            <IconButton
                                onClick={() => changeTextScale(-1)}
                                disabled={settings.textScale === 0}
                                aria-label={t.a11yDecreaseText}
                                sx={{ color: RED }}
                            >
                                <TextDecreaseIcon />
                            </IconButton>
                            <Typography aria-live="polite" sx={{ fontWeight: 600, minWidth: 56, textAlign: 'center' }}>
                                {TEXT_SCALES[settings.textScale]}%
                            </Typography>
                            <IconButton
                                onClick={() => changeTextScale(1)}
                                disabled={settings.textScale === TEXT_SCALES.length - 1}
                                aria-label={t.a11yIncreaseText}
                                sx={{ color: RED }}
                            >
                                <TextIncreaseIcon />
                            </IconButton>
                        </Box>
                    </Box>

                    {/* On/off options */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
                        {TOGGLES.map(({ key, label, Icon }) => (
                            <Button
                                key={key}
                                onClick={() => updateSetting(key, !settings[key])}
                                aria-pressed={settings[key]}
                                sx={tileSx(settings[key])}
                            >
                                <Icon aria-hidden />
                                {t[label]}
                            </Button>
                        ))}
                    </Box>

                    <Button
                        onClick={resetSettings}
                        startIcon={<RestartAltIcon />}
                        sx={{ color: INK, border: `2px solid ${INK}`, borderRadius: 2, py: 1, fontSize: '1rem', '& .MuiButton-startIcon': { marginInlineStart: 0, marginInlineEnd: 1 } }}
                    >
                        {t.a11yReset}
                    </Button>

                    <Button
                        component={RouterLink}
                        to="/accessibility"
                        onClick={() => setOpen(false)}
                        startIcon={<DescriptionIcon />}
                        sx={{ color: RED, textDecoration: 'underline', fontSize: '1rem', '& .MuiButton-startIcon': { marginInlineStart: 0, marginInlineEnd: 1 } }}
                    >
                        {t.a11yStatement}
                    </Button>
                </Box>
            </Drawer>
        </>
    );
}
