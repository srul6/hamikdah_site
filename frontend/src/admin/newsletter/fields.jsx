import React, { useId, useRef, useState } from 'react';
import { Box, Slider, Tooltip, IconButton, TextField, Typography } from '@mui/material';
import FormatBoldIcon from '@mui/icons-material/FormatBold';
import FormatItalicIcon from '@mui/icons-material/FormatItalic';
import InsertLinkIcon from '@mui/icons-material/InsertLink';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import FormatAlignRightIcon from '@mui/icons-material/FormatAlignRight';
import FormatAlignCenterIcon from '@mui/icons-material/FormatAlignCenter';
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeft';
import BlockIcon from '@mui/icons-material/Block';
import { FieldLabel, Segmented, FormDialog, Field } from '../components/ui';
import { tokens } from '../theme';
import { BRAND_COLORS } from './blocks';

/** Brand swatches + a custom colour. `allowNone` adds a "no colour" option (transparent background). */
export function ColorField({ label, value, onChange, allowNone = false }) {
  const id = useId();
  const current = (value || '').toLowerCase();
  const swatch = (color, title, content) => {
    const selected = current === (color || '').toLowerCase();
    return (
      <Tooltip title={title} key={title}>
        <Box
          component="button"
          type="button"
          aria-label={title}
          aria-pressed={selected}
          onClick={() => onChange(color)}
          sx={{
            all: 'unset',
            cursor: 'pointer',
            width: 24,
            height: 24,
            borderRadius: '50%',
            backgroundColor: color || 'transparent',
            border: `1px solid ${tokens.borderStrong}`,
            boxShadow: selected ? `0 0 0 2px #fff, 0 0 0 4px ${tokens.primary}` : 'none',
            display: 'grid',
            placeItems: 'center',
            color: tokens.textSubtle,
            '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 2 }
          }}
        >
          {content}
        </Box>
      </Tooltip>
    );
  };
  return (
    <Box>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {allowNone ? swatch('', 'ללא', <BlockIcon sx={{ fontSize: 16 }} />) : null}
        {BRAND_COLORS.map((c) => swatch(c.value, c.label))}
        <Tooltip title="צבע אחר">
          <Box
            component="input"
            id={id}
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff'}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label}: צבע אחר`}
            sx={{ width: 32, height: 26, p: 0, border: `1px solid ${tokens.border}`, borderRadius: '6px', background: 'none', cursor: 'pointer' }}
          />
        </Tooltip>
      </Box>
    </Box>
  );
}

export function SliderField({ label, value, onChange, min, max, step = 1, unit = 'px' }) {
  const id = useId();
  return (
    <Box>
      <FieldLabel htmlFor={id} hint={`${value}${unit}`}>{label}</FieldLabel>
      <Slider
        id={id}
        size="small"
        value={Number(value) || 0}
        min={min}
        max={max}
        step={step}
        onChange={(_, v) => onChange(v)}
        aria-label={label}
        sx={{ mx: 1, width: 'calc(100% - 16px)' }}
      />
    </Box>
  );
}

export function AlignField({ label = 'יישור', value, onChange }) {
  return (
    <Box>
      <FieldLabel>{label}</FieldLabel>
      <Segmented
        size="small"
        ariaLabel={label}
        value={value}
        onChange={onChange}
        options={[
          { value: 'right', label: 'ימין', icon: <FormatAlignRightIcon sx={{ fontSize: 16 }} /> },
          { value: 'center', label: 'מרכז', icon: <FormatAlignCenterIcon sx={{ fontSize: 16 }} /> },
          { value: 'left', label: 'שמאל', icon: <FormatAlignLeftIcon sx={{ fontSize: 16 }} /> }
        ]}
      />
    </Box>
  );
}

/**
 * Multiline text with a small toolbar that inserts the email markup:
 * **bold**, *italic*, [text](link) and "- " bullets.
 */
export function RichTextField({ label, value, onChange, rows = 5 }) {
  const id = useId();
  const ref = useRef(null);

  const wrap = (before, after = before, placeholder = 'טקסט') => {
    const el = ref.current;
    const text = value || '';
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const selected = text.slice(start, end) || placeholder;
    const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const bullets = () => {
    const el = ref.current;
    const text = value || '';
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const block = text.slice(lineStart, end) || 'פריט';
    const listed = block.split('\n').map((l) => (l.startsWith('- ') ? l : `- ${l}`)).join('\n');
    onChange(`${text.slice(0, lineStart)}${listed}${text.slice(end)}`);
  };

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://bmikdash.com');
  const selectionRef = useRef([0, 0]);
  const link = () => {
    const el = ref.current;
    selectionRef.current = el ? [el.selectionStart, el.selectionEnd] : [0, 0];
    setLinkOpen(true);
  };
  const insertLink = () => {
    const url = linkUrl.trim();
    setLinkOpen(false);
    if (!url) return;
    const el = ref.current;
    if (el) el.setSelectionRange(selectionRef.current[0], selectionRef.current[1]);
    wrap('[', `](${/^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`})`, 'טקסט הקישור');
  };

  const tools = [
    { label: 'מודגש', icon: <FormatBoldIcon fontSize="small" />, run: () => wrap('**') },
    { label: 'נטוי', icon: <FormatItalicIcon fontSize="small" />, run: () => wrap('*') },
    { label: 'קישור', icon: <InsertLinkIcon fontSize="small" />, run: link },
    { label: 'רשימה', icon: <FormatListBulletedIcon fontSize="small" />, run: bullets }
  ];

  return (
    <Box>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, overflow: 'hidden', '&:focus-within': { borderColor: tokens.primary } }}>
        <Box sx={{ display: 'flex', gap: 0.25, px: 0.5, py: 0.25, borderBottom: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
          {tools.map((t) => (
            <Tooltip title={t.label} key={t.label}>
              <IconButton size="small" aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={t.run}>
                {t.icon}
              </IconButton>
            </Tooltip>
          ))}
        </Box>
        <TextField
          id={id}
          inputRef={ref}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          multiline
          minRows={rows}
          fullWidth
          variant="standard"
          InputProps={{ disableUnderline: true, sx: { px: 1.5, py: 1, fontSize: '0.875rem', lineHeight: 1.6 } }}
        />
      </Box>
      <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: tokens.textSubtle }}>
        שורה ריקה = פסקה חדשה. **מודגש**, *נטוי*, [טקסט](קישור), "- " בתחילת שורה = רשימה.
      </Typography>
      <FormDialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="הוספת קישור"
        description="הטקסט שסימנתם יהפוך לקישור."
        submitLabel="הוספה"
        onSubmit={insertLink}
        maxWidth="xs"
      >
        <Field label="כתובת" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} dir="ltr" autoFocus fullWidth />
      </FormDialog>
    </Box>
  );
}
