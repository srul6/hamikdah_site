import React, { useState } from 'react';
import {
  Box, Button, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Tooltip, Typography, Collapse,
  MenuItem as SelectItem, TextField
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Field, FieldRow, FieldLabel, MoveButtons, Segmented, ToggleRow } from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { tokens } from '../theme';
import { BLOCK_DEFS, BLOCK_ORDER, createBlock, newId, blockSummary } from './blocks';
import { AlignField, ColorField, RichTextField, SliderField } from './fields';

function ImageFields({ block, set }) {
  return (
    <>
      <ImageUploader label="תמונה" value={block.url} onChange={(url) => set({ url })} folder="newsletter" emailSafe />
      <Field label="או כתובת של תמונה" value={block.url || ''} onChange={(e) => set({ url: e.target.value })} dir="ltr" placeholder="https://cdn.bmikdash.com/…" fullWidth />
      <FieldRow>
        <Field label="תיאור התמונה" hint="למי שלא רואה תמונות" value={block.alt || ''} onChange={(e) => set({ alt: e.target.value })} fullWidth />
        <Field label="קישור בלחיצה" value={block.link || ''} onChange={(e) => set({ link: e.target.value })} dir="ltr" placeholder="https://bmikdash.com/…" fullWidth />
      </FieldRow>
    </>
  );
}

function BlockFields({ block, onChange, products }) {
  const set = (patch) => onChange({ ...block, ...patch });
  switch (block.type) {
    case 'heading':
      return (
        <>
          <Field label="טקסט הכותרת" value={block.text} onChange={(e) => set({ text: e.target.value })} multiline minRows={1} fullWidth />
          <FieldRow>
            <Box>
              <FieldLabel>גודל</FieldLabel>
              <Segmented size="small" ariaLabel="גודל" value={block.size} onChange={(size) => set({ size })} options={[{ value: 'lg', label: 'גדול' }, { value: 'md', label: 'בינוני' }, { value: 'sm', label: 'קטן' }]} />
            </Box>
            <AlignField value={block.align} onChange={(align) => set({ align })} />
          </FieldRow>
          <ColorField label="צבע" value={block.color || ''} onChange={(color) => set({ color })} allowNone />
        </>
      );
    case 'text':
      return (
        <>
          <RichTextField label="טקסט" value={block.text} onChange={(text) => set({ text })} />
          <FieldRow>
            <AlignField value={block.align} onChange={(align) => set({ align })} />
            <SliderField label="גודל טקסט" value={block.fontSize || 16} min={13} max={22} onChange={(fontSize) => set({ fontSize })} />
          </FieldRow>
          <ColorField label="צבע טקסט" value={block.color || ''} onChange={(color) => set({ color })} allowNone />
        </>
      );
    case 'image':
      return (
        <>
          <ImageFields block={block} set={set} />
          <FieldRow>
            <SliderField label="רוחב" value={block.width ?? 100} min={20} max={100} unit="%" onChange={(width) => set({ width })} />
            <SliderField label="פינות מעוגלות" value={block.radius ?? 8} min={0} max={32} onChange={(radius) => set({ radius })} />
          </FieldRow>
          <AlignField value={block.align} onChange={(align) => set({ align })} />
        </>
      );
    case 'button':
      return (
        <>
          <FieldRow>
            <Field label="טקסט הכפתור" value={block.label} onChange={(e) => set({ label: e.target.value })} fullWidth />
            <Field label="קישור" value={block.url} onChange={(e) => set({ url: e.target.value })} dir="ltr" fullWidth />
          </FieldRow>
          <FieldRow>
            <AlignField value={block.align} onChange={(align) => set({ align })} />
            <SliderField label="פינות מעוגלות" value={block.radius ?? 8} min={0} max={30} onChange={(radius) => set({ radius })} />
          </FieldRow>
          <ColorField label="צבע הכפתור" value={block.buttonColor || ''} onChange={(buttonColor) => set({ buttonColor })} allowNone />
          <ColorField label="צבע הטקסט" value={block.textColor || ''} onChange={(textColor) => set({ textColor })} allowNone />
        </>
      );
    case 'product':
      return (
        <>
          <Box>
            <FieldLabel>מוצר</FieldLabel>
            <TextField
              select
              fullWidth
              value={block.productId || ''}
              onChange={(e) => set({ productId: e.target.value })}
              SelectProps={{ displayEmpty: true }}
            >
              <SelectItem value="" disabled>בחרו מוצר</SelectItem>
              {products.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.name_he || p.name_en}</SelectItem>
              ))}
            </TextField>
          </Box>
          <Field label="טקסט הכפתור" value={block.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} fullWidth />
          <ToggleRow label="להציג מחיר" description="כולל מחיר מבצע אם יש" checked={block.showPrice !== false} onChange={(showPrice) => set({ showPrice })} />
          <Typography variant="caption" color="text.secondary">התמונה, השם, המחיר והקישור נלקחים מהמוצר באתר בזמן השליחה.</Typography>
        </>
      );
    case 'imageText':
      return (
        <>
          <ImageFields block={block} set={set} />
          <Field label="כותרת" value={block.heading} onChange={(e) => set({ heading: e.target.value })} fullWidth />
          <RichTextField label="טקסט" value={block.text} onChange={(text) => set({ text })} rows={3} />
          <Box>
            <FieldLabel>צד התמונה</FieldLabel>
            <Segmented size="small" ariaLabel="צד התמונה" value={block.imageSide} onChange={(imageSide) => set({ imageSide })} options={[{ value: 'right', label: 'ימין' }, { value: 'left', label: 'שמאל' }]} />
          </Box>
          <Typography variant="caption" color="text.secondary">בטלפון התמונה והטקסט מסתדרים אחד מעל השני.</Typography>
        </>
      );
    case 'divider':
      return (
        <>
          <ColorField label="צבע הקו" value={block.lineColor} onChange={(lineColor) => set({ lineColor })} />
          <SliderField label="עובי" value={block.thickness ?? 1} min={1} max={6} onChange={(thickness) => set({ thickness })} />
        </>
      );
    case 'spacer':
      return <SliderField label="גובה" value={block.height ?? 24} min={4} max={120} onChange={(height) => set({ height })} />;
    default:
      return null;
  }
}

function StyleFields({ block, onChange }) {
  const style = block.style || {};
  const set = (patch) => onChange({ ...block, style: { ...style, ...patch } });
  if (block.type === 'spacer') return null;
  return (
    <Box sx={{ mt: 0.5, pt: 2, borderTop: `1px dashed ${tokens.border}`, display: 'grid', gap: 2 }}>
      <Typography variant="overline" color="text.secondary">עיצוב הבלוק</Typography>
      <ColorField label="רקע" value={style.bg || ''} onChange={(bg) => set({ bg })} allowNone />
      <FieldRow cols={3}>
        <SliderField label="ריווח עליון" value={style.padTop ?? 12} min={0} max={80} onChange={(padTop) => set({ padTop })} />
        <SliderField label="ריווח תחתון" value={style.padBottom ?? 12} min={0} max={80} onChange={(padBottom) => set({ padBottom })} />
        <SliderField label="ריווח צדדים" value={style.padX ?? 24} min={0} max={60} onChange={(padX) => set({ padX })} />
      </FieldRow>
    </Box>
  );
}

/** Ordered list of content blocks with add / move / duplicate / delete. */
export default function BlockEditor({ blocks, onChange, products, openId, setOpenId }) {
  const [menuAnchor, setMenuAnchor] = useState(null);

  const update = (i, next) => onChange(blocks.map((b, idx) => (idx === i ? next : b)));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const duplicate = (i) => {
    const copy = { ...JSON.parse(JSON.stringify(blocks[i])), id: newId() };
    onChange([...blocks.slice(0, i + 1), copy, ...blocks.slice(i + 1)]);
    setOpenId(copy.id);
  };
  const remove = (i) => onChange(blocks.filter((_, idx) => idx !== i));
  const add = (type) => {
    const block = createBlock(type);
    onChange([...blocks, block]);
    setOpenId(block.id);
    setMenuAnchor(null);
  };

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {blocks.map((block, i) => {
        const def = BLOCK_DEFS[block.type];
        if (!def) return null;
        const Icon = def.icon;
        const open = openId === block.id;
        return (
          <Box
            key={block.id}
            sx={{
              border: `1px solid ${open ? tokens.borderStrong : tokens.border}`,
              borderRadius: `${tokens.radiusSm}px`,
              backgroundColor: tokens.surface,
              boxShadow: open ? tokens.shadowMd : 'none',
              transition: 'box-shadow 150ms'
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.5 }}>
              <MoveButtons index={i} count={blocks.length} onMove={move} />
              <Box
                component="button"
                type="button"
                onClick={() => setOpenId(open ? null : block.id)}
                aria-expanded={open}
                sx={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1, py: 0.75, '&:focus-visible': { outline: `2px solid ${tokens.primary}`, borderRadius: '4px' } }}
              >
                <Icon sx={{ fontSize: 18, color: tokens.textMuted }} />
                <Typography variant="subtitle2" sx={{ flexShrink: 0 }}>{def.label}</Typography>
                <Typography variant="caption" noWrap sx={{ color: tokens.textSubtle, minWidth: 0 }}>{blockSummary(block, products)}</Typography>
                <ExpandMoreIcon sx={{ fontSize: 18, color: tokens.textSubtle, marginInlineStart: 'auto', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
              </Box>
              <Tooltip title="שכפול"><IconButton size="small" aria-label="שכפול הבלוק" onClick={() => duplicate(i)}><ContentCopyIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
              <Tooltip title="מחיקה"><IconButton size="small" aria-label="מחיקת הבלוק" onClick={() => remove(i)} sx={{ '&:hover': { color: 'error.main' } }}><DeleteOutlineIcon sx={{ fontSize: 18 }} /></IconButton></Tooltip>
            </Box>
            <Collapse in={open} unmountOnExit>
              <Box sx={{ px: 2, pb: 2, pt: 1, display: 'grid', gap: 2 }}>
                <BlockFields block={block} onChange={(next) => update(i, next)} products={products} />
                <StyleFields block={block} onChange={(next) => update(i, next)} />
              </Box>
            </Collapse>
          </Box>
        );
      })}

      <Button variant="outlined" startIcon={<AddIcon />} onClick={(e) => setMenuAnchor(e.currentTarget)} sx={{ justifySelf: 'start', mt: 0.5 }}>
        הוספת בלוק
      </Button>
      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)} dir="rtl">
        {BLOCK_ORDER.map((type) => {
          const Icon = BLOCK_DEFS[type].icon;
          return (
            <MenuItem key={type} onClick={() => add(type)}>
              <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
              <ListItemText>{BLOCK_DEFS[type].label}</ListItemText>
            </MenuItem>
          );
        })}
      </Menu>
    </Box>
  );
}
