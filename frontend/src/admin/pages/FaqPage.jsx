import React, { useMemo, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, IconButton, Tooltip,
  useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import QuizOutlinedIcon from '@mui/icons-material/QuizOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource, matchesQuery } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, SearchInput, StatusPill, EmptyState, TableSkeleton, ErrorBanner, RowActions,
  FormDialog, Field, FieldRow, FieldLabel, ToggleRow
} from '../components/ui';
import { tokens } from '../theme';

const emptyLink = () => ({ url: '', labelHe: '', labelEn: '' });
const emptyForm = () => ({ questionHe: '', questionEn: '', answerHe: '', answerEn: '', links: [], sortOrder: '0', active: true });

const q = (item) => item.questionHe || item.question_he || '';
const orderOf = (item) => item.sortOrder ?? item.sort_order ?? 0;

function Placeholder({ index }) {
  return (
    <Box
      component="code"
      dir="ltr"
      sx={{ px: 0.75, py: '1px', borderRadius: '4px', backgroundColor: '#f1f1f3', border: `1px solid ${tokens.border}`, fontSize: '0.75rem', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
    >
      {`{{${index}}}`}
    </Box>
  );
}

export default function FaqPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const { data: items, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.faq}/admin/all`);
    return Array.isArray(data.items) ? data.items : [];
  }, []);
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const filtered = useMemo(
    () => items.filter((it) => matchesQuery(query, q(it), it.questionEn || it.question_en, it.answerHe || it.answer_he)),
    [items, query]
  );

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const openCreate = () => {
    setEditing(null);
    const nextOrder = items.length ? Math.max(...items.map((it) => Number(orderOf(it)) || 0)) + 1 : 0;
    setForm({ ...emptyForm(), sortOrder: String(nextOrder) });
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      questionHe: item.questionHe || item.question_he || '',
      questionEn: item.questionEn || item.question_en || '',
      answerHe: item.answerHe || item.answer_he || '',
      answerEn: item.answerEn || item.answer_en || '',
      links: Array.isArray(item.links)
        ? item.links.map((l) => ({ url: l.url || '', labelHe: l.labelHe || l.label_he || '', labelEn: l.labelEn || l.label_en || '' }))
        : [],
      sortOrder: String(orderOf(item)),
      active: item.active !== false
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        questionHe: form.questionHe,
        questionEn: form.questionEn,
        answerHe: form.answerHe,
        answerEn: form.answerEn,
        links: form.links,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        active: form.active
      };
      if (editing) await put(`${API_ENDPOINTS.faq}/admin/${editing.id}`, payload);
      else await post(`${API_ENDPOINTS.faq}/admin`, payload);
      setDialogOpen(false);
      notify.success(editing ? 'השאלה עודכנה' : 'השאלה נוספה');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    const ok = await confirm({
      title: 'למחוק את השאלה?',
      message: `"${q(item)}"`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.faq}/admin/${item.id}`)
    });
    if (ok) { notify.success('השאלה נמחקה'); reload({ silent: true }); }
  };

  const updateLink = (index, patch) => setForm((f) => ({ ...f, links: f.links.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));

  return (
    <>
      <PageHeader
        title="שאלות נפוצות"
        description="השאלות והתשובות שמוצגות בדף הבית."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>שאלה חדשה</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {items.length > 6 ? (
        <Toolbar>
          <Box />
          <SearchInput value={query} onChange={setQuery} placeholder="חיפוש בשאלות" />
        </Toolbar>
      ) : null}

      <Panel>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<QuizOutlinedIcon />}
            title={items.length ? 'לא נמצאו שאלות' : 'אין שאלות עדיין'}
            action={!items.length ? <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>שאלה חדשה</Button> : null}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 56 }}>סדר</TableCell>
                  <TableCell>שאלה</TableCell>
                  {!isSmall ? <TableCell>קישורים</TableCell> : null}
                  <TableCell>סטטוס</TableCell>
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} hover sx={{ cursor: 'pointer' }} onClick={() => openEdit(item)}>
                    <TableCell sx={{ color: tokens.textMuted }}>{orderOf(item)}</TableCell>
                    <TableCell sx={{ maxWidth: 520 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{q(item) || '—'}</Typography>
                      <Typography variant="caption" noWrap component="div" dir="ltr" sx={{ textAlign: 'end' }}>
                        {item.questionEn || item.question_en || ''}
                      </Typography>
                    </TableCell>
                    {!isSmall ? <TableCell>{(item.links || []).length || '—'}</TableCell> : null}
                    <TableCell>{item.active ? <StatusPill tone="success">מוצגת</StatusPill> : <StatusPill>מוסתרת</StatusPill>}</TableCell>
                    <TableCell sx={{ textAlign: 'end !important' }}>
                      <RowActions onEdit={() => openEdit(item)} onDelete={() => remove(item)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת שאלה' : 'שאלה חדשה'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitLabel={editing ? 'שמירה' : 'הוספה'}
        maxWidth="md"
      >
        <FieldRow>
          <Field label="שאלה (עברית)" multiline minRows={2} value={form.questionHe} onChange={(e) => set({ questionHe: e.target.value })} />
          <Field label="שאלה (אנגלית)" dir="ltr" multiline minRows={2} value={form.questionEn} onChange={(e) => set({ questionEn: e.target.value })} />
        </FieldRow>
        <FieldRow>
          <Field label="תשובה (עברית)" multiline minRows={4} value={form.answerHe} onChange={(e) => set({ answerHe: e.target.value })} />
          <Field label="תשובה (אנגלית)" dir="ltr" multiline minRows={4} value={form.answerEn} onChange={(e) => set({ answerEn: e.target.value })} />
        </FieldRow>

        <Box>
          <FieldLabel>קישורים בתוך התשובה</FieldLabel>
          <Typography variant="caption" sx={{ display: 'block', mb: 1.25 }}>
            כתבו בתשובה <Placeholder index={0} />, <Placeholder index={1} /> וכו׳ במקום שבו הקישור צריך להופיע. <Placeholder index={0} /> הוא הקישור הראשון ברשימה.
          </Typography>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {form.links.map((link, index) => (
              <Box key={index} sx={{ p: 1.25, border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                <Box sx={{ pt: 0.75 }}><Placeholder index={index} /></Box>
                <Box sx={{ flex: 1, display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
                  <Field placeholder="https://wa.me/972…" dir="ltr" value={link.url} onChange={(e) => updateLink(index, { url: e.target.value })} inputProps={{ 'aria-label': 'כתובת הקישור' }} />
                  <Field placeholder="טקסט הקישור (עברית)" value={link.labelHe} onChange={(e) => updateLink(index, { labelHe: e.target.value })} inputProps={{ 'aria-label': 'טקסט הקישור בעברית' }} />
                  <Field placeholder="Link text (English)" dir="ltr" value={link.labelEn} onChange={(e) => updateLink(index, { labelEn: e.target.value })} inputProps={{ 'aria-label': 'טקסט הקישור באנגלית' }} />
                </Box>
                <Tooltip title="הסרת הקישור">
                  <IconButton aria-label="הסרת הקישור" onClick={() => set({ links: form.links.filter((_, i) => i !== index) })} sx={{ '&:hover': { color: 'error.main' } }}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
          </Box>
          <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => set({ links: [...form.links, emptyLink()] })} sx={{ mt: form.links.length ? 1.25 : 0 }}>
            הוספת קישור
          </Button>
        </Box>

        <FieldRow>
          <Field label="סדר" type="number" value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} helperText="מספר נמוך מוצג קודם" />
          <Box sx={{ alignSelf: 'end' }}>
            <ToggleRow label="מוצגת באתר" checked={form.active} onChange={(v) => set({ active: v })} />
          </Box>
        </FieldRow>
      </FormDialog>
    </>
  );
}
