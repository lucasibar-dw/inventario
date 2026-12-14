import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function useIsMobile() {
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);
    return isMobile;
}

export function useSwipeNavigation(onSwipeLeft?: () => void, onSwipeRight?: () => void) {
    const touchStart = useRef<number | null>(null);
    const touchEnd = useRef<number | null>(null);

    const minSwipeDistance = 70;

    const onTouchStart = (e: React.TouchEvent | TouchEvent) => {
        touchEnd.current = null;
        touchStart.current = ('touches' in e) ? e.touches[0].clientX : (e as any).clientX;
    };

    const onTouchMove = (e: React.TouchEvent | TouchEvent) => {
        touchEnd.current = ('touches' in e) ? e.touches[0].clientX : (e as any).clientX;
    };

    const onTouchEnd = () => {
        if (!touchStart.current || !touchEnd.current) return;
        const distance = touchStart.current - touchEnd.current;
        const isLeftSwipe = distance > minSwipeDistance;
        const isRightSwipe = distance < -minSwipeDistance;
        if (isLeftSwipe && onSwipeLeft) onSwipeLeft();
        if (isRightSwipe && onSwipeRight) onSwipeRight();
    };

    return { onTouchStart, onTouchMove, onTouchEnd };
}

export function PageHeader({ title, subtitle, children, hideTitleOnMobile }: { title: string; subtitle?: string; children?: React.ReactNode; hideTitleOnMobile?: boolean }) {
    const isMobile = useIsMobile();
    const shouldHideTitle = isMobile && hideTitleOnMobile;
    
    return (
        <div style={{ 
            display: 'flex', 
            flexWrap: 'wrap', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            marginBottom: isMobile ? '16px' : '24px', 
            gap: '12px',
            width: '100%',
            boxSizing: 'border-box'
        }}>
            {!shouldHideTitle && (
                <div style={{ minWidth: isMobile ? 'auto' : '200px', flex: 1 }}>
                    <h1 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: isMobile ? '18px' : '22px', fontWeight: 800, margin: 0 }}>{title}</h1>
                    {subtitle && <p style={{ color: 'var(--text-subtle, #6b7280)', fontSize: '12px', margin: '4px 0 0' }}>{subtitle}</p>}
                </div>
            )}
            <div style={{ 
                display: 'flex', 
                gap: '8px', 
                marginLeft: shouldHideTitle ? '0' : 'auto', 
                width: isMobile ? '100%' : 'auto',
                justifyContent: isMobile ? 'flex-end' : 'flex-start',
                flexWrap: 'wrap'
            }}>
                {children}
            </div>
        </div>
    );
}

export function Card({ children, style, className, onClick }: { 
    children: React.ReactNode; 
    style?: React.CSSProperties; 
    className?: string;
    onClick?: () => void;
}) {
    return (
        <div 
            className={className}
            onClick={onClick}
            style={{ background: 'var(--bg-secondary, #1a1d2e)', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '12px', overflow: 'hidden', ...style }}
        >
            {children}
        </div>
    );
}

export function Btn({ children, onClick, variant = 'primary', small, disabled, style, title, buttonRef, tabIndex, type = 'button' }: {
    children: React.ReactNode; onClick?: (e: React.MouseEvent) => void; variant?: 'primary' | 'secondary' | 'danger';
    small?: boolean; disabled?: boolean; style?: React.CSSProperties; title?: string;
    buttonRef?: React.Ref<HTMLButtonElement>; tabIndex?: number; type?: 'button' | 'submit' | 'reset';
}) {
    const colors = {
        primary: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
        secondary: 'transparent',
        danger: 'rgba(239,68,68,0.15)',
    };
    const textColor = { primary: '#fff', secondary: 'var(--text-muted, #9ca3af)', danger: '#f87171' };
    return (
        <button
            ref={buttonRef}
            type={type}
            tabIndex={tabIndex}
            onClick={onClick} disabled={disabled} title={title}
            style={{
                background: colors[variant], color: textColor[variant],
                border: variant === 'secondary' ? '1px solid var(--border-strong, #374151)' : variant === 'danger' ? '1px solid rgba(239,68,68,0.3)' : 'none',
                borderRadius: '8px', padding: small ? '6px 10px' : '10px 18px',
                fontSize: small ? '11px' : '14px', fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.5 : 1, transition: 'all 0.15s', 
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                ...style,
            }}
        >{children}</button>
    );
}

export function Input({ label, value, onChange, type = 'text', placeholder, style, disabled, onKeyDown, inputRef, inputProps }: {
    label?: string; value: string; onChange: (v: string) => void;
    type?: string; placeholder?: string; style?: React.CSSProperties; disabled?: boolean;
    onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    inputRef?: React.Ref<HTMLInputElement>;
    inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}) {
    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === 'password';
    const currentType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
        <div style={style}>
            {label && <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '4px' }}>{label}</label>}
            <div style={{ position: 'relative' }}>
                <input
                    ref={inputRef}
                    type={currentType} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} disabled={disabled}
                    onKeyDown={onKeyDown}
                    {...inputProps}
                    style={{
                        width: '100%', background: disabled ? 'var(--bg-secondary, #1a1d2e)' : 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                        padding: '8px 10px', paddingRight: isPassword ? '35px' : '10px', color: disabled ? 'var(--text-dimmed, #4b5563)' : 'var(--text-primary, #f3f4f6)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                        cursor: disabled ? 'not-allowed' : 'text', opacity: disabled ? 0.6 : 1,
                        ...inputProps?.style,
                    }}
                />
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        style={{
                            position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                            background: 'none', border: 'none', color: 'var(--text-subtle, #6b7280)', cursor: 'pointer',
                            padding: '4px', display: 'flex', alignItems: 'center', fontSize: '14px'
                        }}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            {showPassword ? (
                                <>
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                    <circle cx="12" cy="12" r="3" />
                                </>
                            ) : (
                                <>
                                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                    <line x1="1" y1="1" x2="23" y2="23" />
                                </>
                            )}
                        </svg>
                    </button>
                )}
            </div>
        </div>
    );
}

export function Select({ label, value, onChange, options, style, disabled }: {
    label?: string; value: string; onChange: (v: string) => void;
    options: { value: string; label: string }[]; style?: React.CSSProperties;
    disabled?: boolean;
}) {
    return (
        <div style={style}>
            {label && <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '4px' }}>{label}</label>}
            <select
                value={value} onChange={e => onChange(e.target.value)}
                disabled={disabled}
                style={{
                    width: '100%', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                    padding: '8px 10px', color: 'var(--text-primary, #f3f4f6)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                    colorScheme: 'inherit',
                    opacity: disabled ? 0.6 : 1,
                    cursor: disabled ? 'not-allowed' : 'default'
                }}
            >
                {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
        </div>
    );
}

export function SearchSelect({ label, value, onChange, options, style, disabled, placeholder, onSelectNext, inputRef: externalInputRef, compact }: {
    label?: string; value: string; onChange: (v: string) => void;
    options: { value: string; label: string; searchText?: string }[]; style?: React.CSSProperties;
    disabled?: boolean; placeholder?: string;
    onSelectNext?: () => void;
    inputRef?: React.Ref<HTMLInputElement>;
    compact?: boolean;
}) {
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number; placeAbove: boolean } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const internalInputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const selectedLabel = value ? (options.find(o => o.value === value)?.label || '') : '';

    const updatePosition = () => {
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const dropdownMaxHeight = 220;
        const placeAbove = spaceBelow < dropdownMaxHeight && spaceAbove > spaceBelow;

        setDropdownPos({
            top: placeAbove ? Math.max(8, rect.top - 4) : rect.bottom + 4,
            left: Math.max(8, rect.left),
            width: rect.width,
            placeAbove,
        });
    };

    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handleScrollOrResize = () => {
            updatePosition();
        };

        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                ref.current && !ref.current.contains(target) &&
                listRef.current && !listRef.current.contains(target)
            ) {
                setOpen(false);
                setSearch('');
            }
        };

        window.addEventListener('scroll', handleScrollOrResize, true);
        window.addEventListener('resize', handleScrollOrResize);
        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            window.removeEventListener('scroll', handleScrollOrResize, true);
            window.removeEventListener('resize', handleScrollOrResize);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [open]);

    const normalizeSearch = (str: string) =>
        (str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();

    const normalizedQuery = normalizeSearch(search).trim();
    const searchTokens = normalizedQuery.split(/\s+/).filter(Boolean);

    const filtered = options
        .filter(o => {
            if (searchTokens.length === 0) return true;
            if (o.value === '') return false;
            if (o.value === '__CREATE__' || o.value === '__new__') return true;
            const target = normalizeSearch(`${o.label} ${o.searchText || ''}`);
            return searchTokens.every(token => target.includes(token));
        })
        .sort((a, b) => {
            if (!normalizedQuery) return 0;
            const aNorm = normalizeSearch(a.label).trim();
            const bNorm = normalizeSearch(b.label).trim();
            const aRank = aNorm === normalizedQuery ? 0 : aNorm.startsWith(normalizedQuery) ? 1 : 2;
            const bRank = bNorm === normalizedQuery ? 0 : bNorm.startsWith(normalizedQuery) ? 1 : 2;
            return aRank - bRank;
        });

    useEffect(() => {
        if (open && normalizedQuery.length > 0 && filtered.length > 0) {
            setHighlightedIndex(0);
        } else {
            setHighlightedIndex(-1);
        }
    }, [search, open, filtered.length]);

    useEffect(() => {
        if (open && highlightedIndex >= 0 && listRef.current) {
            const item = listRef.current.children[highlightedIndex] as HTMLElement;
            if (item) {
                const parent = listRef.current;
                if (item.offsetTop < parent.scrollTop) {
                    parent.scrollTop = item.offsetTop;
                } else if (item.offsetTop + item.offsetHeight > parent.scrollTop + parent.offsetHeight) {
                    parent.scrollTop = item.offsetTop + item.offsetHeight - parent.offsetHeight;
                }
            }
        }
    }, [highlightedIndex, open]);

    const handleSelect = (val: string) => {
        onChange(val);
        setOpen(false);
        setSearch('');
        if (onSelectNext) {
            setTimeout(onSelectNext, 40);
        }
    };

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        onChange('');
        setSearch('');
        setOpen(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!open) {
            if (e.key === 'ArrowDown') {
                setOpen(true);
                e.preventDefault();
            } else if (e.key === 'Enter') {
                if (value && onSelectNext) {
                    e.preventDefault();
                    onSelectNext();
                } else {
                    setOpen(true);
                    e.preventDefault();
                }
            }
            return;
        }

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex(prev => (prev < filtered.length - 1 ? prev + 1 : prev));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex(prev => (prev > 0 ? prev - 1 : 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (highlightedIndex >= 0 && highlightedIndex < filtered.length) {
                handleSelect(filtered[highlightedIndex].value);
            } else if (filtered.length > 0) {
                handleSelect(filtered[0].value);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
            setSearch('');
        } else if (e.key === 'Tab') {
            if (highlightedIndex >= 0 && highlightedIndex < filtered.length) {
                handleSelect(filtered[highlightedIndex].value);
            } else {
                setOpen(false);
                setSearch('');
            }
        }
    };

    return (
        <div style={{ position: 'relative', ...style }} ref={ref}>
            {label && <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '4px' }}>{label}</label>}
            <div
                onClick={() => { if (!disabled) { setOpen(true); setTimeout(() => internalInputRef.current?.focus(), 50); } }}
                style={{
                    width: '100%', background: 'var(--bg-primary, #0f1117)', border: `1px solid ${open ? '#6366f1' : 'var(--border-strong, #374151)'}`, borderRadius: '8px',
                    padding: '0', color: 'var(--text-primary, #f3f4f6)', fontSize: '13px', boxSizing: 'border-box',
                    opacity: disabled ? 0.6 : 1, cursor: disabled ? 'not-allowed' : 'pointer',
                    display: 'flex', alignItems: 'center', position: 'relative', transition: 'border-color 0.2s',
                }}
            >
                <input
                    ref={(node) => {
                        (internalInputRef as any).current = node;
                        if (typeof externalInputRef === 'function') externalInputRef(node);
                        else if (externalInputRef) (externalInputRef as any).current = node;
                    }}
                    value={open ? search : selectedLabel}
                    onChange={e => { setSearch(e.target.value); if (!open) setOpen(true); }}
                    onFocus={() => { if (!disabled) setOpen(true); }}
                    onBlur={(e) => {
                        const next = e.relatedTarget as Node | null;
                        if (
                            next &&
                            ((ref.current && ref.current.contains(next)) ||
                                (listRef.current && listRef.current.contains(next)))
                        ) {
                            return;
                        }
                        setOpen(false);
                        setSearch('');
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={value ? selectedLabel : (placeholder || 'Buscar...')}
                    disabled={disabled}
                    style={{
                        flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none',
                        color: 'var(--text-primary, #f3f4f6)', fontSize: compact ? '12px' : '13px', padding: compact ? '5px 7px' : '8px 10px', boxSizing: 'border-box',
                        cursor: disabled ? 'not-allowed' : 'text',
                    }}
                />
                {value && !open && !disabled && (
                    <button type="button" tabIndex={-1} onClick={handleClear} style={{
                        background: 'none', border: 'none', color: 'var(--text-subtle, #6b7280)', cursor: 'pointer',
                        padding: compact ? '0 5px' : '0 8px', fontSize: compact ? '12px' : '14px', lineHeight: 1, display: 'flex', alignItems: 'center'
                    }}>✕</button>
                )}
                <span style={{ padding: compact ? '0 6px' : '0 8px', color: 'var(--text-dimmed, #4b5563)', fontSize: '10px', pointerEvents: 'none' }}>▼</span>
            </div>
            {open && dropdownPos && createPortal(
                <div
                    ref={listRef}
                    style={{
                        position: 'fixed',
                        top: dropdownPos.placeAbove ? undefined : `${dropdownPos.top}px`,
                        bottom: dropdownPos.placeAbove ? `${window.innerHeight - dropdownPos.top}px` : undefined,
                        left: `${dropdownPos.left}px`,
                        width: `${dropdownPos.width}px`,
                        background: 'var(--bg-secondary, #1a1d2e)',
                        border: '1px solid var(--border-strong, #374151)',
                        borderRadius: '8px',
                        boxShadow: 'var(--shadow-dropdown, 0 12px 30px 0 rgba(0, 0, 0, 0.75))',
                        zIndex: 99999,
                        maxHeight: '220px',
                        overflowY: 'auto',
                    }}
                >
                    {filtered.length === 0 && (
                        <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-dimmed, #4b5563)', fontSize: '12px' }}>Sin resultados</div>
                    )}
                    {filtered.map((o, i) => {
                        const isHighlighted = i === highlightedIndex;
                        const isSelected = o.value === value;
                        const isCreateOption = o.value === '__CREATE__';
                        return (
                            <div
                                key={o.value || `empty-${i}`}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelect(o.value);
                                }}
                                style={{
                                    padding: '8px 12px', fontSize: '13px', cursor: 'pointer',
                                    color: isCreateOption ? '#818cf8' : (isSelected ? '#a5b4fc' : 'var(--text-secondary, #d1d5db)'),
                                    fontWeight: isCreateOption ? 700 : (isSelected ? 600 : 400),
                                    background: isHighlighted ? 'rgba(99, 102, 241, 0.2)' : (isSelected ? 'rgba(99, 102, 241, 0.1)' : (isCreateOption ? 'rgba(99, 102, 241, 0.06)' : 'transparent')),
                                    borderBottom: i === filtered.length - 1 ? 'none' : '1px solid var(--border-subtle, #1e2133)',
                                    transition: 'background 0.1s',
                                    display: 'flex', alignItems: 'center', gap: '6px'
                                }}
                                onMouseEnter={() => setHighlightedIndex(i)}
                            >
                                {o.label}
                            </div>
                        );
                    })}
                </div>,
                document.body
            )}
        </div>
    );
}

export function GroupedSelect({ label, value, onChange, groups, style }: {
    label?: string; value: string; onChange: (v: string) => void;
    groups: { groupLabel: string; options: { value: string; label: string }[] }[];
    style?: React.CSSProperties;
}) {
    return (
        <div style={style}>
            {label && <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '4px' }}>{label}</label>}
            <select
                value={value} onChange={e => onChange(e.target.value)}
                style={{
                    width: '100%', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                    padding: '8px 10px', color: 'var(--text-primary, #f3f4f6)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                    colorScheme: 'inherit'
                }}
            >
                <option value="">— Sin posición —</option>
                {groups.map(g => (
                    <optgroup key={g.groupLabel} label={g.groupLabel}>
                        {g.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </optgroup>
                ))}
            </select>
        </div>
    );
}

export function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
    return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{
                background: 'var(--bg-secondary, #1a1d2e)', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '16px',
                width: wide ? 'min(960px, 95vw)' : 'min(520px, 95vw)',
                maxHeight: '90vh', overflow: 'auto', padding: '24px',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h2 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '17px', fontWeight: 700, margin: 0 }}>{title}</h2>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-subtle, #6b7280)', cursor: 'pointer', fontSize: '20px' }}>✕</button>
                </div>
                {children}
            </div>
        </div>
    );
}

export function Spinner({ size = '24px', padding = '20px', color = '#6366f1' }: { size?: string; padding?: string; color?: string } = {}) {
    return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding }}>
            <div className="spinner" style={{
                width: size, height: size, border: '3px solid rgba(99, 102, 241, 0.1)',
                borderTop: `3px solid ${color}`, borderRadius: '50%',
                animation: 'spin 0.8s linear infinite'
            }}></div>
            <style>{`
                @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
}

export function PageLoader({ text = 'Cargando...', minHeight = '350px' }: { text?: string; minHeight?: string } = {}) {
    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight,
            height: '100%',
            width: '100%',
            background: 'transparent',
            color: 'var(--text-primary, #e6e1e5)',
            fontFamily: 'Roboto, system-ui, sans-serif'
        }}>
            <Spinner size="40px" padding="0" />
            <div style={{
                fontSize: '12px',
                color: 'var(--text-muted, #CAC4D0)',
                letterSpacing: '2px',
                textTransform: 'uppercase',
                fontWeight: 700,
                opacity: 0.8,
                marginTop: '20px',
                animation: 'pulse-page-loader 1.5s ease-in-out infinite',
                textAlign: 'center',
                padding: '0 20px'
            }}>
                {text}
            </div>
            <style>{`
                @keyframes pulse-page-loader { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
            `}</style>
        </div>
    );
}

export function Table({ cols, rows, loading, minWidth = '100%', onRowClick }: { 
    cols: (string | React.ReactNode)[]; 
    rows: (string | React.ReactNode)[][]; 
    loading?: boolean; 
    minWidth?: string;
    onRowClick?: (index: number) => void;
}) {
    return (
        <div style={{ width: '100%', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth }}>
                <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                        {cols.map((c, i) => (
                            <th key={i} style={{ padding: '8px 10px', color: 'var(--text-subtle, #6b7280)', fontSize: '11px', fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{c}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 && !loading && (
                        <tr><td colSpan={cols.length} style={{ padding: '48px', textAlign: 'center', color: 'var(--text-dimmed, #4b5563)', fontSize: '14px' }}>No hay datos disponibles</td></tr>
                    )}
                    {loading && (
                        <tr><td colSpan={cols.length}><Spinner /></td></tr>
                    )}
                    {rows.map((row, i) => (
                        <tr 
                            key={i} 
                            onClick={() => onRowClick && onRowClick(i)}
                            style={{ 
                                borderBottom: '1px solid var(--border-subtle, #1e2133)', 
                                background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)',
                                cursor: onRowClick ? 'pointer' : 'default',
                                transition: 'background 0.2s'
                            }}
                            onMouseEnter={e => { if (onRowClick) e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                            onMouseLeave={e => { if (onRowClick) e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)'; }}
                        >
                            {row.map((cell, j) => (
                                <td key={j} style={{ padding: '8px 10px', color: 'var(--text-secondary, #d1d5db)', fontSize: '13px' }}>{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function ActionMenu({ options }: { options: { label: string; onClick: () => void; icon?: string; color?: string }[] }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const updatePos = () => {
        if (!buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        setPos({
            top: rect.bottom + 4,
            right: window.innerWidth - rect.right,
        });
    };

    useEffect(() => {
        if (!open) return;
        updatePos();

        const handleScrollOrResize = () => updatePos();
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                buttonRef.current && !buttonRef.current.contains(target) &&
                menuRef.current && !menuRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };

        window.addEventListener('scroll', handleScrollOrResize, true);
        window.addEventListener('resize', handleScrollOrResize);
        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            window.removeEventListener('scroll', handleScrollOrResize, true);
            window.removeEventListener('resize', handleScrollOrResize);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [open]);

    return (
        <div style={{ display: 'inline-block' }}>
            <button 
                ref={buttonRef}
                onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                style={{ background: 'var(--bg-action-trigger, rgba(255,255,255,0.05))', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '4px', cursor: 'pointer', padding: '4px 8px', color: 'var(--text-muted, #9ca3af)' }}
            >
                •••
            </button>
            {open && pos && createPortal(
                <div 
                    ref={menuRef}
                    style={{
                        position: 'fixed', right: `${pos.right}px`, top: `${pos.top}px`,
                        background: 'var(--bg-secondary, #1a1d2e)', border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                        boxShadow: '0 10px 25px -3px rgba(0, 0, 0, 0.6)', zIndex: 99999, minWidth: '160px',
                        overflow: 'hidden'
                    }}
                >
                    {options.map((opt, i) => (
                        <div 
                            key={i} 
                            onClick={(e) => { e.stopPropagation(); opt.onClick(); setOpen(false); }}
                            style={{ 
                                padding: '10px 16px', fontSize: '13px', color: opt.color || 'var(--text-secondary, #d1d5db)', 
                                cursor: 'pointer', borderBottom: i === options.length - 1 ? 'none' : '1px solid var(--border-color, #2a2d3e)',
                                display: 'flex', alignItems: 'center', gap: '8px'
                            }}
                            className="hoverable-option"
                        >
                            {opt.icon && <span>{opt.icon}</span>}
                            {opt.label}
                        </div>
                    ))}
                    <style>{`.hoverable-option:hover { background: rgba(99, 102, 241, 0.1); }`}</style>
                </div>,
                document.body
            )}
        </div>
    );
}

export function ResponsiveTable({ 
    desktopCols, 
    renderDesktopRow, 
    renderMobileCard,
    data,
    loading 
}: { 
    desktopCols: (string | React.ReactNode)[]; 
    renderDesktopRow: (item: any, index: number) => (string | React.ReactNode)[];
    renderMobileCard: (item: any, index: number) => React.ReactNode;
    data: any[];
    loading?: boolean;
}) {
    const isMobile = useIsMobile();
    
    if (loading) return <Spinner />;
    if (data.length === 0) return <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dimmed, #4b5563)', border: '2px dashed var(--border-subtle, #1e2133)', borderRadius: '16px' }}>No hay registros para mostrar</div>;

    if (isMobile) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {data.map((item, i) => (
                    <Card key={i} style={{ padding: '16px', position: 'relative' }}>
                        {renderMobileCard(item, i)}
                    </Card>
                ))}
            </div>
        );
    }

    return (
        <Table 
            cols={desktopCols} 
            rows={data.map((item, i) => renderDesktopRow(item, i))} 
        />
    );
}

export function Badge({ children, color = '#a5b4fc' }: { children: React.ReactNode; color?: string }) {
    return (
        <span style={{ background: `${color}20`, color, borderRadius: '99px', padding: '2px 10px', fontSize: '11px', fontWeight: 600 }}>
            {children}
        </span>
    );
}

export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-subtle, #6b7280)', display: 'flex', alignItems: 'center' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
            </span>
            <input
                value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder ?? 'Buscar...'}
                style={{
                    background: 'var(--bg-secondary, #1a1d2e)', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '8px',
                    padding: '8px 12px 8px 34px', color: 'var(--text-primary, #f3f4f6)', fontSize: '13px', outline: 'none', width: '240px',
                }}
            />
        </div>
    );
}

export function InfoTooltip({ text }: { text: string }) {
    return (
        <span 
            title={text} 
            style={{ 
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                width: '14px', height: '14px', borderRadius: '50%', background: 'var(--border-strong, #374151)',
                color: 'var(--text-muted, #9ca3af)', fontSize: '10px', cursor: 'help', marginLeft: '6px'
            }}
        >?</span>
    );
}

export function EditableCell({ value, onSave, numeric, style, inputStyle }: { value: string; onSave: (v: string) => Promise<void>; numeric?: boolean; style?: React.CSSProperties; inputStyle?: React.CSSProperties }) {
    const [editing, setEditing] = React.useState(false);
    const [draft, setDraft] = React.useState(value);
    const [saving, setSaving] = React.useState(false);
    const [lastSavedValue, setLastSavedValue] = React.useState<string | null>(null);
    const ref = React.useRef<HTMLInputElement>(null);
    const isCommittingRef = React.useRef(false);

    React.useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);

    React.useEffect(() => {
        if (!editing) {
            setDraft(value);
        }
    }, [value, editing]);

    React.useEffect(() => {
        if (lastSavedValue === null) return;
        
        let isMatch = false;
        if (numeric) {
            const valNum = Number(value);
            const savedNum = Number(lastSavedValue);
            isMatch = !isNaN(valNum) && !isNaN(savedNum) && valNum === savedNum;
        } else {
            isMatch = value === lastSavedValue;
        }

        if (isMatch) {
            setLastSavedValue(null);
        }
    }, [value, lastSavedValue, numeric]);

    React.useEffect(() => {
        if (lastSavedValue === null) return;

        // Safety fallback: if after 6 seconds the value hasn't synced, clear the spinner
        const timeoutId = setTimeout(() => {
            setLastSavedValue(null);
        }, 6000);

        return () => clearTimeout(timeoutId);
    }, [lastSavedValue]);

    const commit = async () => {
        if (isCommittingRef.current) return;

        const isUnchanged = numeric
            ? Number(draft) === Number(value)
            : draft === value;
        if (isUnchanged) { 
            setEditing(false); 
            return; 
        }
        
        isCommittingRef.current = true;
        setSaving(true);
        try {
            await onSave(draft);
            setLastSavedValue(draft);
            setEditing(false);
        } catch (e) {
            console.error("Error saving cell:", e);
        } finally {
            setSaving(false);
            isCommittingRef.current = false;
        }
    };

    if (lastSavedValue !== null) {
        return (
            <span
                style={{
                    color: 'var(--text-muted, #9ca3af)',
                    fontStyle: 'italic',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'not-allowed',
                    ...style
                }}
            >
                {lastSavedValue}
                <span className="mini-spinner" style={{
                    width: '10px',
                    height: '10px',
                    border: '2px solid rgba(99, 102, 241, 0.1)',
                    borderTop: '2px solid #6366f1',
                    borderRadius: '50%',
                    display: 'inline-block',
                    animation: 'spin 0.8s linear infinite'
                }}></span>
            </span>
        );
    }

    if (!editing) return (
        <span
            onClick={() => { setDraft(value); setEditing(true); }}
            title="Click para editar"
            style={{
                cursor: 'pointer',
                borderBottom: '1px dashed var(--text-dimmed, #4b5563)',
                paddingBottom: '1px',
                transition: 'color 0.2s',
                ...style
            }}
            onMouseEnter={e => e.currentTarget.style.color = '#6366f1'}
            onMouseLeave={e => e.currentTarget.style.color = 'inherit'}
        >{value || '—'}</span>
    );

    return (
        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', width: '100%' }}>
            <input
                ref={ref}
                type={numeric ? 'number' : 'text'}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => { 
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commit();
                    } 
                    if (e.key === 'Escape') {
                        setEditing(false);
                    }
                }}
                disabled={saving}
                style={{
                    width: '100%', minWidth: '60px', background: 'var(--bg-primary, #0f1117)', border: '1px solid #6366f1',
                    borderRadius: '6px', padding: '3px 8px', color: 'var(--text-primary, #f3f4f6)',
                    fontSize: '13px', outline: 'none',
                    paddingRight: saving ? '24px' : '8px',
                    ...inputStyle
                }}
            />
            {saving && (
                <span className="mini-spinner" style={{
                    position: 'absolute',
                    right: '8px',
                    width: '10px',
                    height: '10px',
                    border: '2px solid rgba(99, 102, 241, 0.1)',
                    borderTop: '2px solid #6366f1',
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite'
                }}></span>
            )}
        </div>
    );
}


// HelpTooltip component for contextual help
import { Popover as MuiPopover, Typography as MuiTypography, IconButton as MuiIconButton } from '@mui/material';
import MuiInfoIcon from '@mui/icons-material/Info';

export function HelpTooltip({ title, content, style }: { title?: string; content: string; style?: React.CSSProperties }) {
    const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);

    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        setAnchorEl(event.currentTarget);
    };

    const handleClose = (event: React.MouseEvent | {}) => {
        if (event && 'stopPropagation' in event) {
            (event as any).stopPropagation();
        }
        setAnchorEl(null);
    };

    const open = Boolean(anchorEl);
    const id = open ? 'help-popover' : undefined;

    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle', marginLeft: '6px', ...style }} onClick={e => e.stopPropagation()}>
            <MuiIconButton 
                aria-describedby={id} 
                onClick={handleClick}
                size="small"
                style={{ 
                    padding: '2px', 
                    color: '#a5b4fc', 
                    background: 'rgba(165, 180, 252, 0.1)', 
                    borderRadius: '50%' 
                }}
            >
                <MuiInfoIcon style={{ fontSize: '15px' }} />
            </MuiIconButton>
            <MuiPopover
                id={id}
                open={open}
                anchorEl={anchorEl}
                onClose={handleClose}
                onClick={e => e.stopPropagation()}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'center',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'center',
                }}
                slotProps={{
                    paper: {
                        style: {
                            background: 'var(--bg-secondary, #1a1d2e)',
                            border: '1px solid var(--border-strong, #374151)',
                            borderRadius: '8px',
                            padding: '12px',
                            maxWidth: '280px',
                            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)'
                        }
                    }
                }}
            >
                {title && (
                    <MuiTypography style={{ color: 'var(--text-primary, #f3f4f6)', fontWeight: 700, fontSize: '13px', marginBottom: '4px', fontFamily: 'inherit' }}>
                        {title}
                    </MuiTypography>
                )}
                <MuiTypography style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '12px', lineHeight: '1.4', margin: 0, fontFamily: 'inherit' }}>
                    {content}
                </MuiTypography>
            </MuiPopover>
        </span>
    );
}

