import React, { useId } from 'react';
import {
  Box, Typography, TextField, Paper, Button, Switch, IconButton, Tooltip, Skeleton,
  InputAdornment, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  useMediaQuery, Alert
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { tokens } from '../theme';

/* ------------------------------------------------------------------ */
/* Page structure                                                     */
/* ------------------------------------------------------------------ */

export function PageHeader({ title, description, actions, back }) {
  return (
    <Box sx={{ mb: { xs: 2.5, md: 3.5 } }}>
      {back ? <Box sx={{ mb: 1.5 }}>{back}</Box> : null}
      <Box
        sx={{
          display: 'flex',
          alignItems: { xs: 'stretch', sm: 'flex-start' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 2
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h1" component="h1">{title}</Typography>
          {description ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 640 }}>
              {description}
            </Typography>
          ) : null}
        </Box>
        {actions ? (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', flexShrink: 0, '& > *': { flex: { xs: 1, sm: 'none' } } }}>
            {actions}
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}

/** Bordered white surface. */
export function Panel({ children, sx, ...rest }) {
  return (
    <Paper
      variant="outlined"
      sx={{ borderColor: tokens.border, borderRadius: `${tokens.radius}px`, boxShadow: tokens.shadowSm, overflow: 'hidden', ...sx }}
      {...rest}
    >
      {children}
    </Paper>
  );
}

/** A titled group of fields inside a form. */
export function Section({ title, description, actions, children, sx, contentSx }) {
  return (
    <Panel sx={sx}>
      {(title || actions) ? (
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            pt: 2.25,
            pb: description ? 0 : 0.5,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 2
          }}
        >
          <Box>
            {title ? <Typography variant="h3" component="h2">{title}</Typography> : null}
            {description ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>
            ) : null}
          </Box>
          {actions ? <Box sx={{ flexShrink: 0, display: 'flex', gap: 1 }}>{actions}</Box> : null}
        </Box>
      ) : null}
      <Box sx={{ p: { xs: 2, sm: 2.5 }, display: 'grid', gap: 2.25, ...contentSx }}>{children}</Box>
    </Panel>
  );
}

/** Responsive grid of fields: 1 column on phones, `cols` from `sm` up. */
export function FieldRow({ cols = 2, children, sx }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: `repeat(${cols}, minmax(0, 1fr))` }, ...sx }}>
      {children}
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields — label above input (no floating labels; RTL-safe)     */
/* ------------------------------------------------------------------ */

export function FieldLabel({ htmlFor, children, required, hint }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, mb: 0.75 }}>
      <Typography component="label" htmlFor={htmlFor} variant="subtitle2" sx={{ color: tokens.text }}>
        {children}
        {required ? <Box component="span" sx={{ color: 'error.main', marginInlineStart: '4px' }}>*</Box> : null}
      </Typography>
      {hint ? <Typography variant="caption" sx={{ color: tokens.textSubtle }}>{hint}</Typography> : null}
    </Box>
  );
}

/**
 * TextField with its label rendered above.
 * `dir="ltr"` makes the *input* left-to-right (English text, URLs, codes) while the label stays RTL.
 */
export function Field({ label, hint, required, dir, inputProps, id, sx, ...props }) {
  const autoId = useId();
  const fieldId = id || `f${autoId.replace(/:/g, '')}`;
  return (
    <Box sx={{ minWidth: 0, ...sx }}>
      {label ? <FieldLabel htmlFor={fieldId} required={required} hint={hint}>{label}</FieldLabel> : null}
      <TextField
        id={fieldId}
        required={required}
        inputProps={{ ...(dir ? { dir, style: { textAlign: dir === 'ltr' ? 'left' : 'right' } } : null), ...inputProps }}
        {...props}
      />
    </Box>
  );
}

/** Switch with a title and optional description — a full-width settings row. */
export function ToggleRow({ label, description, checked, onChange, disabled }) {
  const autoId = useId();
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        p: 1.5,
        paddingInlineStart: '16px',
        border: `1px solid ${tokens.border}`,
        borderRadius: `${tokens.radiusSm}px`,
        backgroundColor: tokens.surfaceMuted
      }}
    >
      <Box component="label" htmlFor={autoId} sx={{ cursor: disabled ? 'default' : 'pointer', minWidth: 0 }}>
        <Typography variant="subtitle2" sx={{ color: tokens.text }}>{label}</Typography>
        {description ? <Typography variant="caption" sx={{ display: 'block', mt: 0.25 }}>{description}</Typography> : null}
      </Box>
      <Switch id={autoId} checked={!!checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
    </Box>
  );
}

/** Segmented control (a row of mutually exclusive options). */
export function Segmented({ value, onChange, options, size = 'medium', ariaLabel }) {
  return (
    <Box
      role="radiogroup"
      aria-label={ariaLabel}
      sx={{
        display: 'inline-flex',
        p: '3px',
        gap: '2px',
        borderRadius: `${tokens.radiusSm + 1}px`,
        backgroundColor: '#efeff1',
        maxWidth: '100%',
        overflowX: 'auto'
      }}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Box
            key={String(opt.value)}
            component="button"
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            sx={{
              all: 'unset',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              px: size === 'small' ? 1.25 : 1.75,
              py: size === 'small' ? 0.5 : 0.75,
              borderRadius: `${tokens.radiusSm - 1}px`,
              fontSize: size === 'small' ? '0.8125rem' : '0.875rem',
              fontWeight: selected ? 600 : 500,
              color: selected ? tokens.text : tokens.textMuted,
              backgroundColor: selected ? tokens.surface : 'transparent',
              boxShadow: selected ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 120ms ease',
              '&:hover': { color: tokens.text },
              '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 1 }
            }}
          >
            {opt.icon || null}
            {opt.label}
            {opt.count != null ? (
              <Box component="span" sx={{ fontSize: '0.75rem', color: tokens.textSubtle, fontWeight: 500 }}>
                {opt.count}
              </Box>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}

export function SearchInput({ value, onChange, placeholder = 'חיפוש…', sx }) {
  return (
    <TextField
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      inputProps={{ 'aria-label': placeholder }}
      sx={{ maxWidth: { sm: 320 }, ...sx }}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <SearchIcon sx={{ fontSize: 18, color: tokens.textSubtle }} />
          </InputAdornment>
        ),
        endAdornment: value ? (
          <InputAdornment position="end">
            <IconButton size="small" aria-label="ניקוי חיפוש" onClick={() => onChange('')} sx={{ p: 0.25 }}>
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </InputAdornment>
        ) : null
      }}
    />
  );
}

/** Bar above a list: filters on one side, search on the other. */
export function Toolbar({ children, sx }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: { xs: 'stretch', sm: 'center' },
        flexDirection: { xs: 'column', sm: 'row' },
        justifyContent: 'space-between',
        gap: 1.5,
        mb: 2,
        ...sx
      }}
    >
      {children}
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Status & data display                                              */
/* ------------------------------------------------------------------ */

const STATUS_TONES = {
  success: { bg: '#dcfce7', fg: '#166534', dot: '#16a34a' },
  warning: { bg: '#fef3c7', fg: '#92400e', dot: '#d97706' },
  error: { bg: '#fee2e2', fg: '#991b1b', dot: '#dc2626' },
  info: { bg: '#dbeafe', fg: '#1e40af', dot: '#2563eb' },
  neutral: { bg: '#f1f1f3', fg: '#52525b', dot: '#a1a1aa' }
};

export function StatusPill({ tone = 'neutral', children, sx }) {
  const t = STATUS_TONES[tone] || STATUS_TONES.neutral;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1,
        py: '2px',
        borderRadius: 999,
        backgroundColor: t.bg,
        color: t.fg,
        fontSize: '0.75rem',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        lineHeight: 1.6,
        ...sx
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: t.dot, flexShrink: 0 }} />
      {children}
    </Box>
  );
}

export function Tag({ children, sx }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 1,
        py: '1px',
        borderRadius: '6px',
        border: `1px solid ${tokens.border}`,
        backgroundColor: tokens.surfaceMuted,
        color: tokens.text,
        fontSize: '0.75rem',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        maxWidth: '100%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        ...sx
      }}
    >
      {children}
    </Box>
  );
}

export function Thumb({ src, alt = '', size = 40, ratio = 1, sx }) {
  return (
    <Box
      sx={{
        width: size,
        height: Math.round(size / ratio),
        borderRadius: '6px',
        overflow: 'hidden',
        flexShrink: 0,
        border: `1px solid ${tokens.border}`,
        backgroundColor: tokens.surfaceMuted,
        ...sx
      }}
    >
      {src ? (
        <Box component="img" src={src} alt={alt} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : null}
    </Box>
  );
}

export function EmptyState({ icon, title, description, action, sx }) {
  return (
    <Box sx={{ textAlign: 'center', py: { xs: 6, md: 8 }, px: 3, ...sx }}>
      {icon ? (
        <Box
          sx={{
            width: 48,
            height: 48,
            mx: 'auto',
            mb: 2,
            borderRadius: '12px',
            display: 'grid',
            placeItems: 'center',
            backgroundColor: '#f1f1f3',
            color: tokens.textMuted,
            '& svg': { fontSize: 24 }
          }}
        >
          {icon}
        </Box>
      ) : null}
      <Typography variant="h3" component="p">{title}</Typography>
      {description ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 380, mx: 'auto' }}>
          {description}
        </Typography>
      ) : null}
      {action ? <Box sx={{ mt: 2.5 }}>{action}</Box> : null}
    </Box>
  );
}

/** Placeholder rows while a table loads. */
export function TableSkeleton({ rows = 5 }) {
  return (
    <Box sx={{ p: 2, display: 'grid', gap: 1.5 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <Skeleton variant="rounded" width={40} height={40} />
          <Box sx={{ flex: 1 }}>
            <Skeleton width="40%" height={18} />
            <Skeleton width="25%" height={14} />
          </Box>
          <Skeleton width={64} height={22} />
        </Box>
      ))}
    </Box>
  );
}

export function ErrorBanner({ error, onRetry, onClose, sx }) {
  if (!error) return null;
  return (
    <Alert
      severity="error"
      onClose={onClose}
      action={onRetry ? <Button size="small" color="inherit" onClick={onRetry}>נסו שוב</Button> : undefined}
      sx={{ mb: 2, ...sx }}
    >
      {error}
    </Alert>
  );
}

/* ------------------------------------------------------------------ */
/* Row actions                                                        */
/* ------------------------------------------------------------------ */

export function RowActions({ onEdit, onDelete, editLabel = 'עריכה', deleteLabel = 'מחיקה', children }) {
  return (
    <Box sx={{ display: 'inline-flex', gap: 0.25, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
      {children}
      {onEdit ? (
        <Tooltip title={editLabel}>
          <IconButton size="small" aria-label={editLabel} onClick={onEdit}>
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ) : null}
      {onDelete ? (
        <Tooltip title={deleteLabel}>
          <IconButton
            size="small"
            aria-label={deleteLabel}
            onClick={onDelete}
            sx={{ '&:hover': { color: 'error.main', backgroundColor: 'rgba(220,38,38,0.08)' } }}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ) : null}
    </Box>
  );
}

export function MoveButtons({ index, count, onMove, disabled }) {
  return (
    <Box sx={{ display: 'inline-flex', flexDirection: 'column', gap: 0 }} onClick={(e) => e.stopPropagation()}>
      <IconButton
        size="small"
        aria-label="הזזה למעלה"
        disabled={disabled || index === 0}
        onClick={() => onMove(index, -1)}
        sx={{ p: 0.125 }}
      >
        <KeyboardArrowUpIcon fontSize="small" />
      </IconButton>
      <IconButton
        size="small"
        aria-label="הזזה למטה"
        disabled={disabled || index === count - 1}
        onClick={() => onMove(index, 1)}
        sx={{ p: 0.125 }}
      >
        <KeyboardArrowDownIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog for create / edit forms                                     */
/* ------------------------------------------------------------------ */

export function FormDialog({
  open,
  onClose,
  title,
  description,
  onSubmit,
  submitLabel = 'שמירה',
  saving = false,
  submitDisabled = false,
  error,
  maxWidth = 'sm',
  children
}) {
  const fullScreen = useMediaQuery('(max-width:600px)');
  const handleClose = () => { if (!saving) onClose(); };
  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={maxWidth}
      fullWidth
      fullScreen={fullScreen}
      dir="rtl"
      PaperProps={{
        component: 'form',
        noValidate: true,
        onSubmit: (e) => { e.preventDefault(); if (!saving && !submitDisabled) onSubmit(); },
        sx: fullScreen ? { borderRadius: 0, border: 0 } : undefined
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, borderBottom: `1px solid ${tokens.border}` }}>
        <Box>
          {title}
          {description ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontWeight: 400 }}>{description}</Typography>
          ) : null}
        </Box>
        <IconButton size="small" aria-label="סגירה" onClick={handleClose} sx={{ mt: -0.5, marginInlineEnd: '-8px' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2.25, alignContent: 'start', pt: '20px !important' }}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {children}
      </DialogContent>
      <DialogActions sx={{ borderTop: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
        <Button variant="outlined" onClick={handleClose} disabled={saving}>ביטול</Button>
        <Button
          type="submit"
          variant="contained"
          disabled={saving || submitDisabled}
          startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
        >
          {saving ? 'שומר…' : submitLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Simple label/value list for detail views                           */
/* ------------------------------------------------------------------ */

export function DetailList({ items }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(96px, auto) 1fr', columnGap: 2, rowGap: 1.25 }}>
      {items.filter(Boolean).map(({ label, value }) => (
        <React.Fragment key={label}>
          <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{value ?? '—'}</Typography>
        </React.Fragment>
      ))}
    </Box>
  );
}
