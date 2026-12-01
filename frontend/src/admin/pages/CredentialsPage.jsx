import React, { useState } from 'react';
import { Box, Button, Typography, Alert, CircularProgress, IconButton, InputAdornment, Skeleton } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, put } from '../api';
import { useResource } from '../hooks';
import { useNotify } from '../components/feedback';
import { PageHeader, Section, Field, ErrorBanner } from '../components/ui';

const MIN_PASSWORD_LENGTH = 10;

function PasswordField({ value, onChange, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field
      type={show ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      dir="ltr"
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <IconButton size="small" edge="end" aria-label={show ? 'הסתרת סיסמה' : 'הצגת סיסמה'} onClick={() => setShow((v) => !v)}>
              {show ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
            </IconButton>
          </InputAdornment>
        )
      }}
      {...props}
    />
  );
}

export default function CredentialsPage() {
  const notify = useNotify();
  const { data, setData, loading, error, reload } = useResource(
    () => get(`${API_ENDPOINTS.admin}/credentials`),
    null
  );
  const [username, setUsername] = useState(null); // null = untouched → show current
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const currentUsername = data?.username || '';
  const usernameValue = username ?? currentUsername;
  const usernameChanged = usernameValue.trim() !== currentUsername;
  const passwordChanged = newPassword.length > 0;
  const hasChanges = usernameChanged || passwordChanged;

  const validate = () => {
    const e = {};
    const u = usernameValue.trim();
    if (u.length < 3 || u.length > 64 || /\s/.test(u)) e.username = 'שם המשתמש חייב להכיל 3–64 תווים, ללא רווחים';
    if (passwordChanged && newPassword.length < MIN_PASSWORD_LENGTH) e.newPassword = `לפחות ${MIN_PASSWORD_LENGTH} תווים`;
    if (passwordChanged && confirmPassword !== newPassword) e.confirmPassword = 'הסיסמאות לא תואמות';
    if (!currentPassword) e.currentPassword = 'נדרשת הסיסמה הנוכחית כדי לאשר את השינוי';
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    setSubmitError('');
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const result = await put(`${API_ENDPOINTS.admin}/credentials`, {
        currentPassword,
        username: usernameValue.trim(),
        newPassword: passwordChanged ? newPassword : undefined
      });
      setData({ username: result.username, source: result.source });
      setUsername(null);
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      notify.success('פרטי ההתחברות עודכנו. מכשירים אחרים נותקו.');
    } catch (err) {
      setSubmitError(err.message || 'העדכון נכשל');
    } finally {
      setSaving(false);
    }
  };

  const clearError = (key) => { if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined })); };

  return (
    <>
      <PageHeader
        title="פרטי התחברות"
        description="שינוי שם המשתמש והסיסמה לכניסה לניהול האתר."
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Box
        component="form"
        noValidate
        onSubmit={(ev) => { ev.preventDefault(); if (!saving && hasChanges) save(); }}
        sx={{ display: 'grid', gap: 2.5, maxWidth: 560 }}
      >
        {loading ? (
          <Skeleton variant="rounded" height={320} />
        ) : error ? null : (
          <>
            {data?.source === 'env' ? (
              <Alert severity="info">
                כרגע ההתחברות מוגדרת בהגדרות השרת. אחרי השמירה כאן, הפרטים החדשים יישמרו במסד הנתונים ויחליפו את הגדרות השרת.
              </Alert>
            ) : null}

            <Section title="שם משתמש">
              <Field
                label="שם משתמש"
                dir="ltr"
                autoComplete="username"
                value={usernameValue}
                onChange={(ev) => { setUsername(ev.target.value); clearError('username'); }}
                error={!!errors.username}
                helperText={errors.username || (usernameChanged ? `במקום ${currentUsername}` : ' ')}
              />
            </Section>

            <Section title="סיסמה חדשה" description="השאירו ריק כדי להשאיר את הסיסמה הנוכחית.">
              <PasswordField
                label="סיסמה חדשה"
                autoComplete="new-password"
                value={newPassword}
                onChange={(ev) => { setNewPassword(ev.target.value); clearError('newPassword'); }}
                error={!!errors.newPassword}
                helperText={errors.newPassword || `לפחות ${MIN_PASSWORD_LENGTH} תווים. מומלץ משפט ארוך או מנהל סיסמאות.`}
              />
              {passwordChanged ? (
                <PasswordField
                  label="אימות הסיסמה החדשה"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(ev) => { setConfirmPassword(ev.target.value); clearError('confirmPassword'); }}
                  error={!!errors.confirmPassword}
                  helperText={errors.confirmPassword}
                />
              ) : null}
            </Section>

            {hasChanges ? (
              <Section title="אישור" description="לאבטחה, הזינו את הסיסמה הנוכחית. אחרי השמירה, כל המכשירים האחרים שמחוברים לניהול ינותקו.">
                <PasswordField
                  label="סיסמה נוכחית"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(ev) => { setCurrentPassword(ev.target.value); clearError('currentPassword'); }}
                  error={!!errors.currentPassword}
                  helperText={errors.currentPassword}
                />
                {submitError ? <Alert severity="error">{submitError}</Alert> : null}
                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                  <Button
                    variant="outlined"
                    disabled={saving}
                    onClick={() => {
                      setUsername(null); setNewPassword(''); setConfirmPassword(''); setCurrentPassword('');
                      setErrors({}); setSubmitError('');
                    }}
                  >
                    ביטול
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={saving}
                    startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
                  >
                    {saving ? 'שומר…' : 'שמירת פרטי התחברות'}
                  </Button>
                </Box>
              </Section>
            ) : (
              <Typography variant="body2" color="text.secondary">שנו את שם המשתמש או הזינו סיסמה חדשה כדי לשמור.</Typography>
            )}
          </>
        )}
      </Box>
    </>
  );
}
