import React, { useMemo, useState } from 'react';
import { Box, IconButton, Link, Tooltip, Typography } from '@mui/material';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { API_ENDPOINTS } from '../../config';
import { get, del } from '../api';
import { useResource, matchesQuery } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, SearchInput, Tag, EmptyState, TableSkeleton, ErrorBanner
} from '../components/ui';

const LANGUAGE_LABELS = { HE: 'עברית', EN: 'אנגלית', he: 'עברית', en: 'אנגלית' };

const formatDateTime = (value) => {
  if (!value) return '';
  return new Date(value).toLocaleString('he-IL', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

/** The comments customers leave at the end of checkout, one square card each. */
export default function FeedbackPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const { data: feedback, setData: setFeedback, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.feedback}/admin`);
    return Array.isArray(data.feedback) ? data.feedback : [];
  }, []);

  const filtered = useMemo(
    () => feedback.filter((item) => matchesQuery(query, item.message, item.email)),
    [feedback, query]
  );

  const handleDelete = async (item) => {
    const ok = await confirm({
      title: 'למחוק את התגובה?',
      message: 'התגובה תימחק לצמיתות ולא ניתן יהיה לשחזר אותה.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.feedback}/admin/${item.id}`)
    });
    if (ok) {
      setFeedback((prev) => prev.filter((f) => f.id !== item.id));
      notify.success('התגובה נמחקה');
    }
  };

  return (
    <>
      <PageHeader
        title="משוב לקוחות"
        description="ההערות וההצעות לשיפור שלקוחות כתבו בסוף תהליך הרכישה."
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {feedback.length > 5 ? (
        <Toolbar>
          <Typography variant="body2" color="text.secondary">
            {feedback.length} תגובות
          </Typography>
          <SearchInput value={query} onChange={setQuery} placeholder="חיפוש בתגובות" />
        </Toolbar>
      ) : null}

      {loading ? (
        <Panel><TableSkeleton rows={4} /></Panel>
      ) : !filtered.length ? (
        <Panel>
          <EmptyState
            icon={<ForumOutlinedIcon />}
            title={feedback.length ? 'לא נמצאו תגובות' : 'אין משוב עדיין'}
            description={feedback.length ? 'נסו חיפוש אחר.' : 'כשלקוחות ישאירו הערות בסוף הרכישה, הן יופיעו כאן.'}
          />
        </Panel>
      ) : (
        <Box
          component="ul"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 2
          }}
        >
          {filtered.map((item) => (
            <Panel
              key={item.id}
              component="li"
              sx={{
                aspectRatio: '1 / 1',
                display: 'flex',
                flexDirection: 'column',
                p: 2,
                minWidth: 0
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1.5 }}>
                <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75 }}>
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(item.created_at)}
                  </Typography>
                  {item.language ? <Tag>{LANGUAGE_LABELS[item.language] || item.language}</Tag> : null}
                </Box>
                <Tooltip title="מחיקה">
                  <IconButton
                    size="small"
                    onClick={() => handleDelete(item)}
                    aria-label="מחיקת התגובה"
                    sx={{ mt: -0.5, mr: -0.5, color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>

              {/* Long comments scroll inside the square */}
              <Typography
                variant="body1"
                sx={{ flex: 1, minHeight: 0, overflowY: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
              >
                {item.message}
              </Typography>

              {item.email ? (
                <Link
                  href={`mailto:${item.email}`}
                  variant="caption"
                  noWrap
                  sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider', direction: 'ltr', textAlign: 'end', display: 'block' }}
                >
                  {item.email}
                </Link>
              ) : null}
            </Panel>
          ))}
        </Box>
      )}
    </>
  );
}
