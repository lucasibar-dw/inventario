import type { InventoryCheckDiscrepancy } from '../api/inventory-check.api';
import type { CheckTag } from './inventoryCheckTheme';

export interface LocalDraftItem {
    id: string; // local key (posicionId)
    posicionId: string;
    posicionCodigo: string;
    tag: CheckTag;
    observacion: string | null;
    notaLibre: string | null;
    realQtyPrincipal: number | null;
    realQtySecundaria: number | null;
    stockSnapshot: any[];
    discrepancyData: InventoryCheckDiscrepancy | null;
    checkedAt: string | null;
}

export interface LocalCheckDraft {
    version: 1;
    depositoId: string;
    depositoNombre: string;
    categoryId: string | null;
    supplierId: string | null;
    itemId: string | null;
    scopeBadges: string[];
    titulo: string;
    observaciones: string | null;
    startedAt: string;
    currentIdx: number;
    items: LocalDraftItem[];
}

const DRAFT_STORAGE_KEY = 'inventory_check_local_draft_v1';

export function loadLocalCheckDraft(): LocalCheckDraft | null {
    try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.version !== 1 || !parsed.depositoId || !Array.isArray(parsed.items)) {
            return null;
        }
        return parsed as LocalCheckDraft;
    } catch {
        return null;
    }
}

export function saveLocalCheckDraft(draft: LocalCheckDraft): void {
    try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
        // Si localStorage está lleno o bloqueado, mantenemos el estado en memoria sin romper el flujo
    }
}

export function clearLocalCheckDraft(): void {
    try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
        // noop
    }
}
