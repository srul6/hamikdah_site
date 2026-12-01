import { createTheme, alpha } from '@mui/material/styles';

/**
 * Admin design tokens. Neutral, low-chroma surfaces with one dark primary;
 * colour is reserved for status (success / warning / error) and the brand mark.
 *
 * The admin is Hebrew / RTL: AdminApp renders inside an emotion cache with
 * stylis-plugin-rtl, which mirrors left/right in every style. Write styles in
 * LTR terms (or with logical properties, which the plugin leaves alone).
 */
export const tokens = {
  bg: '#f6f6f7',
  surface: '#ffffff',
  surfaceMuted: '#fafafa',
  border: '#e7e7ea',
  borderStrong: '#d6d6db',
  text: '#16161a',
  textMuted: '#6b6b76',
  textSubtle: '#9a9aa3',
  primary: '#18181b',
  brand: '#d8472a',
  radius: 10,
  radiusSm: 8,
  shadowSm: '0 1px 2px rgba(16, 16, 20, 0.04)',
  shadowMd: '0 4px 16px rgba(16, 16, 20, 0.06), 0 1px 3px rgba(16, 16, 20, 0.04)',
  shadowLg: '0 24px 64px rgba(16, 16, 20, 0.16)',
  sidebarWidth: 256,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "Heebo", "Rubik", "Assistant", Roboto, Arial, sans-serif'
};

const theme = createTheme({
  direction: 'rtl',
  palette: {
    mode: 'light',
    primary: { main: tokens.primary, contrastText: '#fff' },
    secondary: { main: tokens.brand },
    success: { main: '#16a34a', light: '#dcfce7', dark: '#166534' },
    warning: { main: '#d97706', light: '#fef3c7', dark: '#92400e' },
    error: { main: '#dc2626', light: '#fee2e2', dark: '#991b1b' },
    info: { main: '#2563eb', light: '#dbeafe', dark: '#1e40af' },
    background: { default: tokens.bg, paper: tokens.surface },
    text: { primary: tokens.text, secondary: tokens.textMuted, disabled: tokens.textSubtle },
    divider: tokens.border
  },
  shape: { borderRadius: tokens.radiusSm },
  typography: {
    fontFamily: tokens.fontFamily,
    fontSize: 14,
    h1: { fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.01em' },
    h2: { fontSize: '1.25rem', fontWeight: 650 },
    h3: { fontSize: '1.0625rem', fontWeight: 600 },
    h4: { fontSize: '0.9375rem', fontWeight: 600 },
    subtitle1: { fontSize: '0.9375rem', fontWeight: 600 },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 600 },
    body1: { fontSize: '0.9375rem' },
    body2: { fontSize: '0.875rem' },
    caption: { fontSize: '0.75rem', color: tokens.textMuted },
    overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.06em' },
    button: { textTransform: 'none', fontWeight: 600 }
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: { body: { backgroundColor: tokens.bg } }
    },
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true, size: 'medium' },
      styleOverrides: {
        root: {
          borderRadius: tokens.radiusSm,
          paddingInline: 14,
          minHeight: 36,
          transition: 'background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease',
          '&:focus-visible': { boxShadow: `0 0 0 3px ${alpha(tokens.primary, 0.18)}` }
        },
        sizeSmall: { minHeight: 30, paddingInline: 10, fontSize: '0.8125rem' },
        containedPrimary: { '&:hover': { backgroundColor: '#2c2c31' } },
        outlined: {
          borderColor: tokens.border,
          color: tokens.text,
          backgroundColor: tokens.surface,
          '&:hover': { borderColor: tokens.borderStrong, backgroundColor: tokens.surfaceMuted }
        },
        text: { color: tokens.text, '&:hover': { backgroundColor: alpha(tokens.primary, 0.05) } }
      }
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: tokens.radiusSm,
          color: tokens.textMuted,
          '&:hover': { backgroundColor: alpha(tokens.primary, 0.06), color: tokens.text },
          '&:focus-visible': { boxShadow: `0 0 0 3px ${alpha(tokens.primary, 0.18)}` }
        }
      }
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } }
    },
    MuiCard: {
      styleOverrides: {
        root: { border: `1px solid ${tokens.border}`, borderRadius: tokens.radius, boxShadow: tokens.shadowSm }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: tokens.surface,
          borderRadius: tokens.radiusSm,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: tokens.border, top: 0 },
          '& .MuiOutlinedInput-notchedOutline legend': { display: 'none' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: tokens.borderStrong },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: tokens.primary,
            borderWidth: 1,
            boxShadow: `0 0 0 3px ${alpha(tokens.primary, 0.08)}`
          },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: '#dc2626' },
          '&.Mui-disabled': { backgroundColor: tokens.surfaceMuted }
        },
        input: { paddingTop: 9, paddingBottom: 9, paddingLeft: 12, paddingRight: 12 },
        adornedStart: { paddingLeft: 12 },
        adornedEnd: { paddingRight: 10 },
        inputAdornedStart: { paddingLeft: 0 },
        inputAdornedEnd: { paddingRight: 0 },
        multiline: { padding: 0, '& textarea': { padding: '9px 12px' } }
      }
    },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiSelect: {
      styleOverrides: { select: { paddingRight: '32px !important' } }
    },
    MuiFormControlLabel: {
      styleOverrides: { label: { fontSize: '0.875rem' } }
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginInline: 2, marginTop: 6, fontSize: '0.75rem' } }
    },
    MuiSwitch: {
      styleOverrides: {
        root: { width: 40, height: 24, padding: 0, margin: 8 },
        switchBase: {
          padding: 3,
          '&.Mui-checked': {
            transform: 'translateX(16px)',
            color: '#fff',
            '& + .MuiSwitch-track': { backgroundColor: '#16a34a', opacity: 1 }
          },
          '&.Mui-disabled + .MuiSwitch-track': { opacity: 0.4 }
        },
        thumb: { width: 18, height: 18, boxShadow: '0 1px 2px rgba(0,0,0,0.2)' },
        track: { borderRadius: 12, backgroundColor: '#d4d4d8', opacity: 1 },
        sizeSmall: {
          width: 34,
          height: 20,
          '& .MuiSwitch-switchBase': { padding: 3, '&.Mui-checked': { transform: 'translateX(14px)' } },
          '& .MuiSwitch-thumb': { width: 14, height: 14 }
        }
      }
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 6, fontWeight: 500, height: 24 },
        sizeSmall: { height: 22, fontSize: '0.75rem' },
        label: { paddingInline: 8 }
      }
    },
    MuiTableContainer: {
      styleOverrides: { root: { borderRadius: tokens.radius } }
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: tokens.border, paddingTop: 12, paddingBottom: 12, paddingLeft: 16, paddingRight: 16 },
        head: {
          fontSize: '0.75rem',
          fontWeight: 600,
          color: tokens.textMuted,
          backgroundColor: tokens.surfaceMuted,
          paddingBlock: 10,
          whiteSpace: 'nowrap'
        },
        sizeSmall: { paddingBlock: 8 }
      }
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:last-of-type td': { borderBottom: 0 },
          '&.MuiTableRow-hover:hover': { backgroundColor: tokens.surfaceMuted }
        }
      }
    },
    MuiTablePagination: {
      styleOverrides: {
        root: { borderTop: `1px solid ${tokens.border}` },
        toolbar: { minHeight: 48, paddingInline: 12 },
        selectLabel: { fontSize: '0.8125rem' },
        displayedRows: { fontSize: '0.8125rem' }
      }
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 14, boxShadow: tokens.shadowLg, border: `1px solid ${tokens.border}` }
      }
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontSize: '1.0625rem', fontWeight: 650, padding: '18px 24px' } }
    },
    MuiDialogContent: {
      styleOverrides: { root: { padding: '20px 24px' }, dividers: { borderColor: tokens.border } }
    },
    MuiDialogActions: {
      styleOverrides: { root: { padding: '14px 24px', gap: 8, '& > :not(style) ~ :not(style)': { marginLeft: 0 } } }
    },
    MuiDrawer: {
      styleOverrides: { paper: { borderColor: tokens.border } }
    },
    MuiTooltip: {
      defaultProps: { arrow: false, enterDelay: 300 },
      styleOverrides: {
        tooltip: { backgroundColor: tokens.primary, fontSize: '0.75rem', fontWeight: 500, borderRadius: 6, padding: '5px 8px' }
      }
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: tokens.radiusSm, fontSize: '0.875rem' },
        standardInfo: { backgroundColor: '#eff6ff', color: '#1e3a8a' },
        standardWarning: { backgroundColor: '#fffbeb', color: '#78350f' },
        standardError: { backgroundColor: '#fef2f2', color: '#7f1d1d' },
        standardSuccess: { backgroundColor: '#f0fdf4', color: '#14532d' }
      }
    },
    MuiMenu: {
      styleOverrides: {
        paper: { border: `1px solid ${tokens.border}`, boxShadow: tokens.shadowMd, borderRadius: tokens.radiusSm }
      }
    },
    MuiMenuItem: {
      styleOverrides: { root: { fontSize: '0.875rem', minHeight: 36 } }
    },
    MuiCheckbox: {
      defaultProps: { size: 'small' }
    },
    MuiListItemIcon: {
      styleOverrides: { root: { minWidth: 32 } }
    },
    MuiSkeleton: {
      styleOverrides: { root: { backgroundColor: '#ececef' } }
    }
  }
});

export default theme;
