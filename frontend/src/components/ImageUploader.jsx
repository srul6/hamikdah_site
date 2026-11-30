import React, { useState, useRef } from 'react';
import { Box, Typography, IconButton, CircularProgress, Alert, Chip } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import ImageIcon from '@mui/icons-material/Image';
import { API_ENDPOINTS } from '../config';
import { compressImageToWebp, formatBytes, BLOCKING_REASONS } from '../utils/compressImage';

export default function ImageUploader({
    label,
    value,
    onChange,
    helperText,
    folder = 'products',
    multiple = false,
    acceptVideos = false,
    // Storage folder context (server builds the key): product the image belongs to, color variant name
    productId = null,
    colorName = ''
}) {
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [notice, setNotice] = useState(null);
    const fileInputRef = useRef(null);

    // Parse existing URLs - handle arrays, JSON-stringified arrays, or comma-separated strings
    const existingUrls = (() => {
        if (!value) return [];
        if (Array.isArray(value)) return value.filter(Boolean);
        if (typeof value !== 'string') return [];
        const s = value.trim();
        if (!s) return [];
        // If this is a JSON array string (e.g. '["a","b"]'), parse it instead of splitting by commas
        if (s.startsWith('[')) {
            try {
                const parsed = JSON.parse(s);
                if (Array.isArray(parsed)) return parsed.filter(Boolean);
            } catch (_) {
                // fall back to comma-splitting below
            }
        }
        return s.split(',').map(url => url.trim()).filter(Boolean);
    })();

    const handleDragEnter = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);

        const files = Array.from(e.dataTransfer.files);
        handleFiles(files);
    };

    const handleFileInput = (e) => {
        const files = Array.from(e.target.files);
        handleFiles(files);
    };

    const handleFiles = async (files) => {
        if (files.length === 0) return;

        // Filter image and/or video files based on acceptVideos prop
        const validFiles = files.filter(file => {
            const isImage = file.type.startsWith('image/');
            const isVideo = file.type.startsWith('video/');

            if (acceptVideos) {
                return isImage || isVideo;
            }
            return isImage;
        });

        if (validFiles.length === 0) {
            setError(acceptVideos ? 'Please select image or video files only' : 'Please select image files only');
            return;
        }

        setError(null);
        setNotice(null);
        setIsUploading(true);
        setUploadProgress(0);

        try {
            // Convert images to WebP in the browser before upload (original dimensions,
            // gentle compression). Sequential on purpose: decoding many large photos at
            // once can exhaust memory. Images that can't become WebP are NOT uploaded.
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
                const result = await compressImageToWebp(original);
                if (BLOCKING_REASONS.includes(result.reason)) {
                    throw new Error(
                        result.reason === 'no-webp-support'
                            ? 'This browser cannot convert images to WebP (e.g. Safari). Please upload from Chrome, Edge or Firefox.'
                            : `"${original.name}" could not be converted to WebP. Try saving it as JPG or PNG and upload again.`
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

            // Presigned upload: auth required; backend generates key and enforces type/size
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
                    throw new Error(isNetwork ? 'Cannot reach the server. Check your connection and that you are logged in.' : e.message);
                }
                const presignData = await presignRes.json().catch(() => ({}));
                if (!presignData.success) {
                    const msg = presignData.error || presignData.message || 'Failed to get upload URL';
                    throw new Error(msg);
                }

                // Try presigned PUT first; on SSL/network error, fall back to proxy (backend uploads to R2).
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
                        body: form,
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!data.success) throw new Error(data.error || 'Proxy upload failed');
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
                            throw new Error(proxyErr.message || 'Upload failed (direct and proxy). Check connection and that you are logged in.');
                        }
                    }
                    throw new Error(e.message);
                }
                if (!putRes.ok) {
                    // e.g. 403 or SSL/cipher error surfaced as non-2xx — try proxy
                    try { return await tryProxyUpload(); } catch (proxyErr) {
                        let detail = '';
                        try { const t = await putRes.text(); if (t) detail = ` — ${t.slice(0, 150)}`; } catch (_) { /* ignore */ }
                        throw new Error(`Upload failed: ${putRes.status}${detail}`);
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
                const allUrls = [...existingUrls, ...newUrls];
                onChange(allUrls);
            } else {
                const publicUrl = await uploadOne(preparedFiles[0]);
                if (multiple) {
                    onChange([...existingUrls, publicUrl]);
                } else {
                    onChange(publicUrl);
                }
            }

            setUploadProgress(100);

            if (convertedCount > 0) {
                setNotice({
                    severity: 'success',
                    text: `Converted ${convertedCount} image${convertedCount > 1 ? 's' : ''} to WebP (original size kept): ${formatBytes(before)} → ${formatBytes(after)}`
                });
            }
        } catch (error) {
            console.error('Upload error:', error);
            let msg = error.message || 'Failed to upload image. Please try again.';
            if (msg === 'Failed to fetch') msg = 'Network error: could not reach the server or storage. Check connection and login. If the error happened when uploading to storage, open DevTools → Network and retry to see the real failure (e.g. CORS, 403, or expired link).';
            if (msg.includes('Authentication')) msg = 'Please log in to the admin panel and try again.';
            setError(msg);
        } finally {
            setIsOptimizing(false);
            setTimeout(() => {
                setIsUploading(false);
                setUploadProgress(0);
            }, 500);
        }
    };

    const handleDeleteImage = (urlToDelete) => {
        if (multiple) {
            // Remove specific URL from the list
            const updatedUrls = existingUrls.filter(url => url !== urlToDelete);
            onChange(updatedUrls);
        } else {
            // Clear single image
            onChange('');
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleClick = () => {
        fileInputRef.current?.click();
    };

    // Helper function to check if URL is a video
    const isVideoUrl = (url) => {
        const videoExtensions = ['.mp4', '.mov', '.avi', '.webm', '.mkv'];
        return videoExtensions.some(ext => url.toLowerCase().includes(ext));
    };

    return (
        <Box sx={{ width: '100%' }}>
            {label && (
                <Typography variant="subtitle2" sx={{ mb: 1, color: '#666' }}>
                    {label}
                </Typography>
            )}

            {/* Existing Images/Videos Display (for multiple mode) */}
            {multiple && existingUrls.length > 0 && (
                <Box sx={{ mb: 2 }}>
                    <Typography variant="caption" sx={{ display: 'block', mb: 1, color: '#666' }}>
                        Uploaded {acceptVideos ? 'Images/Videos' : 'Images'} ({existingUrls.length}):
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {existingUrls.map((url, index) => (
                            <Box
                                key={index}
                                sx={{
                                    position: 'relative',
                                    width: '120px',
                                    height: '120px',
                                    border: '1px solid #ddd',
                                    borderRadius: 1,
                                    overflow: 'hidden',
                                    '&:hover .delete-btn': {
                                        opacity: 1
                                    }
                                }}
                            >
                                {isVideoUrl(url) ? (
                                    <Box
                                        component="video"
                                        src={url}
                                        sx={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'cover',
                                            backgroundColor: '#000'
                                        }}
                                    />
                                ) : (
                                    <Box
                                        component="img"
                                        src={url}
                                        alt={`Image ${index + 1}`}
                                        sx={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'cover'
                                        }}
                                    />
                                )}
                                <IconButton
                                    className="delete-btn"
                                    size="small"
                                    onClick={() => handleDeleteImage(url)}
                                    sx={{
                                        position: 'absolute',
                                        top: 4,
                                        right: 4,
                                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                        opacity: 0,
                                        transition: 'opacity 0.2s',
                                        '&:hover': {
                                            backgroundColor: 'rgba(255, 255, 255, 1)',
                                            color: 'error.main'
                                        }
                                    }}
                                >
                                    <DeleteIcon fontSize="small" />
                                </IconButton>
                                <Chip
                                    label={index + 1}
                                    size="small"
                                    sx={{
                                        position: 'absolute',
                                        bottom: 4,
                                        left: 4,
                                        backgroundColor: 'rgba(229, 90, 61, 0.9)',
                                        color: 'white',
                                        fontWeight: 'bold',
                                        fontSize: '0.7rem'
                                    }}
                                />
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}

            {/* Drop Zone */}
            <Box
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleClick}
                sx={{
                    border: isDragging
                        ? '2px dashed rgba(229, 90, 61, 1)'
                        : '2px dashed #ccc',
                    borderRadius: 2,
                    p: 3,
                    textAlign: 'center',
                    cursor: 'pointer',
                    backgroundColor: isDragging
                        ? 'rgba(229, 90, 61, 0.05)'
                        : 'transparent',
                    transition: 'all 0.3s ease',
                    position: 'relative',
                    minHeight: '120px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    '&:hover': {
                        borderColor: 'rgba(229, 90, 61, 0.5)',
                        backgroundColor: 'rgba(229, 90, 61, 0.02)'
                    }
                }}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={acceptVideos ? "image/*,video/*" : "image/*"}
                    multiple={multiple}
                    onChange={handleFileInput}
                    style={{ display: 'none' }}
                />

                {isUploading ? (
                    <Box sx={{ textAlign: 'center' }}>
                        <CircularProgress
                            size={40}
                            sx={{ color: 'rgba(229, 90, 61, 1)', mb: 1 }}
                        />
                        <Typography variant="body2" color="text.secondary">
                            {isOptimizing ? 'Optimizing images...' : `Uploading... ${uploadProgress}%`}
                        </Typography>
                    </Box>
                ) : !multiple && value ? (
                    // Single image mode with existing image
                    <Box sx={{ width: '100%' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ImageIcon sx={{ color: 'rgba(229, 90, 61, 1)' }} />
                                <Typography variant="body2" sx={{
                                    color: '#333',
                                    wordBreak: 'break-all',
                                    textAlign: 'left',
                                    flex: 1
                                }}>
                                    {value.split('/').pop().substring(0, 50)}
                                    {value.length > 50 && '...'}
                                </Typography>
                            </Box>
                            <IconButton
                                size="small"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteImage(value);
                                }}
                                sx={{ color: 'error.main' }}
                            >
                                <DeleteIcon fontSize="small" />
                            </IconButton>
                        </Box>
                        {value.startsWith('http') && (
                            <Box
                                component="img"
                                src={value}
                                alt="Preview"
                                sx={{
                                    width: '100%',
                                    maxHeight: '150px',
                                    objectFit: 'contain',
                                    borderRadius: 1,
                                    mt: 1
                                }}
                            />
                        )}
                    </Box>
                ) : (
                    // Drop zone for new uploads
                    <>
                        <CloudUploadIcon
                            sx={{
                                fontSize: 48,
                                color: isDragging ? 'rgba(229, 90, 61, 1)' : '#999',
                                mb: 1
                            }}
                        />
                        <Typography variant="body1" sx={{ mb: 0.5, fontWeight: 500 }}>
                            {isDragging
                                ? 'Drop image here'
                                : multiple && existingUrls.length > 0
                                    ? 'Add more images'
                                    : 'Drag & drop image here'
                            }
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            or click to browse
                        </Typography>
                        {multiple && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
                                {existingUrls.length > 0
                                    ? 'Upload more images to add to the gallery'
                                    : 'You can upload multiple images'
                                }
                            </Typography>
                        )}
                    </>
                )}
            </Box>

            {helperText && !error && (
                <Typography variant="caption" sx={{ mt: 0.5, display: 'block', color: '#666' }}>
                    {helperText}
                </Typography>
            )}

            {error && (
                <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}

            {notice && !error && (
                <Alert severity={notice.severity} sx={{ mt: 1 }} onClose={() => setNotice(null)}>
                    {notice.text}
                </Alert>
            )}
        </Box>
    );
}
