import React, { useMemo, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, Rating, useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, Segmented, EmptyState, TableSkeleton, ErrorBanner, RowActions,
  FormDialog, Field, FieldRow, FieldLabel, Thumb
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import VideoUploader from '../components/VideoUploader';

const TYPES = {
  text: { label: 'טקסט', icon: NotesOutlinedIcon },
  image: { label: 'תמונה', icon: ImageOutlinedIcon },
  video: { label: 'וידאו', icon: VideocamOutlinedIcon }
};

const emptyForm = () => ({
  name_he: '',
  name_en: '',
  text_he: '',
  text_en: '',
  type: 'text',
  videoUrl: '',
  imageUrl: '',
  rating: 5
});

const videoOf = (c) => c.video_url || c.videoUrl || '';
const imageOf = (c) => c.image_url || c.imageUrl || '';

export default function ReviewsPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const { data: comments, loading, error, reload } = useResource(async () => {
    const data = await get(API_ENDPOINTS.comments);
    return Array.isArray(data) ? data : [];
  }, []);
  const [filter, setFilter] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const counts = useMemo(() => comments.reduce((acc, c) => {
    const t = c.type || 'text';
    acc[t] = (acc[t] || 0) + 1;
    return acc;
  }, {}), [comments]);

  const filtered = filter === 'all' ? comments : comments.filter((c) => (c.type || 'text') === filter);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (comment) => {
    setEditing(comment);
    setForm({
      name_he: comment.name_he || '',
      name_en: comment.name_en || '',
      text_he: comment.text_he || '',
      text_en: comment.text_en || '',
      type: comment.type || 'text',
      videoUrl: videoOf(comment),
      imageUrl: imageOf(comment),
      rating: comment.rating || 5
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const commentData = {
        name_he: form.name_he,
        name_en: form.name_en,
        text_he: form.text_he,
        text_en: form.text_en,
        type: form.type,
        video_url: form.videoUrl,
        image_url: form.imageUrl,
        rating: form.rating
      };
      if (editing) await put(`${API_ENDPOINTS.comments}/${editing.id}`, commentData);
      else await post(API_ENDPOINTS.comments, commentData);
      setDialogOpen(false);
      notify.success(editing ? 'הביקורת עודכנה' : 'הביקורת נוספה');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'שמירת הביקורת נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (comment) => {
    const ok = await confirm({
      title: 'למחוק את הביקורת?',
      message: `הביקורת של ${comment.name_he || comment.name_en || 'הלקוח'} תוסר מהאתר.`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.comments}/${comment.id}`)
    });
    if (ok) {
      notify.success('הביקורת נמחקה');
      reload({ silent: true });
    }
  };

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  return (
    <>
      <PageHeader
        title="ביקורות לקוחות"
        description="ביקורות טקסט, תמונה ווידאו שמוצגות בדף הבית."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>ביקורת חדשה</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {comments.length ? (
        <Toolbar>
          <Segmented
            ariaLabel="סינון לפי סוג"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'הכל', count: comments.length },
              ...Object.entries(TYPES).map(([value, t]) => ({ value, label: t.label, count: counts[value] || 0 }))
            ]}
          />
        </Toolbar>
      ) : null}

      <Panel>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<RateReviewOutlinedIcon />}
            title={comments.length ? 'אין ביקורות מהסוג הזה' : 'אין ביקורות עדיין'}
            description={comments.length ? null : 'ביקורות שתוסיפו יופיעו בדף הבית של האתר.'}
            action={!comments.length ? <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>ביקורת חדשה</Button> : null}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>לקוח</TableCell>
                  <TableCell>תוכן</TableCell>
                  {!isSmall ? <TableCell>דירוג</TableCell> : null}
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((comment) => {
                  const type = TYPES[comment.type] ? comment.type : 'text';
                  const Icon = TYPES[type].icon;
                  return (
                    <TableRow key={comment.id} hover sx={{ cursor: 'pointer' }} onClick={() => openEdit(comment)}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{comment.name_he || comment.name_en || '—'}</Typography>
                        <Typography variant="caption" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                          <Icon sx={{ fontSize: 14 }} /> {TYPES[type].label}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 420 }}>
                        {type === 'text' ? (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                          >
                            {comment.text_he || comment.text_en || '—'}
                          </Typography>
                        ) : type === 'image' ? (
                          <Thumb src={imageOf(comment)} size={56} />
                        ) : (
                          <Typography variant="body2" color="text.secondary" noWrap dir="ltr" sx={{ textAlign: 'end' }}>
                            {videoOf(comment).split('/').pop() || 'אין וידאו'}
                          </Typography>
                        )}
                      </TableCell>
                      {!isSmall ? (
                        <TableCell><Rating value={Number(comment.rating) || 0} readOnly size="small" /></TableCell>
                      ) : null}
                      <TableCell sx={{ textAlign: 'end !important' }}>
                        <RowActions onEdit={() => openEdit(comment)} onDelete={() => remove(comment)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת ביקורת' : 'ביקורת חדשה'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitLabel={editing ? 'שמירה' : 'הוספה'}
      >
        <Box>
          <FieldLabel>סוג הביקורת</FieldLabel>
          <Segmented
            ariaLabel="סוג הביקורת"
            value={form.type}
            onChange={(v) => set({ type: v })}
            options={Object.entries(TYPES).map(([value, t]) => {
              const Icon = t.icon;
              return { value, label: t.label, icon: <Icon sx={{ fontSize: 16 }} /> };
            })}
          />
        </Box>

        <FieldRow>
          <Field label="שם הלקוח (עברית)" value={form.name_he} onChange={(e) => set({ name_he: e.target.value })} />
          <Field label="שם הלקוח (אנגלית)" dir="ltr" value={form.name_en} onChange={(e) => set({ name_en: e.target.value })} />
        </FieldRow>

        <Box>
          <FieldLabel>דירוג</FieldLabel>
          <Rating
            value={Number(form.rating) || 0}
            onChange={(_, v) => set({ rating: v || 1 })}
            sx={{ '& .MuiRating-iconFilled': { color: '#f59e0b' } }}
          />
        </Box>

        {form.type === 'text' ? (
          <FieldRow>
            <Field label="תוכן הביקורת (עברית)" multiline minRows={4} value={form.text_he} onChange={(e) => set({ text_he: e.target.value })} />
            <Field label="תוכן הביקורת (אנגלית)" dir="ltr" multiline minRows={4} value={form.text_en} onChange={(e) => set({ text_en: e.target.value })} />
          </FieldRow>
        ) : form.type === 'video' ? (
          <VideoUploader label="סרטון" value={form.videoUrl} onChange={(url) => set({ videoUrl: url })} folder="reviews" />
        ) : (
          <ImageUploader label="תמונה" value={form.imageUrl} onChange={(url) => set({ imageUrl: url })} folder="comments" />
        )}
      </FormDialog>

    </>
  );
}
