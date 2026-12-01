import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography,
  CircularProgress, useMediaQuery
} from '@mui/material';

/* ------------------------------------------------------------------ */
/* Toasts                                                             */
/* ------------------------------------------------------------------ */

const NotifyContext = createContext(null);

export function useNotify() {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error('useNotify must be used inside <FeedbackProvider>');
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Confirm dialog                                                     */
/* ------------------------------------------------------------------ */

const ConfirmContext = createContext(null);

/**
 * const confirm = useConfirm();
 * if (await confirm({ title, message, confirmLabel, danger: true })) { ... }
 *
 * With `onConfirm`, the dialog stays open with a spinner until the promise settles,
 * and closes only on success (errors are shown inline).
 */
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside <FeedbackProvider>');
  return ctx;
}

export function FeedbackProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const resolverRef = useRef(null);
  const isMobile = useMediaQuery('(max-width:600px)');

  const show = useCallback((message, severity = 'success') => {
    setToast({ message, severity, key: Date.now() });
  }, []);

  const notify = useMemo(() => ({
    success: (m) => show(m, 'success'),
    error: (m) => show(m, 'error'),
    info: (m) => show(m, 'info'),
    warning: (m) => show(m, 'warning')
  }), [show]);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolverRef.current = resolve;
    setConfirmError('');
    setBusy(false);
    setConfirmState(options || {});
  }), []);

  const close = (result) => {
    if (busy) return;
    resolverRef.current?.(result);
    resolverRef.current = null;
    setConfirmState(null);
  };

  const handleConfirm = async () => {
    if (!confirmState?.onConfirm) {
      close(true);
      return;
    }
    setBusy(true);
    setConfirmError('');
    try {
      await confirmState.onConfirm();
      setBusy(false);
      resolverRef.current?.(true);
      resolverRef.current = null;
      setConfirmState(null);
    } catch (e) {
      setBusy(false);
      setConfirmError(e?.message || 'הפעולה נכשלה');
    }
  };

  return (
    <NotifyContext.Provider value={notify}>
      <ConfirmContext.Provider value={confirm}>
        {children}

        <Snackbar
          key={toast?.key}
          open={!!toast}
          autoHideDuration={toast?.severity === 'error' ? 7000 : 3500}
          onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: isMobile ? 'center' : 'right' }}
        >
          {toast ? (
            <Alert
              severity={toast.severity}
              variant="filled"
              onClose={() => setToast(null)}
              sx={{
                minWidth: 280,
                boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                alignItems: 'center',
                '& .MuiAlert-icon': { paddingTop: 0 },
                ...(toast.severity === 'success' ? { backgroundColor: '#18181b' } : null)
              }}
            >
              {toast.message}
            </Alert>
          ) : undefined}
        </Snackbar>

        <Dialog
          open={!!confirmState}
          onClose={() => close(false)}
          maxWidth="xs"
          fullWidth
          dir="rtl"
        >
          <DialogTitle>{confirmState?.title || 'לאשר את הפעולה?'}</DialogTitle>
          <DialogContent sx={{ pt: 0 }}>
            {confirmState?.message ? (
              <Typography variant="body2" color="text.secondary" component="div">
                {confirmState.message}
              </Typography>
            ) : null}
            {confirmError ? (
              <Alert severity="error" sx={{ mt: 2 }}>{confirmError}</Alert>
            ) : null}
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" onClick={() => close(false)} disabled={busy}>
              {confirmState?.cancelLabel || 'ביטול'}
            </Button>
            <Button
              variant="contained"
              color={confirmState?.danger ? 'error' : 'primary'}
              onClick={handleConfirm}
              disabled={busy}
              autoFocus
              startIcon={busy ? <CircularProgress size={14} color="inherit" /> : null}
            >
              {confirmState?.confirmLabel || 'אישור'}
            </Button>
          </DialogActions>
        </Dialog>
      </ConfirmContext.Provider>
    </NotifyContext.Provider>
  );
}
