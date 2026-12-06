import { useCallback, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

type TeamMember = { id: number; name: string };

interface MentionTextareaProps {
    id: string;
    value: string;
    onChange: (value: string) => void;
    teamMembers: TeamMember[];
    placeholder?: string;
    className?: string;
    rows?: number;
}

export default function MentionTextarea({
    id,
    value,
    onChange,
    teamMembers,
    placeholder,
    className,
    rows = 3,
}: MentionTextareaProps) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const listId = useId();
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    const [mentionStart, setMentionStart] = useState<number>(-1);
    const [activeIndex, setActiveIndex] = useState(0);

    const filteredMembers =
        mentionQuery !== null
            ? teamMembers
                  .filter((m) =>
                      m.name
                          .toLowerCase()
                          .startsWith(mentionQuery.toLowerCase()),
                  )
                  .slice(0, 6)
            : [];

    function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (
            e.nativeEvent.isComposing ||
            mentionQuery === null ||
            filteredMembers.length === 0
        ) {
            return;
        }

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(
                (index) =>
                    (index +
                        (e.key === 'ArrowDown' ? 1 : -1) +
                        filteredMembers.length) %
                    filteredMembers.length,
            );
        } else if (
            e.key === 'Enter' &&
            !e.shiftKey &&
            !e.ctrlKey &&
            !e.altKey &&
            !e.metaKey
        ) {
            e.preventDefault();
            insertMention(
                filteredMembers[
                    Math.min(activeIndex, filteredMembers.length - 1)
                ],
            );
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setMentionQuery(null);
        }
    }

    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLTextAreaElement>) => {
            const newValue = e.target.value;
            const cursor = e.target.selectionStart ?? newValue.length;
            onChange(newValue);

            // Find the most recent @ before the cursor
            const textBeforeCursor = newValue.slice(0, cursor);
            const atMatch = textBeforeCursor.match(/@(\w*)$/);

            if (atMatch) {
                setMentionQuery(atMatch[1]);
                setMentionStart(cursor - atMatch[0].length);
                setActiveIndex(0);
            } else {
                setMentionQuery(null);
            }
        },
        [onChange],
    );

    function insertMention(member: TeamMember) {
        const firstName = member.name.split(' ')[0];
        const before = value.slice(0, mentionStart);
        const after = value.slice(
            mentionStart + 1 + (mentionQuery ?? '').length,
        );
        const newValue = `${before}@${firstName} ${after}`;
        onChange(newValue);
        setMentionQuery(null);

        // Restore focus and position cursor after the inserted mention
        requestAnimationFrame(() => {
            const ta = textareaRef.current;
            if (ta) {
                ta.focus();
                const pos = before.length + firstName.length + 2; // @name + space
                ta.setSelectionRange(pos, pos);
            }
        });
    }

    return (
        <div className="relative">
            <textarea
                id={id}
                ref={textareaRef}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                rows={rows}
                aria-autocomplete="list"
                aria-controls={filteredMembers.length ? listId : undefined}
                aria-activedescendant={
                    filteredMembers.length
                        ? `${listId}-${Math.min(activeIndex, filteredMembers.length - 1)}`
                        : undefined
                }
                className={cn(
                    'w-full resize-none rounded border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
                    className,
                )}
            />

            <div role="status" className="sr-only">
                {filteredMembers.length > 0 &&
                    `${filteredMembers.length} suggestions. ${filteredMembers[Math.min(activeIndex, filteredMembers.length - 1)].name} selected.`}
            </div>
            {mentionQuery !== null && filteredMembers.length > 0 && (
                <ul
                    id={listId}
                    role="listbox"
                    aria-label="Mention suggestions"
                    className="absolute left-0 z-50 mt-1 w-56 rounded border bg-popover py-1 shadow-md"
                >
                    {filteredMembers.map((member, index) => (
                        <li
                            key={member.id}
                            id={`${listId}-${index}`}
                            role="option"
                            aria-selected={index === activeIndex}
                            className={cn(
                                'w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground',
                                index === activeIndex &&
                                    'bg-accent text-accent-foreground',
                            )}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => insertMention(member)}
                        >
                            @{member.name}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
