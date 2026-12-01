import React, { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { Container, Typography, Paper, Link } from '@mui/material';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import { legalTitleSx, legalSectionHeadingSx, legalBodySx, legalListSx } from '../styles/legalPageTypography';

const TITLE_COLOR = 'rgb(229, 90, 61)';
const CONTACT_EMAIL = 'hamikdash.today@gmail.com';
const CONTACT_PHONE_DISPLAY = '053-2405276';
const CONTACT_PHONE_LINK = '+972532405276';

export default function AccessibilityStatement() {
    const { isHebrew } = useLanguage();
    const t = translations[isHebrew ? 'HE' : 'EN'];

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    const sectionTitle = (text) => (
        <Typography color={TITLE_COLOR} variant="h5" component="h2" sx={legalSectionHeadingSx}>{text}</Typography>
    );

    return (
        <Container maxWidth="md" sx={{ py: 4, mt: 0 }}>
            <Helmet>
                <title>{t.a11yStatementTitle}</title>
            </Helmet>
            <Paper elevation={3} sx={{ p: 4, borderRadius: 2, direction: isHebrew ? 'rtl' : 'ltr' }}>
                <Typography color={TITLE_COLOR} variant="h4" component="h1" align="center" sx={legalTitleSx}>
                    {t.a11yStatementTitle}
                </Typography>
                <Typography paragraph sx={legalBodySx}>{t.a11yStatementIntro}</Typography>

                {sectionTitle(t.a11yStatementLevelTitle)}
                <Typography paragraph sx={legalBodySx}>{t.a11yStatementLevelText}</Typography>

                {sectionTitle(t.a11yStatementDoneTitle)}
                <Typography component="ul" sx={legalListSx}>
                    {t.a11yStatementDoneItems.map((item, i) => <li key={i}>{item}</li>)}
                </Typography>

                {sectionTitle(t.a11yStatementMenuTitle)}
                <Typography paragraph sx={legalBodySx}>{t.a11yStatementMenuText}</Typography>

                {sectionTitle(t.a11yStatementLimitsTitle)}
                <Typography paragraph sx={legalBodySx}>{t.a11yStatementLimitsText}</Typography>

                {sectionTitle(t.a11yStatementContactTitle)}
                <Typography paragraph sx={legalBodySx}>{t.a11yStatementContactText}</Typography>
                <Typography component="ul" sx={legalListSx}>
                    <li>
                        {t.a11yStatementEmailLabel}{' '}
                        <Link href={`mailto:${CONTACT_EMAIL}`} color="primary" sx={{ fontSize: 'inherit' }}>{CONTACT_EMAIL}</Link>
                    </li>
                    <li>
                        {t.a11yStatementPhoneLabel}{' '}
                        <Link href={`tel:${CONTACT_PHONE_LINK}`} color="primary" sx={{ fontSize: 'inherit', direction: 'ltr', unicodeBidi: 'embed' }}>{CONTACT_PHONE_DISPLAY}</Link>
                    </li>
                </Typography>

                <Typography paragraph sx={{ ...legalBodySx, mt: 2, color: 'text.secondary' }}>{t.a11yStatementUpdated}</Typography>
            </Paper>
        </Container>
    );
}
