import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import DesktopWindowsOutlinedIcon from '@mui/icons-material/DesktopWindowsOutlined';
import PhoneIphoneOutlinedIcon from '@mui/icons-material/PhoneIphoneOutlined';
import { Panel, Segmented } from '../components/ui';
import { tokens } from '../theme';

const WIDTHS = { desktop: 680, mobile: 375 };

/**
 * Renders the server-built email HTML in a sandboxed iframe (no scripts),
 * at desktop or phone width, growing to the email's height.
 */
export default function EmailPreview({ html, loading = false, title = 'תצוגה מקדימה', subject, preheader, sender }) {
  const [device, setDevice] = useState('desktop');
  const [height, setHeight] = useState(600);
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(680);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measure = useCallback(() => {
    try {
      const doc = frameRef.current?.contentDocument;
      if (doc?.documentElement) setHeight(Math.max(300, doc.documentElement.scrollHeight));
    } catch (_) {
      /* cross-origin — keep the last height */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(measure, 300);
    return () => clearTimeout(t);
  }, [html, device, measure]);

  const width = WIDTHS[device];
  const scale = Math.min(1, (boxWidth - 16) / width);

  return (
    <Panel sx={{ position: { lg: 'sticky' }, top: { lg: 16 } }}>
      <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${tokens.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {title}
          {loading ? <CircularProgress size={12} /> : null}
        </Typography>
        <Segmented
          size="small"
          ariaLabel="גודל תצוגה"
          value={device}
          onChange={setDevice}
          options={[
            { value: 'desktop', label: 'מחשב', icon: <DesktopWindowsOutlinedIcon sx={{ fontSize: 15 }} /> },
            { value: 'mobile', label: 'טלפון', icon: <PhoneIphoneOutlinedIcon sx={{ fontSize: 15 }} /> }
          ]}
        />
      </Box>
      {subject !== undefined ? (
        <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
          {sender ? <Typography variant="caption" component="div" dir="ltr" sx={{ textAlign: 'end' }}>{sender}</Typography> : null}
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{subject || 'ללא נושא'}</Typography>
          {preheader ? <Typography variant="caption" noWrap component="div">{preheader}</Typography> : null}
        </Box>
      ) : null}
      <Box ref={boxRef} sx={{ p: 1, backgroundColor: '#e9e9ec', overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
        <Box dir="ltr" sx={{ width: width * scale, height: height * scale, overflow: 'hidden', flexShrink: 0 }}>
          {html ? (
            <iframe
              ref={frameRef}
              title={title}
              srcDoc={html}
              sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              onLoad={measure}
              style={{
                width,
                height,
                border: 0,
                display: 'block',
                background: '#fff',
                transform: `scale(${scale})`,
                transformOrigin: 'top left'
              }}
            />
          ) : (
            <Box sx={{ height: 300, display: 'grid', placeItems: 'center' }}><CircularProgress size={22} /></Box>
          )}
        </Box>
      </Box>
    </Panel>
  );
}
