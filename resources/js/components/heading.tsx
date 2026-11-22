export default function Heading({
    title,
    description,
    variant = 'default',
    level = 2,
}: {
    title: string;
    description?: string;
    variant?: 'default' | 'small';
    level?: 1 | 2 | 3 | 4;
}) {
    const HeadingTag = `h${level}` as const;

    return (
        <header className={variant === 'small' ? '' : 'mb-8 space-y-0.5'}>
            <HeadingTag
                className={
                    variant === 'small'
                        ? 'mb-0.5 text-base font-medium'
                        : 'text-2xl font-semibold tracking-tight'
                }
            >
                {title}
            </HeadingTag>
            {description && (
                <p className="text-sm text-muted-foreground">{description}</p>
            )}
        </header>
    );
}
