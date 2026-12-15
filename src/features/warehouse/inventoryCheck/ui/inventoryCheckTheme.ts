import type { InventoryCheckDiscrepancy } from '../api/inventory-check.api';

/**
 * Tokens visuales compartidos con Centro de Comando de Depósito (Amber + Dark Glass)
 */
export const invTokens = {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentTextOnFill: '#000000',
    accentSoft: 'rgba(245, 158, 11, 0.12)',
    accentBorder: 'rgba(245, 158, 11, 0.32)',
    bgPrimary: 'var(--bg-primary, #0f1117)',
    bgSurface: 'var(--bg-hover-row, rgba(255,255,255,0.03))',
    bgElevated: 'rgba(255, 255, 255, 0.045)',
    bgDarkInset: 'rgba(0, 0, 0, 0.28)',
    inputBg: 'var(--bg-action-btn, rgba(255,255,255,0.05))',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    text: 'var(--text-primary, #f3f4f6)',
    textSecondary: 'var(--text-secondary, #d1d5db)',
    textMuted: 'var(--text-muted, #9ca3af)',
    success: '#10b981',
    successSoft: 'rgba(16, 185, 129, 0.14)',
    successBorder: 'rgba(16, 185, 129, 0.35)',
    info: '#38bdf8',
    infoSoft: 'rgba(56, 189, 248, 0.14)',
    infoBorder: 'rgba(56, 189, 248, 0.35)',
    warning: '#f59e0b',
    warningSoft: 'rgba(245, 158, 11, 0.14)',
    warningBorder: 'rgba(245, 158, 11, 0.35)',
    violet: '#a78bfa',
    violetSoft: 'rgba(167, 139, 250, 0.14)',
    violetBorder: 'rgba(167, 139, 250, 0.35)',
    danger: '#ef4444',
    dangerSoft: 'rgba(239, 68, 68, 0.14)',
    dangerBorder: 'rgba(239, 68, 68, 0.35)',
};

export const invFieldSx = {
    '& .MuiInputLabel-root': { color: invTokens.textMuted, fontSize: '0.84rem' },
    '& .MuiInputLabel-root.Mui-focused': { color: invTokens.accent },
    '& .MuiOutlinedInput-root': {
        bgcolor: invTokens.inputBg,
        color: invTokens.text,
        borderRadius: 2,
        fontSize: '0.88rem',
        '& fieldset': { borderColor: invTokens.border },
        '&:hover fieldset': { borderColor: invTokens.borderStrong },
        '&.Mui-focused fieldset': { borderColor: invTokens.accent },
    },
    '& .MuiFormHelperText-root': { color: invTokens.textMuted, fontSize: '0.72rem' },
    '& .MuiSelect-icon': { color: invTokens.textMuted },
};

export type CheckTag =
    | 'PENDIENTE'
    | 'CORRECTO'
    | 'SOBRA'
    | 'FALTA'
    | 'MOVIDO'
    | 'POSICION_INCORRECTA'
    | 'A_CHEQUEAR'
    | 'CANTIDAD_INCORRECTA';

export const TAG_META: Record<
    CheckTag,
    { label: string; shortLabel: string; color: string; bg: string; border: string; group: 'ok' | 'check' | 'error' | 'pending' }
> = {
    PENDIENTE: {
        label: 'Pendiente',
        shortLabel: 'Pendiente',
        color: '#9ca3af',
        bg: 'rgba(156,163,175,0.1)',
        border: 'rgba(156,163,175,0.25)',
        group: 'pending',
    },
    CORRECTO: {
        label: 'Correcto',
        shortLabel: 'Correcto',
        color: invTokens.success,
        bg: invTokens.successSoft,
        border: invTokens.successBorder,
        group: 'ok',
    },
    SOBRA: {
        label: 'Sobra stock',
        shortLabel: 'Sobra',
        color: invTokens.info,
        bg: invTokens.infoSoft,
        border: invTokens.infoBorder,
        group: 'error',
    },
    FALTA: {
        label: 'Falta stock',
        shortLabel: 'Falta',
        color: invTokens.warning,
        bg: invTokens.warningSoft,
        border: invTokens.warningBorder,
        group: 'error',
    },
    MOVIDO: {
        label: 'Se movió',
        shortLabel: 'Movido',
        color: invTokens.violet,
        bg: invTokens.violetSoft,
        border: invTokens.violetBorder,
        group: 'error',
    },
    POSICION_INCORRECTA: {
        label: 'Vacía / No está',
        shortLabel: 'Vacía',
        color: invTokens.danger,
        bg: invTokens.dangerSoft,
        border: invTokens.dangerBorder,
        group: 'error',
    },
    CANTIDAD_INCORRECTA: {
        label: 'Cant. incorrecta',
        shortLabel: 'Cant. inc.',
        color: '#fb923c',
        bg: 'rgba(251,146,60,0.14)',
        border: 'rgba(251,146,60,0.35)',
        group: 'error',
    },
    A_CHEQUEAR: {
        label: 'A chequear',
        shortLabel: 'A chequear',
        color: '#fbbf24',
        bg: 'rgba(251,191,36,0.14)',
        border: 'rgba(251,191,36,0.35)',
        group: 'check',
    },
};

export const PRESET_OBSERVACIONES: Partial<Record<CheckTag, string[]>> = {
    SOBRA: [
        'Hay más bultos/cajas que en sistema',
        'Devolución de producción sin registrar',
        'Mercadería en posición que figuraba vacía',
    ],
    FALTA: [
        'Faltan bultos/cajas respecto al sistema',
        'Consumo de producción no registrado',
        'Diferencia de peso / merma',
    ],
    MOVIDO: [
        'Reubicado sin registrar movimiento',
        'Movido a zona de picking',
    ],
    POSICION_INCORRECTA: [
        'Posición físicamente vacía',
        'Posible consumo no registrado',
        'Posiblemente movido a otro sector sin registrar',
    ],
    A_CHEQUEAR: [
        'Lote físico no coincide con sistema',
        'Etiqueta ilegible / sin identificación',
        'Embalaje roto / material dañado',
        'Hay mercadería que no figura en sistema',
    ],
};

export function naturalSort(a: string, b: string): number {
    const pa = (a || '').split('-');
    const pb = (b || '').split('-');
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const sa = pa[i] || '';
        const sb = pb[i] || '';
        const na = Number(sa);
        const nb = Number(sb);
        if (!isNaN(na) && !isNaN(nb)) {
            if (na !== nb) return na - nb;
        } else {
            const cmp = sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' });
            if (cmp !== 0) return cmp;
        }
    }
    return 0;
}

export function fmtNum(n: number | null | undefined): string {
    if (n == null || isNaN(Number(n))) return '0';
    return Number(n).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/**
 * Parsea inputs numéricos aceptando tanto punto como coma decimal (ej. "12,5" -> 12.5).
 * Devuelve null si está vacío o no es un número finito válido.
 */
export function parseDecimalInput(raw: string): number | null {
    const cleaned = (raw || '').trim().replace(',', '.');
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return null;
    return num;
}

export function getScopeBadges(check: any): string[] {
    const badges: string[] = [];
    if (check?.category?.nombre) badges.push(`Categoría: ${check.category.nombre}`);
    if (check?.supplier?.name) badges.push(`Proveedor: ${check.supplier.name}`);
    if (check?.item?.descripcion || check?.item?.codigoInterno) {
        badges.push(`Material: ${check.item.descripcion || check.item.codigoInterno}`);
    }
    return badges;
}

export function isProblemTag(tag: string): boolean {
    return tag !== 'CORRECTO' && tag !== 'PENDIENTE';
}

export function describeRequiredChange(item: any): string {
    const d: InventoryCheckDiscrepancy | null = item?.discrepancyData || null;
    if (!d) {
        if (item?.tag === 'A_CHEQUEAR') return 'Verificar físicamente con supervisor / calidad';
        if (item?.tag === 'POSICION_INCORRECTA') return 'Verificar faltante total o reubicación';
        if (item?.tag === 'CORRECTO') return 'Sin cambios (con observación)';
        return 'Revisar posición';
    }
    const uSec = d.unidadSecundaria || 'cajas';
    const uPri = d.unidadPrincipal || 'kg';
    const qtyStr = `${d.deltaSecundaria != null && d.deltaSecundaria > 0 ? `${fmtNum(d.deltaSecundaria)} ${uSec} / ` : ''}${fmtNum(d.deltaPrincipal)} ${uPri}`;

    switch (d.actionType) {
        case 'SOBRA':
            return `Sumar al stock en ${item.posicionCodigo}: +${qtyStr}`;
        case 'FALTA':
            return `Descontar del stock en ${item.posicionCodigo}: -${qtyStr}`;
        case 'MOVIDO':
            return `Trasladar de ${item.posicionCodigo} → ${d.targetPositionCodigo || 'Destino'} (${qtyStr})`;
        case 'VACIA': {
            const sysStr = `${d.systemQtySecundaria != null && d.systemQtySecundaria > 0 ? `${fmtNum(d.systemQtySecundaria)} ${uSec} / ` : ''}${fmtNum(d.systemQtyPrincipal)} ${uPri}`;
            return `Dar de baja a 0 o trasladar desde ${item.posicionCodigo} (${sysStr})`;
        }
        case 'A_CHEQUEAR':
            return 'Revisar físicamente (sin ajuste automático)';
        default:
            return 'Revisar posición';
    }
}

export function downloadReportCsv(report: any): void {
    if (!report) return;
    const dateStr = new Date(report.completedAt || report.startedAt)
        .toLocaleDateString('es-AR')
        .replace(/\//g, '-');
    const safeTitle = (report.titulo || report.deposito?.nombre || 'deposito')
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '_')
        .slice(0, 40);
    const filename = `reporte_inventario_${safeTitle}_${dateStr}.csv`;

    const headers = [
        'Posicion',
        'Estado',
        'Cambio a realizar',
        'Observacion',
        'Nota adicional',
        'Material / Lote en sistema',
        'Aplicado en stock',
    ];

    const rows = (report.items || []).map((item: any) => {
        const tagLabel = TAG_META[item.tag as CheckTag]?.label || item.tag;
        const changeStr = describeRequiredChange(item);
        const obs = item.observacion || '';
        const nota = item.notaLibre || '';
        const stockStr = (item.stockSnapshot || [])
            .map((s: any) =>
                `${s.itemName || s.itemCodigo || 'Material'}${s.lotNumber ? ` (Lote: ${s.lotNumber})` : ''} — ${
                    s.qtySecundaria != null && Number(s.qtySecundaria) > 0
                        ? `${fmtNum(s.qtySecundaria)} ${s.unidadSecundaria || 'cajas'} / `
                        : ''
                }${fmtNum(s.qtyPrincipal)} ${s.unidadPrincipal || 'kg'}`,
            )
            .join(' | ');
        const appliedStr = item.discrepancyData?.applied
            ? item.discrepancyData.appliedSummary || 'Aplicado'
            : 'Pendiente';

        return [
            `"${item.posicionCodigo}"`,
            `"${tagLabel}"`,
            `"${changeStr.replace(/"/g, '""')}"`,
            `"${obs.replace(/"/g, '""')}"`,
            `"${nota.replace(/"/g, '""')}"`,
            `"${stockStr.replace(/"/g, '""')}"`,
            `"${appliedStr.replace(/"/g, '""')}"`,
        ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
