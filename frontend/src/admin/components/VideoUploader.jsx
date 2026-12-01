import React, { useState, useCallback } from 'react';
import { Box, Typography, CircularProgress, Alert } from '@mui/material';
import VideoFileOutlinedIcon from '@mui/icons-material/VideoFileOutlined';
import { useDropzone } from 'react-dropzone';
import { API_ENDPOINTS } from '../../config';
import { FieldLabel } from './ui';
import { tokens } from '../theme';

/**
 * Single-video uploader (presigned upload with server-proxy fallback).
 * `folder` tells the server which storage folder to use (e.g. "reviews").
 */
export default function VideoUploader({ label, value, onChange, helperText, folder }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = useCallback(async (file) => {
    setUploading(true);
    setError('');

    try {
      const contentType = file.type || 'video/mp4';
      let presignRes;
      try {
        presignRes = await fetch(`${API_ENDPOINTS.upload}/presign`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentType, contentLength: file.size, folder: folder || undefined })
        });
      } catch (e) {
        const isNetwork = !e.response && (e.message === 'Failed to fetch' || e.name === 'TypeError');
        throw new Error(isNetwork ? 'אין חיבור לשרת. בדקו את החיבור ושאתם מחוברים.' : e.message);
      }
      const presignData = await presignRes.json().catch(() => ({}));
      if (!presignData.success) {
        throw new Error(presignData.error || presignData.message || 'לא התקבלה כתובת להעלאה');
      }

      const tryProxyUpload = async () => {
        const form = new FormData();
        if (folder) form.append('folder', folder);
        form.append('file', file);
        const res = await fetch(`${API_ENDPOINTS.upload}/proxy`, {
          method: 'POST',
          credentials: 'include',
          body: form
        });
        const data = await res.json().catch(() => ({}));
        if (!data.success) throw new Error(data.error || 'ההעלאה דרך השרת נכשלה');
        return data.publicUrl;
      };

      let publicUrl;
      let putRes;
      try {
        putRes = await fetch(presignData.uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': contentType }
        });
      } catch (e) {
        const isNetwork = e.message === 'Failed to fetch' || e.name === 'TypeError';
        if (isNetwork) {
          try {
            publicUrl = await tryProxyUpload();
          } catch (proxyErr) {
            throw new Error(proxyErr.message || 'ההעלאה נכשלה (ישירה ודרך השרת). בדקו את החיבור ושאתם מחוברים.');
          }
        } else {
          throw new Error(e.message);
        }
      }
      if (!publicUrl) {
        if (!putRes.ok) {
          try {
            publicUrl = await tryProxyUpload();
          } catch (proxyErr) {
            let detail = '';
            try { const t = await putRes.text(); if (t) detail = ` — ${t.slice(0, 150)}`; } catch (_) { /* ignore */ }
            throw new Error(`ההעלאה נכשלה: ${putRes.status}${detail}`);
          }
        } else {
          fetch(`${API_ENDPOINTS.upload}/confirm`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key: presignData.key, size: file.size, mimeType: contentType })
          }).catch(() => { });
          publicUrl = presignData.publicUrl;
        }
      }

      onChange(publicUrl);
    } catch (err) {
      let msg = err.message || 'שגיאת רשת או שהשרת לא זמין.';
      if (msg === 'Failed to fetch') msg = 'שגיאת רשת: אין גישה לשרת או לאחסון. בדקו את החיבור ושאתם מחוברים, ונסו שוב.';
      if (msg.includes('Authentication')) msg = 'יש להתחבר מחדש לניהול ולנסות שוב.';
      setError(msg);
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
    }
  }, [onChange, folder]);

  const onDrop = useCallback((acceptedFiles) => {
    const videoFiles = acceptedFiles.filter((file) =>
      file.type.startsWith('video/') || file.type === 'application/octet-stream'
    );
    if (videoFiles.length > 0) handleUpload(videoFiles[0]);
    else setError('אפשר להעלות רק קבצי וידאו.');
  }, [handleUpload]);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    multiple: false,
    noClick: !!value,
    accept: { 'video/*': ['.mp4', '.mov', '.avi', '.webm', '.mkv'] }
  });

  return (
    <Box>
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      {value ? (
        <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, overflow: 'hidden' }} {...getRootProps()}>
          <input {...getInputProps()} />
          <Box component="video" src={value} controls sx={{ width: '100%', maxHeight: 280, display: 'block', backgroundColor: '#000' }} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, backgroundColor: tokens.surfaceMuted }}>
            <Typography variant="caption" noWrap dir="ltr" sx={{ flex: 1, textAlign: 'end' }}>{value.split('/').pop()}</Typography>
            {uploading ? <CircularProgress size={16} /> : (
              <>
                <Box component="button" type="button" onClick={open} sx={{ all: 'unset', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>
                  החלפה
                </Box>
                <Box component="span" sx={{ color: tokens.border }}>|</Box>
                <Box component="button" type="button" onClick={() => onChange('')} sx={{ all: 'unset', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600, color: 'error.main', '&:hover': { textDecoration: 'underline' } }}>
                  הסרה
                </Box>
              </>
            )}
          </Box>
        </Box>
      ) : (
        <Box
          {...getRootProps()}
          sx={{
            border: `1.5px dashed ${isDragActive ? tokens.primary : tokens.borderStrong}`,
            borderRadius: `${tokens.radiusSm}px`,
            backgroundColor: isDragActive ? 'rgba(24,24,27,0.04)' : tokens.surfaceMuted,
            p: 2.5,
            minHeight: 112,
            textAlign: 'center',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.5,
            '&:hover': { borderColor: tokens.textSubtle }
          }}
        >
          <input {...getInputProps()} />
          {uploading ? (
            <>
              <CircularProgress size={22} sx={{ color: tokens.textMuted }} />
              <Typography variant="caption">מעלה סרטון…</Typography>
            </>
          ) : (
            <>
              <VideoFileOutlinedIcon sx={{ fontSize: 28, color: tokens.textSubtle }} />
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {isDragActive ? 'שחררו כאן' : 'גררו לכאן סרטון'}
              </Typography>
              <Typography variant="caption">או לחצו לבחירה · MP4, MOV, WebM</Typography>
            </>
          )}
        </Box>
      )}

      {helperText ? <Typography variant="caption" sx={{ mt: 0.75, display: 'block' }}>{helperText}</Typography> : null}
      {error ? <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError('')}>{error}</Alert> : null}
    </Box>
  );
}
