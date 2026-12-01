// Accessibility helpers for the public site.

/** Runs `handler` when Enter or Space is pressed, like a native button. */
export const activateOnKey = (handler) => (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler(e);
    }
};

/**
 * Props that make a non-button element (Box, Typography, …) reachable and
 * usable from the keyboard and announced as a button, without changing how
 * it looks.
 */
export const buttonProps = (handler, extra = {}) => ({
    role: 'button',
    tabIndex: 0,
    onClick: handler,
    onKeyDown: activateOnKey(handler),
    ...extra
});

/** Hides content visually while keeping it available to screen readers. */
export const visuallyHiddenSx = {
    border: 0,
    clip: 'rect(0 0 0 0)',
    height: '1px',
    margin: '-1px',
    overflow: 'hidden',
    padding: 0,
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: '1px'
};
