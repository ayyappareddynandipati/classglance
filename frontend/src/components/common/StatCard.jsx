import { Card, CardActionArea, CardContent, Typography } from '@mui/material';

/**
 * A number with its label. With `onClick` the card is a real button; screen readers read the label and
 * the number. `children` go below the number.
 */
const StatCard = ({
    label,
    value,
    color = 'text.primary',
    caption,
    mono = false,
    selected = false,
    onClick,
    children,
}) => {
    const tag = onClick ? 'span' : 'p'; // a button may not contain paragraphs
    const content = (
        <CardContent
            component={onClick ? 'span' : 'div'}
            sx={{ display: 'block', p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}
        >
            <Typography
                component={tag}
                variant="body2"
                color="text.secondary"
                sx={{ mb: 1, display: 'flex', justifyContent: 'space-between', gap: 1 }}
            >
                {label}
            </Typography>
            <Typography
                component={tag}
                variant="h3"
                sx={{
                    display: 'block',
                    fontWeight: 500,
                    fontVariantNumeric: 'tabular-nums',
                    color,
                    ...(mono && { fontFamily: "'IBM Plex Mono', monospace" }),
                }}
            >
                {value}
            </Typography>
            {caption && (
                <Typography component={tag} variant="caption" color="text.secondary">
                    {caption}
                </Typography>
            )}
            {children}
        </CardContent>
    );

    if (!onClick) return <Card>{content}</Card>;
    return (
        <Card sx={selected ? { border: '2px solid', borderColor: color } : undefined}>
            <CardActionArea onClick={onClick} aria-pressed={selected} sx={{ height: '100%' }}>
                {content}
            </CardActionArea>
        </Card>
    );
};

export default StatCard;
