import React, { useMemo, useState } from 'react';
import { Box, Link, Typography } from '@mui/material';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import { API_ENDPOINTS } from '../../config';
import { get } from '../api';
import { useResource, matchesQuery } from '../hooks';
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

/** Read-only list of the comments customers leave at the end of checkout. */
export default function FeedbackPage() {
  const [query, setQuery] = useState('');
  const { data: feedback, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.feedback}/admin`);
    return Array.isArray(data.feedback) ? data.feedback : [];
  }, []);

  const filtered = useMemo(
    () => feedback.filter((item) => matchesQuery(query, item.message, item.email)),
    [feedback, query]
  );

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

      <Panel>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<ForumOutlinedIcon />}
            title={feedback.length ? 'לא נמצאו תגובות' : 'אין משוב עדיין'}
            description={feedback.length ? 'נסו חיפוש אחר.' : 'כשלקוחות ישאירו הערות בסוף הרכישה, הן יופיעו כאן.'}
          />
        ) : (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {filtered.map((item, index) => (
              <Box
                component="li"
                key={item.id}
                sx={{
                  px: { xs: 2, sm: 3 },
                  py: 2.5,
                  borderTop: index === 0 ? 'none' : '1px solid',
                  borderColor: 'divider'
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(item.created_at)}
                  </Typography>
                  {item.language ? <Tag>{LANGUAGE_LABELS[item.language] || item.language}</Tag> : null}
                  {item.email ? (
                    <Link href={`mailto:${item.email}`} variant="caption" sx={{ direction: 'ltr' }}>
                      {item.email}
                    </Link>
                  ) : null}
                </Box>
                <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {item.message}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </Panel>
    </>
  );
}
