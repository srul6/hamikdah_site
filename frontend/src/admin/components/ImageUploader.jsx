import React, { useState, useRef } from 'react';
import { Box, Typography, IconButton, CircularProgress, Alert, Tooltip } from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import CloseIcon from '@mui/icons-material/Close';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import { API_ENDPOINTS } from '../../config';
import { compressImageToWebp, prepareEmailImage, formatBytes, BLOCKING_REASONS } from '../../utils/compressImage';
import { FieldLabel } from './ui';
import { tokens } from '../theme';

const isVideoUrl = (url) => ['.mp4', '.mov', '.avi', '.webm', '.mkv'].some((ext) => url.toLowerCase().includes(ext));

/**
 * Drag-and-drop image (and optionally video) uploader.
 * Images are converted to WebP in the browser, then uploaded with a presigned URL
 * (falling back to the server proxy). The server builds the storage key from
 * `folder` / `productId` / `colorName` — see backend/src/utils/storageKeys.js.
 *
 * `value` / `onChange`: a URL string (single) or an array of URLs (`multiple`).
 */
export default function ImageUploader({
  label,
  value,
  onChange,
  helperText,
  required = false,
  folder = 'products',
  multiple = false,
  acceptVideos = false,
  productId = null,
  colorName = '',
  emailSafe = false
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const fileInputRef = useRef(null);

  // Existing URLs — arrays, JSON-stringified arrays, or comma-separated strings
  const existingUrls = (() => {
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value !== 'string') return [];
    const s = value.trim();
    if (!s) return [];
    if (s.startsWith('[')) {
      try {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch (_) {
        // fall back to comma-splitting below
      }
    }
    return s.split(',').map((url) => url.trim()).filter(Boolean);
  })();

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };

  const handleFiles = async (files) => {
    if (files.length === 0) return;

    const validFiles = files.filter((file) => {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      return acceptVideos ? isImage || isVideo : isImage;
    });

    if (validFiles.length === 0) {
      setError(acceptVideos ? 'אפשר להעלות רק תמונות או סרטונים' : 'אפשר להעלות רק קבצי תמונה');
      return;
    }

    setError(null);
    setNotice(null);
    setIsUploading(true);

    try {
      // Convert images to WebP before upload (original dimensions, gentle compression).
      // Sequential on purpose: decoding many large photos at once can exhaust memory.
      // Images that can't become WebP are NOT uploaded.
      setIsOptimizing(true);
      const preparedFiles = [];
      let before = 0;
      let after = 0;
      let convertedCount = 0;
      for (const original of validFiles) {
        if (!original.type.startsWith('image/')) {
          preparedFiles.push(original);
          continue;
        }
        // Newsletter images stay JPG/PNG (Outlook can't show WebP)
        if (emailSafe) {
          const emailResult = await prepareEmailImage(original);
          if (emailResult.reason === 'decode-failed' || emailResult.reason === 'encode-failed') {
            throw new Error(`לא הצלחנו לעבד את "${original.name}". שמרו אותה כ-JPG או PNG ונסו שוב.`);
          }
          preparedFiles.push(emailResult.file);
          continue;
        }
        const result = await compressImageToWebp(original);
        if (BLOCKING_REASONS.includes(result.reason)) {
          throw new Error(
            result.reason === 'no-webp-support'
              ? 'הדפדפן הזה לא יכול להמיר תמונות ל-WebP (למשל Safari). העלו מ-Chrome, Edge או Firefox.'
              : `לא הצלחנו להמיר את "${original.name}" ל-WebP. שמרו אותה כ-JPG או PNG ונסו שוב.`
          );
        }
        preparedFiles.push(result.file);
        if (result.converted) {
          convertedCount += 1;
          before += result.originalSize;
          after += result.newSize;
        }
      }
      setIsOptimizing(false);

      // Presigned upload: auth required; backend generates the key and enforces type/size
      const uploadOne = async (file) => {
        const contentType = file.type || 'application/octet-stream';
        let presignRes;
        try {
          presignRes = await fetch(`${API_ENDPOINTS.upload}/presign`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contentType,
              contentLength: file.size,
              folder,
              productId: productId ?? undefined,
              colorName: colorName || undefined
            })
          });
        } catch (e) {
          const isNetwork = !e.response && (e.message === 'Failed to fetch' || e.name === 'TypeError');
          throw new Error(isNetwork ? 'אין חיבור לשרת. בדקו את החיבור ושאתם מחוברים.' : e.message);
        }
        const presignData = await presignRes.json().catch(() => ({}));
        if (!presignData.success) {
          throw new Error(presignData.error || presignData.message || 'לא התקבלה כתובת להעלאה');
        }

        // Presigned PUT first; on SSL/network error fall back to the proxy (backend uploads to R2)
        const tryProxyUpload = async () => {
          const form = new FormData();
          // Text fields before the file so multer has them when it handles the upload
          form.append('folder', folder || '');
          if (productId != null) form.append('productId', String(productId));
          if (colorName) form.append('colorName', colorName);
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
            try { return await tryProxyUpload(); } catch (proxyErr) {
              throw new Error(proxyErr.message || 'ההעלאה נכשלה (ישירה ודרך השרת). בדקו את החיבור ושאתם מחוברים.');
            }
          }
          throw new Error(e.message);
        }
        if (!putRes.ok) {
          // e.g. 403 or SSL/cipher error surfaced as non-2xx — try proxy
          try { return await tryProxyUpload(); } catch (proxyErr) {
            let detail = '';
            try { const t = await putRes.text(); if (t) detail = ` — ${t.slice(0, 150)}`; } catch (_) { /* ignore */ }
            throw new Error(`ההעלאה נכשלה: ${putRes.status}${detail}`);
          }
        }

        fetch(`${API_ENDPOINTS.upload}/confirm`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: presignData.key, size: file.size, mimeType: contentType })
        }).catch(() => { /* optional metadata recording */ });
        return presignData.publicUrl;
      };

      if (multiple) {
        const newUrls = await Promise.all(preparedFiles.map(uploadOne));
        onChange([...existingUrls, ...newUrls]);
      } else {
        onChange(await uploadOne(preparedFiles[0]));
      }

      if (convertedCount > 0) {
        setNotice(`${convertedCount === 1 ? 'התמונה הומרה' : `${convertedCount} תמונות הומרו`} ל-WebP בגודל המקורי: ${formatBytes(before)} ← ${formatBytes(after)}`);
      }
    } catch (err) {
      console.error('Upload error:', err);
      let msg = err.message || 'ההעלאה נכשלה. נסו שוב.';
      if (msg === 'Failed to fetch') msg = 'שגיאת רשת: אין גישה לשרת או לאחסון. בדקו את החיבור ושאתם מחוברים, ונסו שוב.';
      if (msg.includes('Authentication')) msg = 'יש להתחבר מחדש לניהול ולנסות שוב.';
      setError(msg);
    } finally {
      setIsOptimizing(false);
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeUrl = (url) => {
    if (multiple) onChange(existingUrls.filter((u) => u !== url));
    else onChange('');
  };

  const openPicker = () => { if (!isUploading) fileInputRef.current?.click(); };

  const dropHandlers = {
    onDragEnter: (e) => { stop(e); setIsDragging(true); },
    onDragOver: stop,
    onDragLeave: (e) => { stop(e); setIsDragging(false); },
    onDrop: (e) => { stop(e); setIsDragging(false); handleFiles(Array.from(e.dataTransfer.files)); }
  };

  const noun = acceptVideos ? 'תמונות או סרטונים' : multiple ? 'תמונות' : 'תמונה';
  const singleUrl = !multiple && existingUrls[0];

  const dropZone = (compact) => (
    <Box
      role="button"
      tabIndex={0}
      aria-label={`העלאת ${noun}`}
      onClick={openPicker}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } }}
      {...dropHandlers}
      sx={{
        border: `1.5px dashed ${isDragging ? tokens.primary : tokens.borderStrong}`,
        borderRadius: `${tokens.radiusSm}px`,
        backgroundColor: isDragging ? 'rgba(24,24,27,0.04)' : tokens.surfaceMuted,
        cursor: isUploading ? 'progress' : 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 0.5,
        p: compact ? 1 : 2.5,
        minHeight: compact ? 0 : 112,
        height: compact ? '100%' : 'auto',
        transition: 'border-color 120ms ease, background-color 120ms ease',
        '&:hover': { borderColor: tokens.textSubtle, backgroundColor: '#f3f3f5' },
        '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 2 }
      }}
    >
      {isUploading ? (
        <>
          <CircularProgress size={22} sx={{ color: tokens.textMuted }} />
          <Typography variant="caption">{isOptimizing ? (emailSafe ? 'מכין את התמונה…' : 'ממיר ל-WebP…') : 'מעלה…'}</Typography>
        </>
      ) : compact ? (
        <>
          <AddPhotoAlternateOutlinedIcon sx={{ color: tokens.textSubtle }} />
          <Typography variant="caption">הוספה</Typography>
        </>
      ) : (
        <>
          <CloudUploadOutlinedIcon sx={{ fontSize: 28, color: isDragging ? tokens.text : tokens.textSubtle }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {isDragging ? 'שחררו כאן' : `גררו לכאן ${noun}`}
          </Typography>
          <Typography variant="caption">או לחצו לבחירת קובץ{multiple ? ' (אפשר כמה יחד)' : ''}</Typography>
        </>
      )}
    </Box>
  );

  const removeButton = (url) => (
    <Tooltip title="הסרה">
      <IconButton
        size="small"
        aria-label="הסרה"
        onClick={(e) => { e.stopPropagation(); removeUrl(url); }}
        sx={{
          position: 'absolute',
          top: 6,
          insetInlineEnd: 6,
          p: 0.375,
          backgroundColor: 'rgba(255,255,255,0.92)',
          color: tokens.text,
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
          '&:hover': { backgroundColor: '#fff', color: 'error.main' }
        }}
      >
        <CloseIcon sx={{ fontSize: 16 }} />
      </IconButton>
    </Tooltip>
  );

  const media = (url, alt) => (isVideoUrl(url) ? (
    <>
      <Box component="video" src={url} muted preload="metadata" sx={{ width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#000', display: 'block' }} />
      <PlayCircleOutlineIcon sx={{ position: 'absolute', inset: 0, m: 'auto', color: '#fff', fontSize: 28, pointerEvents: 'none' }} />
    </>
  ) : (
    <Box component="img" src={url} alt={alt} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  ));

  return (
    <Box sx={{ width: '100%', minWidth: 0 }}>
      {label ? (
        <FieldLabel required={required} hint={multiple && existingUrls.length ? `${existingUrls.length} קבצים` : undefined}>
          {label}
        </FieldLabel>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept={acceptVideos ? 'image/*,video/*' : 'image/*'}
        multiple={multiple}
        onChange={(e) => handleFiles(Array.from(e.target.files))}
        style={{ display: 'none' }}
      />

      {multiple && existingUrls.length > 0 ? (
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }} {...dropHandlers}>
          {existingUrls.map((url, index) => (
            <Box
              key={`${url}-${index}`}
              sx={{
                position: 'relative',
                aspectRatio: '1 / 1',
                borderRadius: `${tokens.radiusSm}px`,
                overflow: 'hidden',
                border: `1px solid ${tokens.border}`,
                backgroundColor: tokens.surfaceMuted
              }}
            >
              {media(url, `${index + 1}`)}
              {removeButton(url)}
              <Box
                sx={{
                  position: 'absolute',
                  bottom: 6,
                  insetInlineStart: 6,
                  minWidth: 20,
                  height: 20,
                  px: 0.5,
                  borderRadius: '6px',
                  backgroundColor: 'rgba(24,24,27,0.72)',
                  color: '#fff',
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  display: 'grid',
                  placeItems: 'center'
                }}
              >
                {index + 1}
              </Box>
            </Box>
          ))}
          <Box sx={{ aspectRatio: '1 / 1' }}>{dropZone(true)}</Box>
        </Box>
      ) : singleUrl ? (
        <Box
          {...dropHandlers}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            p: 1,
            border: `1px solid ${isDragging ? tokens.primary : tokens.border}`,
            borderRadius: `${tokens.radiusSm}px`,
            backgroundColor: tokens.surface
          }}
        >
          <Box sx={{ position: 'relative', width: 88, height: 88, borderRadius: '6px', overflow: 'hidden', flexShrink: 0, backgroundColor: tokens.surfaceMuted }}>
            {isUploading ? (
              <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><CircularProgress size={20} /></Box>
            ) : media(singleUrl, label || '')}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" noWrap dir="ltr" sx={{ textAlign: 'end', color: tokens.textMuted }} title={singleUrl}>
              {singleUrl.split('/').pop()}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <Box
                component="button"
                type="button"
                onClick={openPicker}
                disabled={isUploading}
                sx={{ all: 'unset', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600, color: tokens.text, '&:hover': { textDecoration: 'underline' } }}
              >
                {isUploading ? (isOptimizing ? 'ממיר…' : 'מעלה…') : 'החלפה'}
              </Box>
              <Box component="span" sx={{ color: tokens.border }}>|</Box>
              <Box
                component="button"
                type="button"
                onClick={() => removeUrl(singleUrl)}
                disabled={isUploading}
                sx={{ all: 'unset', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600, color: 'error.main', '&:hover': { textDecoration: 'underline' } }}
              >
                הסרה
              </Box>
            </Box>
          </Box>
        </Box>
      ) : (
        dropZone(false)
      )}

      {helperText && !error ? (
        <Typography variant="caption" sx={{ mt: 0.75, display: 'block' }}>{helperText}</Typography>
      ) : null}
      {error ? <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError(null)}>{error}</Alert> : null}
      {notice && !error ? <Alert severity="success" sx={{ mt: 1 }} onClose={() => setNotice(null)}>{notice}</Alert> : null}
    </Box>
  );
}
