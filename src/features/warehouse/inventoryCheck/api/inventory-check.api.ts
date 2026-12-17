import { api } from '../../../../shared/api';

export interface InventoryCheckDiscrepancy {
    actionType: 'SOBRA' | 'FALTA' | 'MOVIDO' | 'VACIA' | 'A_CHEQUEAR';
    stockIndex?: number;
    itemId?: string | null;
    itemName?: string | null;
    itemCodigo?: string | null;
    lotId?: string | null;
    lotNumber?: string | null;
    supplierId?: string | null;
    supplierName?: string | null;
    systemQtyPrincipal?: number;
    systemQtySecundaria?: number | null;
    unidadPrincipal?: string;
    unidadSecundaria?: string | null;
    deltaPrincipal?: number | null;
    deltaSecundaria?: number | null;
    targetPositionId?: string | null;
    targetPositionCodigo?: string | null;
    applied?: boolean;
    appliedAt?: string | null;
    appliedByUserId?: string | null;
    appliedSummary?: string | null;
}

export interface ApplyCheckActionPayload {
    itemId: string;
    resolution: 'AJUSTE_SUMA' | 'AJUSTE_RESTA' | 'TRASLADO' | 'BAJA_TOTAL';
    stockItemId: string;
    lotId: string;
    qtyPrincipal: number;
    qtySecundaria?: number | null;
    targetPositionId?: string | null;
    nota?: string | null;
}

export interface SubmitBulkCheckItemPayload {
    posicionId: string;
    posicionCodigo: string;
    tag: string;
    observacion?: string | null;
    notaLibre?: string | null;
    realQtyPrincipal?: number | null;
    realQtySecundaria?: number | null;
    stockSnapshot?: any[] | null;
    discrepancyData?: InventoryCheckDiscrepancy | null;
    checkedAt?: string | null;
}

export interface SubmitBulkCheckPayload {
    depositoId: string;
    categoryId?: string | null;
    supplierId?: string | null;
    itemId?: string | null;
    titulo?: string | null;
    observaciones?: string | null;
    startedAt?: string | null;
    totalPositions: number;
    checkedPositions: number;
    correctCount: number;
    toCheckCount: number;
    incorrectCount: number;
    pendingCount: number;
    summaryData?: Record<string, any> | null;
    items: SubmitBulkCheckItemPayload[];
}

export const inventoryCheckApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getInventoryChecks: builder.query<any[], {
            depositoId?: string;
            categoryId?: string;
            supplierId?: string;
            itemId?: string;
            status?: string;
            desde?: string;
            hasta?: string;
        }>({
            query: (f = {}) => {
                const p = new URLSearchParams();
                Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)) });
                return `inventory-checks?${p.toString()}`;
            },
            providesTags: ['InventoryChecks'],
        }),
        getInventoryCheck: builder.query<any, string>({
            query: (id) => `inventory-checks/${id}`,
            providesTags: (_result, _error, id) => [{ type: 'InventoryChecks', id }],
        }),
        createInventoryCheck: builder.mutation<any, {
            depositoId: string;
            categoryId?: string;
            supplierId?: string;
            itemId?: string;
            titulo?: string;
            observaciones?: string;
            forceClosePrevious?: boolean;
        }>({
            query: (body) => ({ url: 'inventory-checks', method: 'POST', body }),
            invalidatesTags: ['InventoryChecks'],
        }),
        submitBulkInventoryCheck: builder.mutation<any, SubmitBulkCheckPayload>({
            query: (body) => ({ url: 'inventory-checks/submit-bulk', method: 'POST', body }),
            invalidatesTags: ['InventoryChecks'],
        }),
        updateCheckItem: builder.mutation<any, {
            checkId: string;
            itemId: string;
            tag: string;
            observacion?: string | null;
            notaLibre?: string | null;
            realQtyPrincipal?: number | null;
            realQtySecundaria?: number | null;
            discrepancyData?: InventoryCheckDiscrepancy | null;
        }>({
            query: ({ checkId, itemId, ...body }) => ({
                url: `inventory-checks/${checkId}/items/${itemId}`,
                method: 'PATCH',
                body,
            }),
            invalidatesTags: (_result, _error, { checkId }) => [{ type: 'InventoryChecks', id: checkId }],
        }),
        completeCheck: builder.mutation<any, string | { id: string; titulo?: string | null; observaciones?: string | null }>({
            query: (arg) => {
                if (typeof arg === 'string') {
                    return { url: `inventory-checks/${arg}/complete`, method: 'PATCH' };
                }
                const { id, ...body } = arg;
                return { url: `inventory-checks/${id}/complete`, method: 'PATCH', body };
            },
            invalidatesTags: (_result, _error, arg) => {
                const id = typeof arg === 'string' ? arg : arg.id;
                return [{ type: 'InventoryChecks', id }, 'InventoryChecks'];
            },
        }),
        applyCheckChanges: builder.mutation<{
            appliedCount: number;
            skippedCount: number;
            errorCount: number;
            results: { itemId: string; posicionCodigo?: string; status: 'APPLIED' | 'SKIPPED' | 'ERROR'; message: string }[];
        }, { checkId: string; actions: ApplyCheckActionPayload[] }>({
            query: ({ checkId, actions }) => ({
                url: `inventory-checks/${checkId}/apply-changes`,
                method: 'POST',
                body: { actions },
            }),
            invalidatesTags: (_result, _error, { checkId }) => [
                { type: 'InventoryChecks', id: checkId },
                'InventoryChecks',
                'Stock',
                'Dashboard',
            ],
        }),
        getCheckReport: builder.query<any, string>({
            query: (id) => `inventory-checks/${id}/report`,
            providesTags: (_result, _error, id) => [{ type: 'InventoryChecks', id }],
        }),
        getInventoryCheckAnalytics: builder.query<any, void>({
            query: () => 'inventory-checks/analytics',
            providesTags: ['InventoryChecks'],
        }),
    }),
});

export const {
    useGetInventoryChecksQuery,
    useGetInventoryCheckQuery,
    useCreateInventoryCheckMutation,
    useSubmitBulkInventoryCheckMutation,
    useUpdateCheckItemMutation,
    useCompleteCheckMutation,
    useApplyCheckChangesMutation,
    useGetCheckReportQuery,
    useGetInventoryCheckAnalyticsQuery,
} = inventoryCheckApi;
