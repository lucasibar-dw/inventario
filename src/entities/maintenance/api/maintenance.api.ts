import { api } from '../../../shared/api';

export interface Plant {
    id: string;
    name: string;
    location?: string;
}

export interface MachineType {
    id: string;
    name: string;
}

export interface Machine {
    id: string;
    number: number;
    codigoInterno: string;
    nombre: string;
    status: 'ACTIVA' | 'REVISAR' | 'VELOCIDAD_REDUCIDA' | 'MUESTRAS' | 'PARADA' | 'ELECTRONIC' | 'REPUESTOS' | 'FALTA_COSTURA' | 'FALTA_PROGRAMA' | 'OTRO';
    lastObservation?: string;
    lastChangeBy?: string;
    lastFailureType?: string;
    plantId: string;
    typeId: string;
    metadata?: {
        cantidadAgujas?: string | number;
        tipoCilindro?: string;
        tipoTrimer?: string;
        [key: string]: any;
    };
    createdAt: string;
    updatedAt: string;
    lastStatusChange?: string;
    mtbf?: number;
    mttr?: number;
}


export interface MaintenanceLog {
    id: string;
    machineId: string;
    fromStatus: string;
    toStatus: string;
    failureType?: string;
    observation?: string;
    generatedBy: string;
    timestamp: string;
    machine?: {
        number: number;
        codigoInterno: string;
        plant?: { name: string };
        plantId?: string;
        typeId?: string;
    };
}


export interface Metrics {
    total: number;
    running: number;
    failed: number;
    byStatus: { status: string; count: string }[];
}

export interface MachineChange {
    id: string;
    machineId: string;
    changeTypes: string[];
    startTime: string;
    endTime: string | null;
    observation?: string;
    generatedBy: string;
    createdAt: string;
    durationMs?: number;
    durationFormatted?: string;
    machine?: {
        number: number;
        codigoInterno: string;
        nombre: string;
        plant?: { name: string };
    };
}

export interface DisponibilidadChangeDetail {
    id: string;
    changeTypes: string[];
    combinationKey: string;
    startTime: string;
    endTime: string | null;
    isOngoing: boolean;
    expectedMs: number;
    actualMs: number;
    deviationMs: number;
    generatedBy: string;
    observation: string | null;
}

export interface DisponibilidadMachineRow {
    machineId: string;
    number: number;
    nombre: string;
    codigoInterno: string;
    currentStatus: string;
    plantName: string;
    typeName: string;
    availabilityPct: number;
    calendarMs: number;
    expectedChangesMs: number;
    expectedUptimeMs: number;
    actualChangesMs: number;
    changeDeviationMs: number;
    downtimeFailuresMs: number;
    overlapMs: number;
    totalDowntimeMs: number;
    actualUptimeMs: number;
    changeCount: number;
    failureCount: number;
    changes: DisponibilidadChangeDetail[];
}

export interface DisponibilidadDailyPoint {
    date: string;
    availabilityPct: number;
    expectedUptimeHours: number;
    actualUptimeHours: number;
    failuresHours: number;
    actualChangesHours: number;
    expectedChangesHours: number;
    changeDeviationMinutes: number;
}

export interface DisponibilidadChangeMedian {
    key: string;
    combination: string[];
    medianMs: number;
    sampleCount: number;
}

export interface DisponibilidadHistoricaResponse {
    period: {
        startDate: string;
        endDate: string;
        effectiveStart: string;
        effectiveEnd: string;
        calendarMsPerMachine: number;
    };
    summary: {
        totalMachines: number;
        availabilityPct: number;
        calendarMs: number;
        expectedChangesMs: number;
        expectedUptimeMs: number;
        actualChangesMs: number;
        changeDeviationMs: number;
        downtimeFailuresMs: number;
        overlapMs: number;
        totalDowntimeMs: number;
        actualUptimeMs: number;
        totalChanges: number;
        totalFailures: number;
    };
    changeMedians: DisponibilidadChangeMedian[];
    dailySeries: DisponibilidadDailyPoint[];
    machines: DisponibilidadMachineRow[];
}

export const maintenanceApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getPlants: builder.query<any[], void>({
            query: () => 'maintenance/plants',
            providesTags: ['Maintenance'],
        }),
        getMachineTypes: builder.query<any[], void>({
            query: () => 'maintenance/types',
            providesTags: ['Maintenance'],
        }),
                getMachines: builder.query({
            query: (params: any = {}) => {
                const { plantId, typeId } = params || {};
                const q = new URLSearchParams();
                if (plantId && plantId !== 'ALL' && plantId !== 'undefined') {
                    q.append('plantId', plantId);
                }
                if (typeId && typeId !== 'ALL' && typeId !== 'undefined') {
                    q.append('typeId', typeId);
                }
                const qs = q.toString();
                return `maintenance/machines${qs ? '?' + qs : ''}`;
            },
            providesTags: ['Maintenance'],
        }),
        getMetrics: builder.query({
            query: ({ plantId, typeId }: any) => {
                let url = `maintenance/metrics?plantId=${plantId}`;
                if (typeId && typeId !== 'ALL') url += `&typeId=${typeId}`;
                return url;
            },
            providesTags: ['Maintenance'],
        }),
        updateMachineStatus: builder.mutation({
            query: ({ id, plantId, typeId, ...body }: any) => ({
                url: `maintenance/machines/${id}/status`,
                method: 'POST',
                body,
            }),
            invalidatesTags: ['Maintenance', 'Machine'],
            async onQueryStarted({ id, plantId, typeId, status, generatedBy, timestamp }, { dispatch, queryFulfilled }) {
                // If we have plantId, we can perform a targeted optimistic update
                const patches: any[] = [];
                
                if (plantId) {
                    // Update the specific plant/type query
                    patches.push(dispatch(
                        maintenanceApi.util.updateQueryData('getMachines', { plantId, typeId }, (draft) => {
                            const machine = draft?.find((m: any) => m.id === id);
                            if (machine) {
                                const statusChanged = status && status !== machine.status;
                                machine.status = status;
                                if (generatedBy) machine.lastChangeBy = generatedBy;
                                if (statusChanged || timestamp) {
                                    machine.lastStatusChange = timestamp || new Date().toISOString();
                                }
                            }
                        })
                    ));
                    
                    // Also update the plant-only query if it was called without typeId
                    if (typeId) {
                        patches.push(dispatch(
                            maintenanceApi.util.updateQueryData('getMachines', { plantId }, (draft) => {
                                const machine = draft?.find((m: any) => m.id === id);
                                if (machine) {
                                    const statusChanged = status && status !== machine.status;
                                    machine.status = status;
                                    if (generatedBy) machine.lastChangeBy = generatedBy;
                                    if (statusChanged || timestamp) {
                                        machine.lastStatusChange = timestamp || new Date().toISOString();
                                    }
                                }
                            })
                        ));
                    }
                }

                try {
                    await queryFulfilled;
                } catch {
                    patches.forEach(patch => patch.undo());
                }
            },
        }),

        getPlantKPIs: builder.query({
            query: ({ plantId, startDate, endDate, typeId }: any) => {
                let url = `maintenance/plants/${plantId}/kpis`;
                const params = new URLSearchParams();
                if (startDate) params.append('startDate', startDate);
                if (endDate) params.append('endDate', endDate);
                if (typeId && typeId !== 'ALL') params.append('typeId', typeId);
                const queryStr = params.toString();
                return queryStr ? `${url}?${queryStr}` : url;
            },
            providesTags: (_res: any, _err: any) => [{ type: 'Maintenance', id: 'PlantKPI' }],
        }),
        getLogs: builder.query({
            query: (params: any) => ({
                url: 'maintenance/logs',
                params
            }),
            providesTags: ['Maintenance'],
        }),
        updateLog: builder.mutation({
            query: ({ id, ...body }: any) => ({
                url: `maintenance/logs/${id}`,
                method: 'PATCH',
                body,
            }),
            async onQueryStarted({ id, ...body }, { dispatch, getState, queryFulfilled }) {
                try {
                    const { data: updatedLog } = await queryFulfilled;
                    const state = getState() as any;
                    const filters = state.maintenance?.historyFilters;
                    if (filters) {
                        const queryArgs = {
                            startDate: filters.startDate,
                            endDate: filters.endDate,
                            plantId: filters.plantId || undefined,
                            status: filters.statusFilter || undefined,
                            machineNumber: filters.machineNumber || undefined
                        };
                        dispatch(
                            maintenanceApi.util.updateQueryData('getLogs', queryArgs, (draft) => {
                                const index = draft.findIndex((log: any) => log.id === id);
                                if (index !== -1) {
                                    Object.assign(draft[index], body, updatedLog || {});
                                }
                            })
                        );
                    }
                } catch {}
            },
        }),
        deleteLog: builder.mutation({
            query: (id: any) => ({
                url: `maintenance/logs/${id}`,
                method: 'DELETE',
            }),
            async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
                try {
                    await queryFulfilled;
                    const state = getState() as any;
                    const filters = state.maintenance?.historyFilters;
                    if (filters) {
                        const queryArgs = {
                            startDate: filters.startDate,
                            endDate: filters.endDate,
                            plantId: filters.plantId || undefined,
                            status: filters.statusFilter || undefined,
                            machineNumber: filters.machineNumber || undefined
                        };
                        dispatch(
                            maintenanceApi.util.updateQueryData('getLogs', queryArgs, (draft) => {
                                const index = draft.findIndex((log: any) => log.id === id);
                                if (index !== -1) {
                                    draft.splice(index, 1);
                                }
                            })
                        );
                    }
                } catch {}
            },
        }),
        // Machine Changes
        createMachineChange: builder.mutation<MachineChange, any>({
            query: (body) => ({
                url: 'maintenance/machine-changes',
                method: 'POST',
                body,
            }),
            invalidatesTags: ['MachineChange', 'Maintenance'],
        }),
        createMachineChangesBulk: builder.mutation<MachineChange[], { items: Array<{
            machineId: string;
            changeTypes: string[];
            startTime: string;
            endTime?: string | null;
            observation?: string;
            generatedBy: string;
        }> }>({
            query: (body) => ({
                url: 'maintenance/machine-changes/bulk',
                method: 'POST',
                body,
            }),
            invalidatesTags: ['MachineChange', 'Maintenance'],
        }),
        getMachineChanges: builder.query<MachineChange[], any>({
            query: (params) => ({
                url: 'maintenance/machine-changes',
                params,
            }),
            providesTags: ['MachineChange'],
        }),
        updateMachineChange: builder.mutation<MachineChange, any>({
            query: ({ id, ...body }) => ({
                url: `maintenance/machine-changes/${id}`,
                method: 'PATCH',
                body,
            }),
            invalidatesTags: ['MachineChange', 'Maintenance'],
        }),
        deleteMachineChange: builder.mutation<void, string>({
            query: (id) => ({
                url: `maintenance/machine-changes/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['MachineChange', 'Maintenance'],
        }),
        getDisponibilidadHistorica: builder.query<
            DisponibilidadHistoricaResponse,
            { startDate: string; endDate: string; plantId?: string; typeId?: string; machineId?: string }
        >({
            query: ({ startDate, endDate, plantId, typeId, machineId }) => {
                const params = new URLSearchParams();
                if (startDate) params.append('startDate', startDate);
                if (endDate) params.append('endDate', endDate);
                if (plantId && plantId !== 'ALL') params.append('plantId', plantId);
                if (typeId && typeId !== 'ALL') params.append('typeId', typeId);
                if (machineId && machineId !== 'ALL') params.append('machineId', machineId);
                return `maintenance/disponibilidad?${params.toString()}`;
            },
            providesTags: ['Maintenance', 'MachineChange'],
        }),
    }),
});


export const {
    useGetPlantsQuery,
    useGetMachineTypesQuery,
    useGetMachinesQuery,
    useGetMetricsQuery,
    useGetPlantKPIsQuery,
    useGetLogsQuery,
    useLazyGetLogsQuery,
    useUpdateLogMutation,
    useDeleteLogMutation,
    useUpdateMachineStatusMutation,
    useCreateMachineChangeMutation,
    useCreateMachineChangesBulkMutation,
    useGetMachineChangesQuery,
    useLazyGetMachineChangesQuery,
    useUpdateMachineChangeMutation,
    useDeleteMachineChangeMutation,
    useGetDisponibilidadHistoricaQuery,
} = maintenanceApi;
